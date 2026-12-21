// Phí vận chuyển nội địa qua Viettel Post (API "Tính cước sử dụng địa chỉ chi tiết").
// Tài liệu: https://partner2.viettelpost.vn/document/charges-detail-address
//   POST {VTP_API_BASE}/v2/order/getPriceNlp, header `Token`, địa chỉ dạng chuỗi (không cần ID địa danh).
//
// Cấu hình (wrangler.toml / Cloudflare Pages):
//   secret VTP_TOKEN        token dài hạn (Login -> ownerconnect, hiệu lực 1 năm)
//   VTP_SENDER_ADDRESS      địa chỉ kho gửi hàng, ví dụ "Số 1 đường A, Phường B, Thành phố Hồ Chí Minh"
//   VTP_ORDER_SERVICE       mã dịch vụ chính của tài khoản (lấy từ API "Lấy danh sách dịch vụ")
//   VTP_ORDER_SERVICE_ADD   (tuỳ chọn) mã dịch vụ cộng thêm
//   VTP_SENDER_NAME, VTP_SENDER_PHONE  người gửi trên vận đơn (chỉ cần khi bật VTP_AUTO_BOOK = "true"; mặc định tắt, vận đơn tạo tay)
//   VTP_API_BASE            mặc định https://partner.viettelpost.vn (môi trường thử: https://partnerdev.viettelpost.vn)
import { PaymentError } from "../../payment-kit/server/index.js";

export const SHIPPING_CARRIER = "viettelpost";

// ⚠ ƯỚC LƯỢNG: khối lượng gửi đi của MỘT bình (gram) = bình rỗng + khí + bao bì.
// Thay bằng số cân thực tế trước khi mở bán, vì Viettel Post tính cước theo khối lượng.
export const CYLINDER_SHIPPING_GRAMS = Object.freeze({ "8 L": 7_000, "10 L": 9_000, "40 L": 60_000 });
const DEFAULT_ITEM_GRAMS = 9_000;

const DEFAULT_BASE = "https://partner.viettelpost.vn";
const TIMEOUT_MS = 8_000;
const MAX_ADDRESS = 200;
const MAX_CITY = 100;

// Thông báo lỗi của Viettel Post -> câu tiếng Việt hiển thị cho khách.
const FRIENDLY = [
  [/price does not apply/i, "Viettel Post chưa hỗ trợ giao đến địa chỉ này. Vui lòng kiểm tra lại địa chỉ hoặc liên hệ sales."],
  [/receiver|address/i, "Địa chỉ nhận hàng chưa hợp lệ. Vui lòng nhập đủ số nhà, đường, phường/xã và chọn đúng tỉnh/thành phố."],
  [/weight|service/i, "Không tính được phí vận chuyển cho đơn hàng này. Vui lòng liên hệ sales."]
];

function friendly(message) {
  const text = Array.isArray(message) ? message.join(" ") : String(message ?? "");
  return FRIENDLY.find(([pattern]) => pattern.test(text))?.[1] ?? "Không tính được phí vận chuyển. Vui lòng thử lại hoặc liên hệ sales.";
}

/** Gram cho một dòng hàng đã qua resolveOrderItems. */
function itemGrams(item) {
  return (CYLINDER_SHIPPING_GRAMS[item.customMix?.size] ?? DEFAULT_ITEM_GRAMS) * item.quantity;
}

// Viettel Post giới hạn chuỗi 150 BYTE (UTF-8), nên tiếng Việt có dấu chỉ còn khoảng 100 ký tự.
export const VTP_MAX_BYTES = 150;
export const utf8Bytes = (text) => new TextEncoder().encode(String(text ?? "")).length;
function clipBytes(text, max = VTP_MAX_BYTES) {
  let out = String(text ?? "").trim();
  while (utf8Bytes(out) > max) out = out.slice(0, -1);
  return out.trim();
}
const TOO_LONG = "Địa chỉ nhận hàng quá dài (tối đa khoảng 100 ký tự). Vui lòng rút gọn địa chỉ.";

/**
 * items: kết quả của resolveOrderItems (giá và khối lượng tính ở server, không tin trình duyệt).
 * Trả về { fee (VND), hours (thời gian giao cam kết), weightGrams }.
 */
export async function quoteShipping(env, { items, subtotal, address, city }) {
  const missing = ["VTP_TOKEN", "VTP_SENDER_ADDRESS", "VTP_ORDER_SERVICE"].filter((name) => !env[name]);
  if (missing.length) {
    console.error(`Viettel Post chưa cấu hình: thiếu ${missing.join(", ")}`);
    throw new PaymentError("Chưa tính được phí vận chuyển lúc này. Vui lòng liên hệ sales.", 503);
  }

  const street = String(address ?? "").trim().slice(0, MAX_ADDRESS);
  const province = String(city ?? "").trim().slice(0, MAX_CITY);
  if (!street || !province) throw new PaymentError("Vui lòng nhập địa chỉ và chọn tỉnh/thành phố giao hàng.", 422);

  const receiverAddress = `${street}, ${province}`;
  if (utf8Bytes(receiverAddress) > VTP_MAX_BYTES) throw new PaymentError(TOO_LONG, 422);

  const weightGrams = items.reduce((sum, item) => sum + itemGrams(item), 0);
  const body = {
    SENDER_ADDRESS: env.VTP_SENDER_ADDRESS,
    RECEIVER_ADDRESS: receiverAddress,
    PRODUCT_TYPE: "HH",
    PRODUCT_WEIGHT: weightGrams,
    PRODUCT_PRICE: subtotal,
    MONEY_COLLECTION: 0,
    NATIONAL_TYPE: 1, // 1 = bảng giá trong nước
    PRODUCT_LENGTH: 0,
    PRODUCT_WIDTH: 0,
    PRODUCT_HEIGHT: 0,
    ORDER_SERVICE: env.VTP_ORDER_SERVICE,
    ORDER_SERVICE_ADD: env.VTP_ORDER_SERVICE_ADD || ""
  };

  let json;
  try {
    const res = await fetch(`${(env.VTP_API_BASE || DEFAULT_BASE).replace(/\/$/, "")}/v2/order/getPriceNlp`, {
      method: "POST",
      headers: { Token: env.VTP_TOKEN, "Content-Type": "application/json;charset=UTF-8" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    json = await res.json();
  } catch (err) {
    console.error("Viettel Post không phản hồi:", err);
    throw new PaymentError("Chưa kết nối được Viettel Post để tính phí vận chuyển. Vui lòng thử lại.", 502);
  }

  const data = json?.data;
  const fee = Number(data?.MONEY_TOTAL);
  if (json?.error || json?.status !== 200 || !Number.isFinite(fee) || fee < 0) {
    console.error("Viettel Post từ chối tính cước:", JSON.stringify({ status: json?.status, message: json?.message, weightGrams }));
    throw new PaymentError(friendly(json?.message), 422);
  }
  return { fee: Math.round(fee), hours: Number(data.KPI_HT) || null, weightGrams };
}

// "0901 234 567" / "+84901234567" / "84901234567" -> "0901234567"
export function normalizePhone(value) {
  const digits = String(value ?? "").replace(/\D/g, "");
  return digits.startsWith("84") ? `0${digits.slice(2)}` : digits;
}

/**
 * Tạo vận đơn Viettel Post cho một đơn ĐÃ THANH TOÁN (API "Tạo đơn sử dụng địa chỉ chi tiết", POST /v2/order/createOrderNlp).
 * order: hàng của bảng `orders`; items: JSON đã lưu trong items_json.
 * Khách đã trả trước cả tiền hàng lẫn cước, nên ORDER_PAYMENT = 1 (không thu hộ) và MONEY_COLLECTION = 0.
 * Trả về { trackingCode }; ném Error (kèm lý do) nếu Viettel Post từ chối.
 */
export async function bookShipment(env, order, items) {
  const missing = ["VTP_TOKEN", "VTP_SENDER_NAME", "VTP_SENDER_PHONE", "VTP_SENDER_ADDRESS", "VTP_ORDER_SERVICE"].filter((name) => !env[name]);
  if (missing.length) throw new Error(`Thiếu cấu hình: ${missing.join(", ")}`);

  const receiverAddress = `${String(order.shipping_address ?? "").trim()}, ${String(order.shipping_city ?? "").trim()}`;
  if (utf8Bytes(receiverAddress) > VTP_MAX_BYTES) throw new Error(`Địa chỉ nhận quá ${VTP_MAX_BYTES} byte: ${receiverAddress}`);
  const phone = normalizePhone(order.customer_phone);
  if (!/^0\d{9,10}$/.test(phone)) throw new Error(`Số điện thoại nhận không hợp lệ: ${order.customer_phone}`);

  const quantity = items.reduce((sum, item) => sum + item.quantity, 0) || 1;
  const body = {
    ORDER_NUMBER: order.id,
    SENDER_FULLNAME: clipBytes(env.VTP_SENDER_NAME),
    SENDER_PHONE: normalizePhone(env.VTP_SENDER_PHONE),
    SENDER_ADDRESS: clipBytes(env.VTP_SENDER_ADDRESS),
    RECEIVER_FULLNAME: clipBytes(order.customer_name || order.customer_email || `Khách ${order.id}`),
    RECEIVER_PHONE: phone,
    RECEIVER_ADDRESS: receiverAddress,
    PRODUCT_NAME: clipBytes(items.map((item) => `${item.quantity}x ${item.name}`).join("; ") || "Bình khí chuẩn Handyman"),
    PRODUCT_QUANTITY: quantity,
    PRODUCT_PRICE: Math.max(0, (order.order_total_vnd ?? 0) - (order.shipping_fee_vnd ?? 0)),
    PRODUCT_WEIGHT: items.reduce((sum, item) => sum + itemGrams(item), 0),
    PRODUCT_LENGTH: 0,
    PRODUCT_WIDTH: 0,
    PRODUCT_HEIGHT: 0,
    ORDER_PAYMENT: 1, // 1 = không thu hộ (đã thanh toán online)
    ORDER_SERVICE: env.VTP_ORDER_SERVICE,
    ORDER_SERVICE_ADD: env.VTP_ORDER_SERVICE_ADD || null,
    PRODUCT_TYPE: "HH",
    ORDER_NOTE: clipBytes(`Đơn ${order.id}. Bình khí nặng, vui lòng gọi trước khi giao.`),
    MONEY_COLLECTION: 0,
    EXTRA_MONEY: 0,
    CHECK_UNIQUE: true, // một mã đơn chỉ tạo một vận đơn
    ENABLE_SORT_CODE: false
  };

  const res = await fetch(`${(env.VTP_API_BASE || DEFAULT_BASE).replace(/\/$/, "")}/v2/order/createOrderNlp`, {
    method: "POST",
    headers: { Token: env.VTP_TOKEN, "Content-Type": "application/json;charset=UTF-8" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS + 4_000)
  });
  const json = await res.json().catch(() => null);
  const trackingCode = json?.data?.ORDER_NUMBER;
  if (json?.error || json?.status !== 200 || !trackingCode) {
    const reason = Array.isArray(json?.message) ? json.message.join("; ") : json?.message;
    throw new Error(`Viettel Post từ chối tạo vận đơn (HTTP ${res.status}): ${reason || "không rõ lý do"}`);
  }
  return { trackingCode: String(trackingCode) };
}
