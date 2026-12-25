import { runAfterPaid, odooSaleOrderStep, googleSheetStep } from "../../payment-kit/server/after-paid/index.js";
import { setShipment, setOdooResult } from "../../payment-kit/server/orders.js";
import { VAT_PERCENT } from "../../src/lib/pricing.js";
import { bookShipment, isViettelPost, serviceName, serviceOfCarrier } from "./shipping.js";
import { hasVtpCredentials } from "./vtp-auth.js";

// Odoo chỉ có 3 sản phẩm theo dung tích bình; thành phần và khí nền nằm trong mô tả dòng SO.
const cylinderSku = (size) => `HANDYMAN.CALGAS-CUSTOM-${String(size).replace(/\s+/g, "")}`;

// "CO 500 ppm; CH4 3 % — nền N2 — bình 8 L": the recipe the sales team needs to fill the cylinder.
function customMixText(mix) {
  const gases = (mix.components || []).map((c) => `${c.gas} ${c.value} ${c.unit}`).join("; ");
  const balance = mix.balance === "other" ? mix.balanceText : mix.balance;
  return `${gases} — khí nền ${balance} — bình ${mix.size}`;
}

function parseItems(order) {
  try {
    const items = JSON.parse(order.items_json || "[]");
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

const afterShipment = runAfterPaid([
  odooSaleOrderStep({
    record: (env, order, result) => setOdooResult(env.DB, order.id, result),
    toSaleOrder: (order, env) => ({
      reference: order.id,
      paidAmount: order.order_total_vnd,
      journalId: Number(order.method === "paypal" ? env.ODOO_JOURNAL_PAYPAL : env.ODOO_JOURNAL_ZALOPAY) || null,
      origin: `Website Calibration Gas ${order.id}`,
      note: [
        order.shipping_tracking ? `Mã vận đơn Viettel Post: ${order.shipping_tracking}` : "",
        order.shipping_status === "FAILED" ? "CHƯA TẠO ĐƯỢC VẬN ĐƠN VIETTEL POST — cần tạo thủ công (xem cột shipping_error của đơn)" : "",
        order.shipping_fee_vnd != null && !order.shipping_status ? "Cần tạo vận đơn Viettel Post thủ công" : "",
        order.shipping_fee_vnd != null ? `Giao hàng qua Viettel Post, gói ${serviceName(serviceOfCarrier(order.shipping_carrier))} (${serviceOfCarrier(order.shipping_carrier)}) — phí vận chuyển ${order.shipping_fee_vnd} VND (khách đã thanh toán)` : "",
        order.vat_invoice ? `Yêu cầu xuất hoá đơn VAT — Công ty: ${order.company_name || ""} — MST: ${order.tax_code || ""}` : "",
      ].filter(Boolean).join("\n"),
      customer: {
        name: order.customer_name || order.customer_email || `Khách hàng ${order.id}`,
        email: order.customer_email,
        phone: order.customer_phone,
        company: order.company_name,
        street: order.shipping_address,
        city: order.shipping_city,
        country: order.shipping_country,
      },
      lines: parseItems(order).map((item) => ({
        sku: item.customMix ? cylinderSku(item.customMix.size) : item.sku,
        productName: item.name,
        description: [item.name, item.variant, item.customMix ? `Thành phần: ${customMixText(item.customMix)}` : ""].filter(Boolean).join(" — "),
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        taxPercent: VAT_PERCENT,
        taxId: env.ODOO_SALE_TAX_ID,
      })).concat(order.shipping_fee_vnd > 0 ? [{
        productName: "Phí vận chuyển Viettel Post",
        description: "Phí vận chuyển Viettel Post",
        quantity: 1,
        unitPrice: order.shipping_fee_vnd,
        // Cước Viettel Post đã gồm VAT: mặc định không cộng thêm thuế.
        taxPercent: 0,
        taxId: env.ODOO_SHIPPING_TAX_ID,
      }] : []),
    }),
  }),

  googleSheetStep({
    toPayload: (order) => ({
      orderId: order.id,
      method: order.method,
      paymentType: "Thanh toán đầy đủ",
      amount: order.order_total_vnd ?? order.amount,
      amountUsd: order.currency === "USD" ? order.amount : "",
      fxRate: order.fx_rate ?? "",
      status: order.status,
      customerName: order.customer_name || "",
      customerEmail: order.customer_email || "",
      customerPhone: order.customer_phone || "",
      shippingTracking: order.shipping_tracking || "",
      shippingStatus: order.shipping_status || "",
    }),
  }),
]);

// Waybills are made by hand (business decision): automatic booking runs only with VTP_AUTO_BOOK = "true".
// When it is on, book the Viettel Post waybill first so Odoo and the Sheet can carry its number. A failure never blocks
// the other steps: the order is marked FAILED (with the reason) and sales book the parcel by hand.
export async function handlePaymentSuccess(env, order) {
  // Payments made with ZALOPAY_TEST_AMOUNT are not sales: no waybill, nothing to Odoo or the Google Sheet.
  if (order.payment_type === "test") return;
  let shipment = {};
  if (env.VTP_AUTO_BOOK === "true" && hasVtpCredentials(env) && isViettelPost(order.shipping_carrier)) {
    try {
      const { trackingCode } = await bookShipment(env, order, parseItems(order));
      shipment = { status: "BOOKED", tracking: trackingCode };
    } catch (err) {
      console.error(`Tạo vận đơn Viettel Post lỗi (${order.id}):`, err?.message || err);
      shipment = { status: "FAILED", error: err?.message || String(err) };
    }
    try {
      await setShipment(env.DB, order.id, shipment);
    } catch (err) {
      console.error(`Không lưu được kết quả vận đơn (${order.id}, ${shipment.status}, ${shipment.tracking || "-"}):`, err);
    }
  }
  await afterShipment(env, { ...order, shipping_status: shipment.status ?? null, shipping_tracking: shipment.tracking ?? null });
}
