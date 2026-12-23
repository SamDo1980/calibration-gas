async function odooCall(env, service, method, args) {
  const res = await fetch(`${env.ODOO_URL}/jsonrpc`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      method: "call",
      params: { service, method, args },
      id: Date.now(),
    }),
  });
  const data = await res.json();
  console.log(`Odoo ${service}.${method} kết quả:`, data.result);
  if (data.error) {
    throw new Error(`Odoo lỗi: ${data.error.data?.message || JSON.stringify(data.error)}`);
  }
  return data.result;
}

async function odooLogin(env) {
  const uid = await odooCall(env, "common", "login", [
    env.ODOO_DB,
    env.ODOO_USERNAME,
    env.ODOO_API_KEY,
  ]);
  if (!uid) throw new Error("Odoo login thất bại — kiểm tra ODOO_DB/USERNAME/API_KEY");
  return uid;
}

// ODOO_COMPANY_ID: công ty nhận đơn (hệ thống nhiều công ty).
const companyIdOf = (env) => Number(env.ODOO_COMPANY_ID) || null;

function execute(env, uid, model, method, args, kwargs = {}) {
  const companyId = companyIdOf(env);
  if (companyId) kwargs = { ...kwargs, context: { ...kwargs.context, allowed_company_ids: [companyId] } };
  console.log(`Chạy Odoo ${model}.${method}(${JSON.stringify(args)}, ${JSON.stringify(kwargs)})`);
  return odooCall(env, "object", "execute_kw", [env.ODOO_DB, uid, env.ODOO_API_KEY, model, method, args, kwargs]);
}

const firstId = (result) => (Array.isArray(result) ? result[0] : result) || null;

async function findCountryId(env, uid, countryName) {
  if (!countryName) return false;
  const ids = await execute(env, uid, "res.country", "search", [[["name", "=ilike", countryName]]], { limit: 1 });
  return ids?.[0] || false;
}

async function findOrCreatePartner(env, uid, customer, reference) {
  if (customer.email) {
    const ids = await execute(env, uid, "res.partner", "search", [[["email", "=ilike", customer.email]]], {
      limit: 1,
      order: "id desc",
    });
    if (ids?.[0]) return ids[0];
  }

  const values = {
    name: customer.name || customer.email || `Customer ${reference}`,
    email: customer.email || false,
    phone: customer.phone || false,
    street: customer.street || false,
    city: customer.city || false,
    country_id: await findCountryId(env, uid, customer.country),
  };
  if (customer.company) values.company_name = customer.company;

  return firstId(await execute(env, uid, "res.partner", "create", [values]));
}

async function findOrCreateProduct(env, uid, line) {
  const domain = line.sku ? [["default_code", "=", line.sku]] : [["name", "=", line.productName]];
  const companyId = companyIdOf(env);
  if (companyId) domain.push(["company_id", "in", [false, companyId]]);
  const ids = await execute(env, uid, "product.product", "search", [domain], { limit: 1 });
  if (ids?.[0]) return ids[0];
  // Dòng có mã nội bộ phải là sản phẩm đã có sẵn: không tự tạo để tránh sinh sản phẩm rác.
  if (line.sku) throw new Error(`Odoo chưa có sản phẩm mã nội bộ ${line.sku} (hoặc sản phẩm thuộc công ty khác)`);

  const values = {
    name: line.productName,
    list_price: line.unitPrice,
    sale_ok: true,
    type: "consu"
  };
  return firstId(await execute(env, uid, "product.product", "create", [values]));
}

async function sendSaleOrderEmail(env, uid, saleOrderId) {
  const action = await execute(env, uid, "sale.order", "action_quotation_send", [[saleOrderId]]);
  const context = action?.context || {};
  const wizardId = firstId(await execute(env, uid, "mail.compose.message", "create", [{}], { context }));
  await execute(env, uid, "mail.compose.message", "action_send_mail", [[wizardId]], { context });
}

// Ngày giao dự kiến (Delivery Date) = hôm nay + ODOO_DELIVERY_DAYS ngày, dạng giờ UTC mà Odoo nhận.
function deliveryDate(env) {
  const days = Number(env.ODOO_DELIVERY_DAYS) > 0 ? Number(env.ODOO_DELIVERY_DAYS) : 7;
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 19).replace("T", " ");
}

// Thuế của dòng hàng: ID khai trong env, nếu không thì thuế bán ra đúng % (chưa gồm trong giá) của công ty.
async function findSaleTaxId(env, uid, percent, envId) {
  if (Number(envId)) return Number(envId);
  if (!percent) return null;
  const domain = [["type_tax_use", "=", "sale"], ["amount_type", "=", "percent"], ["amount", "=", percent]];
  if (companyIdOf(env)) domain.push(["company_id", "=", companyIdOf(env)]);
  const taxes = await execute(env, uid, "account.tax", "search_read", [domain], { fields: ["price_include"] });
  const tax = taxes.find((t) => !t.price_include);
  if (!tax) throw new Error(`Không tìm thấy thuế bán ra ${percent}% (chưa gồm trong giá) — đặt ODOO_SALE_TAX_ID`);
  return tax.id;
}

/**
 * SO -> xác nhận -> hóa đơn (ghi sổ) -> thanh toán cho hóa đơn. `result` được điền dần sau mỗi bước,
 * nên khi lỗi giữa chừng vẫn biết Odoo đã có những chứng từ nào.
 * sale: { reference, origin, note, customer, lines: [{..., taxPercent, taxId}], paidAmount, journalId }
 */
export async function createOdooSaleOrder(env, sale, { sendEmail = true } = {}, result = {}) {
  const lines = Array.isArray(sale.lines) ? sale.lines : [];
  if (!lines.length) throw new Error(`Đơn ${sale.reference} không có sản phẩm để tạo Sales Order`);
  const customer = sale.customer || {};
  const companyId = companyIdOf(env);

  const uid = await odooLogin(env);
  const partnerId = await findOrCreatePartner(env, uid, customer, sale.reference);

  const prepared = [];
  for (const line of lines) {
    const taxId = await findSaleTaxId(env, uid, line.taxPercent, line.taxId);
    prepared.push({
      product_id: await findOrCreateProduct(env, uid, line),
      name: line.description || line.productName,
      quantity: line.quantity,
      price_unit: line.unitPrice,
      // [6, 0, ids] thay toàn bộ thuế mặc định của sản phẩm, để tổng Odoo khớp số tiền khách đã trả.
      tax_ids: [[6, 0, taxId ? [taxId] : []]]
    });
  }

  result.saleOrderId = firstId(await execute(env, uid, "sale.order", "create", [{
    partner_id: partnerId,
    client_order_ref: sale.reference,
    origin: sale.origin || sale.reference,
    commitment_date: deliveryDate(env),
    ...(companyId ? { company_id: companyId } : {}),
    order_line: prepared.map(({ quantity, ...line }) => [0, 0, { ...line, product_uom_qty: quantity }]),
    ...(sale.note ? { note: sale.note } : {})
  }]));

  const [saleOrder] = await execute(env, uid, "sale.order", "read", [[result.saleOrderId]], { fields: ["name", "currency_id"] });
  if (saleOrder.currency_id?.[1] !== "VND") {
    throw new Error(`Sales Order dùng tiền tệ ${saleOrder.currency_id?.[1]}, cần VND (kiểm tra bảng giá của khách)`);
  }
  await execute(env, uid, "sale.order", "action_confirm", [[result.saleOrderId]]);

  if (sendEmail && customer.email) {
    try {
      await sendSaleOrderEmail(env, uid, result.saleOrderId);
      result.emailSent = true;
    } catch (err) {
      console.error(`Odoo gửi email Sales Order ${result.saleOrderId} lỗi:`, err.message);
    }
  }

  // Tạo hóa đơn trực tiếp và gắn vào dòng SO: chạy được cả khi sản phẩm đặt "xuất hóa đơn theo giao hàng".
  const soLines = await execute(env, uid, "sale.order.line", "search", [[["order_id", "=", result.saleOrderId]]], { order: "id" });
  result.invoiceId = firstId(await execute(env, uid, "account.move", "create", [{
    move_type: "out_invoice",
    partner_id: partnerId,
    ...(companyId ? { company_id: companyId } : {}),
    currency_id: saleOrder.currency_id[0],
    invoice_origin: saleOrder.name,
    ref: sale.reference,
    invoice_line_ids: prepared.map((line, i) => [0, 0, { ...line, sale_line_ids: [[6, 0, [soLines[i]]]] }])
  }]));

  const [invoice] = await execute(env, uid, "account.move", "read", [[result.invoiceId]], { fields: ["amount_total"] });
  if (Math.abs(invoice.amount_total - sale.paidAmount) > 1) {
    throw new Error(`Hóa đơn ${invoice.amount_total} VND khác số khách trả ${sale.paidAmount} VND — để nháp, chưa ghi nhận thanh toán`);
  }
  await execute(env, uid, "account.move", "action_post", [[result.invoiceId]]);

  if (!sale.journalId) throw new Error("Chưa khai sổ nhật ký thanh toán — hóa đơn đã ghi sổ, chưa ghi nhận thanh toán");
  const context = { active_model: "account.move", active_ids: [result.invoiceId] };
  const wizardId = firstId(await execute(env, uid, "account.payment.register", "create", [{
    journal_id: sale.journalId,
    amount: sale.paidAmount,
    communication: sale.reference
  }], { context }));
  await execute(env, uid, "account.payment.register", "action_create_payments", [[wizardId]], { context });
  result.paid = true;

  return result;
}

// Email đơn hàng cho khách chỉ gửi khi đặt ODOO_SEND_EMAIL = "true".
// record(env, order, { saleOrderId, invoiceId, paid, error }) lưu kết quả để đối soát đơn lỗi.
export function odooSaleOrderStep({ toSaleOrder, sendEmail = true, record = async () => {} }) {
  return {
    name: "odoo-sale-order",
    enabled: (env) => Boolean(env.ODOO_URL),
    async run(env, order) {
      const result = {};
      try {
        await createOdooSaleOrder(env, toSaleOrder(order, env), { sendEmail: sendEmail && env.ODOO_SEND_EMAIL === "true" }, result);
        console.log(`Odoo ${order.id}: SO ${result.saleOrderId}, hóa đơn ${result.invoiceId}, đã ghi thanh toán`);
      } catch (err) {
        result.error = err?.message || String(err);
        throw err;
      } finally {
        await record(env, order, result);
      }
    }
  };
}
