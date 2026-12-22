// pages_build_output_dir = "." đưa cả thư mục dự án lên web. Chỉ các đường dẫn dưới đây được phục vụ;
// mọi file khác (bảng tính, docs/, data-source/, *.sql, wrangler.toml, ...) trả 404.
// Thêm trang hoặc thư mục công khai mới thì phải thêm vào danh sách này.
const PUBLIC_PATHS = new Set(["/", "/index.html", "/policies", "/policies.html", "/favicon.ico", "/favicon.png"]);
const PUBLIC_PREFIXES = ["/assets/", "/src/", "/payment-kit/client/", "/api/"];

export function isPublicPath(pathname) {
  let path;
  try { path = decodeURIComponent(pathname); } catch { return false; }
  // Chặn mẹo đi vòng như /src/..%2fdocs/... hoặc dấu gạch chéo ngược.
  if (path.includes("..") || path.includes("\\") || path.includes("//")) return false;
  return PUBLIC_PATHS.has(path) || PUBLIC_PREFIXES.some((prefix) => path.startsWith(prefix));
}

export async function onRequest({ request, next }) {
  if (!isPublicPath(new URL(request.url).pathname)) return new Response("Not found", { status: 404 });
  return next();
}
