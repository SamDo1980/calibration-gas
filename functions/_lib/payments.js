import { createPaymentKit, PaymentError, zalopayProvider, paypalProvider } from "../../payment-kit/server/index.js";
import { resolveOrderItems } from "./catalog.js";
import { vatOf } from "../../src/lib/pricing.js";
import { nextOrderId } from "./order-id.js";
import { handlePaymentSuccess } from "./order-success.js";
import { quoteShipping, carrierValue, serviceName } from "./shipping.js";

// PayPal cannot charge VND, so it is charged in USD at this reference rate (the page shows VND).
const DEFAULT_USD_VND_RATE = 26000;
const usdRate = (env) => Number(env.USD_VND_RATE) > 0 ? Number(env.USD_VND_RATE) : DEFAULT_USD_VND_RATE;

// ZALOPAY_TEST_AMOUNT (wrangler.toml): while it is set, every Zalopay payment takes only this many đồng, to
// record or try a real payment. The page keeps showing the full price. Remove it before selling.
const zalopayTestAmount = (env) => Math.max(0, Math.round(Number(env.ZALOPAY_TEST_AMOUNT) || 0));

export const payments = createPaymentKit({
  // The two methods the page offers (see src/components/order-completion.js): Zalopay (VND) and PayPal (USD).
  providers: { zalopay: zalopayProvider(), paypal: paypalProvider() },
  returnPath: "/#order-payment",
  returnPagePath: "/api/payment-return",
  nextOrderId,
  onPaid: handlePaymentSuccess,

  async prepareOrder(body, env) {
    const shipping = body.shipping || {};

    const { items, subtotal } = resolveOrderItems(body.items);
    if (!items.length) throw new PaymentError("Giỏ hàng trống hoặc sản phẩm không hợp lệ");

    // The shipping fee is recomputed here; the browser's figure is only checked against it, never trusted.
    const quote = await quoteShipping(env, { items, subtotal, address: shipping.address, city: shipping.city, service: body.shippingService });
    if (Number(body.expectedShippingFee) !== quote.fee) {
      throw new PaymentError("Phí vận chuyển đã thay đổi. Vui lòng kiểm tra lại số tiền và thanh toán lại.", 409);
    }

    const vat = items.reduce((sum, i) => sum + vatOf(i.unitPrice * i.quantity), 0);
    const totalVnd = subtotal + vat + quote.fee;
    const rate = usdRate(env);
    const totalUsd = Math.round((totalVnd / rate) * 100) / 100;

    const note = `${items.map((i) => `${i.quantity}x ${i.name} (${i.variant})`).join("; ")} — Viettel Post ${serviceName(quote.service)} (${quote.service})`;
    const testAmount = body.method === "zalopay" ? zalopayTestAmount(env) : 0;
    return {
      amounts: { VND: testAmount || totalVnd, USD: totalUsd },
      description: note,
      columns: {
        payment_type: testAmount ? "test" : "full",
        order_total_vnd: totalVnd, // goods + VAT 10% + shipping
        amount_usd: totalUsd,
        fx_rate: rate,
        shipping_fee_vnd: quote.fee,
        shipping_carrier: carrierValue(quote.service),
        customer_name: body.customerName || null,
        customer_email: body.customerEmail || null,
        customer_phone: body.customerPhone || null,
        company_name: body.company || null,
        tax_code: body.vatInvoice ? body.taxCode || null : null,
        vat_invoice: body.vatInvoice ? 1 : 0,
        shipping_address: shipping.address || null,
        shipping_city: shipping.city || null,
        shipping_country: "Việt Nam",
        items_json: JSON.stringify(items),
        note
      }
    };
  }
});
