import { PaymentError } from "../../payment-kit/server/index.js";
import { resolveOrderItems } from "../_lib/catalog.js";
import { quoteShipping, SHIPPING_CARRIER } from "../_lib/shipping.js";

// Báo phí vận chuyển Viettel Post cho giỏ hàng + địa chỉ. Giá hàng và khối lượng được tính lại ở server.
export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json().catch(() => null);
    const { items, subtotal } = resolveOrderItems(body?.items);
    if (!items.length) throw new PaymentError("Giỏ hàng trống hoặc sản phẩm không hợp lệ", 422);

    const quote = await quoteShipping(env, { items, subtotal, address: body?.shipping?.address, city: body?.shipping?.city });
    return Response.json({ carrier: SHIPPING_CARRIER, fee: quote.fee, hours: quote.hours });
  } catch (err) {
    if (err instanceof PaymentError) return Response.json({ error: err.message }, { status: err.status });
    console.error(err);
    return Response.json({ error: "Không tính được phí vận chuyển. Vui lòng thử lại." }, { status: 500 });
  }
}
