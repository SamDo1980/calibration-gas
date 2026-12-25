import { hmacSha256Hex, timingSafeEqual } from "../hmac.js";
import { PaymentError } from "../errors.js";

const SANDBOX_ENDPOINT = "https://sb-openapi.zalopay.vn/v2/create";
const createEndpoint = (env) => env.ZALOPAY_ENDPOINT || SANDBOX_ENDPOINT;
const queryEndpoint = (env) => createEndpoint(env).replace(/\/create$/, "/query");
// How long the customer has to pay (Zalopay's own default, sent explicitly because checkPayment relies on it).
const EXPIRE_SECONDS = 15 * 60;
// Query answers that say nothing about the payment itself: bad request, limits, maintenance, not started (-49).
const INCONCLUSIVE = [-49, -92, -101, -401, -402, -429, -500, -999];

// All three come from Zalopay's integration email. There is no built-in fallback: Zalopay now refuses
// its old public test keys, and a public callback key would let anyone forge a "paid" notification.
// Trimmed because keys pasted from an email often carry a stray space or line break.
function credentials(env) {
  const names = ["ZALOPAY_APP_ID", "ZALOPAY_KEY1", "ZALOPAY_KEY2"];
  const [appId, key1, key2] = names.map((name) => String(env[name] || "").trim());
  const missing = names.filter((name) => !String(env[name] || "").trim());
  if (missing.length) {
    console.error(`Zalopay thiếu cấu hình: ${missing.join(", ")}`);
    throw new PaymentError(`Zalopay chưa được cấu hình (thiếu ${missing.join(", ")})`, 503);
  }
  return { appId, key1, key2 };
}

function vietnamDatePrefix() {
  const d = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const yy = String(d.getUTCFullYear()).slice(2);
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${yy}${mm}${dd}`;
}

// What the customer sees in their Zalopay transaction history. Zalopay's review asks for exactly
// "<merchant name> - Thanh toán đơn hàng #<order id>", nothing else (no product list).
const defaultDescription = (order, env) =>
  `${String(env.ZALOPAY_MERCHANT_NAME || "").trim() || "Merchant"} - Thanh toán đơn hàng #${order.id}`;

export function zalopayProvider({ callbackRoute = "/api/webhook/zalopay", description = defaultDescription } = {}) {
  return {
    currency: () => "VND",

    async createPayment({ env, order, siteUrl, returnUrl }) {
      const { appId, key1 } = credentials(env);
      const appTransId = `${vietnamDatePrefix()}_${order.id}`;
      const appTime = Date.now();
      const appUser = "guest";
      const amount = Math.round(order.amount);
      // Empty list = the gateway shows every method in the merchant's contract (international cards included).
      const embedData = JSON.stringify({ redirecturl: returnUrl, preferred_payment_method: [] });
      const item = "[]";

      const macInput = [appId, appTransId, appUser, amount, appTime, embedData, item].join("|");
      const mac = await hmacSha256Hex(key1, macInput);

      const res = await fetch(createEndpoint(env), {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          app_id: String(appId),
          app_user: appUser,
          app_time: String(appTime),
          amount: String(amount),
          app_trans_id: appTransId,
          embed_data: embedData,
          item,
          bank_code: "",
          expire_duration_seconds: String(EXPIRE_SECONDS),
          // Zalopay allows 256 characters; an order with many products is longer than that.
          description: description(order, env).slice(0, 256),
          callback_url: `${siteUrl}${callbackRoute}`,
          mac
        })
      });
      const json = await res.json();
      if (json.return_code !== 1 || !json.order_url) {
        // What was used, without the keys themselves: the endpoint tells sandbox from production, and a
        // key of the wrong length points to a copy / paste mistake.
        console.error("Zalopay tạo đơn lỗi:", JSON.stringify(json),
          `endpoint=${createEndpoint(env)} app_id=${appId} key1_length=${key1.length}`);
        // The code (e.g. -402 = wrong key / app id) is enough to diagnose from the browser.
        throw new PaymentError(`Zalopay từ chối tạo giao dịch (mã ${json.sub_return_code ?? json.return_code})`, 502);
      }
      return { providerTransId: appTransId, payUrl: json.order_url };
    },

    // Ask Zalopay what became of an order -> "paid" | "failed" | "pending". "failed" is final: cancelled,
    // refused or expired, so its link is dead and the customer needs a new payment.
    async checkPayment({ env, order, confirmPaid }) {
      const { appId, key1 } = credentials(env);
      const mac = await hmacSha256Hex(key1, [appId, order.provider_trans_id, key1].join("|"));
      const res = await fetch(queryEndpoint(env), {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ app_id: String(appId), app_trans_id: order.provider_trans_id, mac }),
        signal: AbortSignal.timeout(8000)
      });
      const json = await res.json();
      const code = Number(json.return_code), subCode = Number(json.sub_return_code);
      if (code === 1) return (await confirmPaid(order.id, { amount: json.amount, currency: "VND" })).ok ? "paid" : "pending";
      if (code === 2 && !INCONCLUSIVE.includes(subCode)) return "failed";
      if (code === 2 && subCode !== -49) {
        console.error(`Zalopay tra cứu đơn ${order.id} lỗi:`, JSON.stringify(json));
        return "pending";
      }
      // Not paid yet: the link still works until it expires (one extra minute for clock differences).
      const expired = Date.now() - Date.parse(order.created_at) > (EXPIRE_SECONDS + 60) * 1000;
      return expired && !json.is_processing ? "failed" : "pending";
    },

    async handleWebhook({ request, env, confirmPaid }) {
      try {
        const { data, mac } = await request.json();
        const expected = await hmacSha256Hex(credentials(env).key2, data);
        if (!timingSafeEqual(expected, mac)) {
          return Response.json({ return_code: 2, return_message: "mac not matched" });
        }

        const info = JSON.parse(data);
        const orderId = String(info.app_trans_id).slice(String(info.app_trans_id).indexOf("_") + 1);
        const result = await confirmPaid(orderId, { amount: info.amount, currency: "VND" });
        if (!result.ok) return Response.json({ return_code: 2, return_message: result.reason });

        return Response.json({ return_code: 1, return_message: "success" });
      } catch (err) {
        console.error(err);
        return Response.json({ return_code: 0, return_message: "error" });
      }
    },
  };
}
