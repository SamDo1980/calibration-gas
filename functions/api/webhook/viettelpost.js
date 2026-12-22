// Endpoint nhận webhook hành trình đơn hàng của Viettel Post (bắt buộc khai báo để kích hoạt tài khoản Partner).
// Tài liệu: https://partner2.viettelpost.vn/document/webhook
// Web không tự tạo vận đơn nên ở đây chỉ xác thực, ghi log và trả HTTP 200 (Viettel Post yêu cầu dưới 1 giây).
// Tuỳ chọn: đặt secret VTP_WEBHOOK_SECRET trùng với "TOKEN" khai báo bên Viettel Post để từ chối nguồn lạ.
export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => null);
  if (env.VTP_WEBHOOK_SECRET && body?.TOKEN !== env.VTP_WEBHOOK_SECRET) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  // Chỉ ghi mã vận đơn và trạng thái, không ghi thông tin người nhận.
  if (body?.DATA) console.log("Viettel Post webhook:", body.DATA.ORDER_NUMBER, body.DATA.ORDER_STATUS);
  return Response.json({ success: true });
}
