// Token Viettel Post: web tự đăng nhập bằng tài khoản Partner (Login -> ownerconnect).
// Tài liệu: https://partner2.viettelpost.vn/document/token-authen
//
// Bảo mật:
//   - VTP_USERNAME, VTP_PASSWORD là Secret trên Cloudflare, không ghi trong code hay wrangler.toml.
//   - Token chỉ nằm trong bộ nhớ của server: không lưu database, không ghi log, không trả về trình duyệt.
// Nếu đã đặt secret VTP_TOKEN thì dùng luôn token đó, không đăng nhập.
const DEFAULT_BASE = "https://partner.viettelpost.vn";
const TIMEOUT_MS = 8_000;
const REFRESH_MS = 12 * 60 * 60 * 1000;
// Đăng nhập lỗi thì chờ rồi mới thử lại, để sai mật khẩu không làm tài khoản bị khoá.
const RETRY_AFTER_FAILURE_MS = 5 * 60 * 1000;

export const vtpBase = (env) => (env.VTP_API_BASE || DEFAULT_BASE).replace(/\/$/, "");
export const hasVtpCredentials = (env) => Boolean(env.VTP_TOKEN || (env.VTP_USERNAME && env.VTP_PASSWORD));

let cache = null; // { key, expires, promise }

async function call(env, path, token) {
  const res = await fetch(`${vtpBase(env)}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json;charset=UTF-8", ...(token ? { Token: token } : {}) },
    body: JSON.stringify({ USERNAME: env.VTP_USERNAME, PASSWORD: env.VTP_PASSWORD }),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  const json = await res.json().catch(() => null);
  if (!json || json.error || json.status !== 200 || !json.data?.token) {
    // Chỉ ghi mã trạng thái và câu báo lỗi, không ghi nội dung gửi đi hay token.
    throw new Error(`Đăng nhập Viettel Post lỗi (${path}, HTTP ${res.status}): ${json?.message || "không rõ lý do"}`);
  }
  return json.data.token;
}

async function login(env) {
  const shortToken = await call(env, "/v2/user/Login");
  return call(env, "/v2/user/ownerconnect", shortToken);
}

export function getVtpToken(env) {
  if (env.VTP_TOKEN) return Promise.resolve(env.VTP_TOKEN);
  const key = `${vtpBase(env)}|${env.VTP_USERNAME}|${env.VTP_PASSWORD}`;
  if (cache?.key === key && Date.now() < cache.expires) return cache.promise;

  const entry = { key, expires: Date.now() + REFRESH_MS, promise: login(env) };
  entry.promise.catch(() => { entry.expires = Date.now() + RETRY_AFTER_FAILURE_MS; });
  cache = entry;
  return entry.promise;
}

/** Gọi API Viettel Post có kèm token. Token bị từ chối thì đăng nhập lại đúng một lần. */
export async function vtpPost(env, path, body, timeoutMs = TIMEOUT_MS) {
  const send = async () => {
    const res = await fetch(`${vtpBase(env)}${path}`, {
      method: "POST",
      headers: { Token: await getVtpToken(env), "Content-Type": "application/json;charset=UTF-8" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs)
    });
    return { httpStatus: res.status, json: await res.json().catch(() => null) };
  };

  let reply = await send();
  const rejected = [reply.httpStatus, reply.json?.status].some((s) => s === 401 || s === 403) ||
    (reply.json?.error && /token/i.test(String(reply.json.message)));
  if (rejected && !env.VTP_TOKEN) {
    cache = null;
    reply = await send();
  }
  return reply;
}
