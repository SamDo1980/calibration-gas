// Builds the one-page A4 catalogue (catalogue/catalogue.html) as PDF in English and Vietnamese with headless Chrome.
// The page reads the site's own data (prices −10%, gases, balance gases, cylinders, footer contacts), so rebuild
// after any change to them (template §12.4).   Usage: node scripts/build-catalogue.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].find(file => fs.existsSync(file));
if (!CHROME) { console.error('Chrome or Edge not found.'); process.exit(1); }

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  fs.readFile(file, (error, data) => {
    if (error) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();

const build = path.join(root, 'build');
fs.mkdirSync(build, { recursive: true });
for (const lang of ['en', 'vi']) {
  const out = path.join(build, `calibration-gas-catalogue-${lang}.pdf`);
  // Chrome runs in another process, so the server must keep answering while it prints: run it asynchronously.
  await new Promise((resolve, reject) => {
    const args = ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', '--run-all-compositor-stages-before-draw',
      '--virtual-time-budget=10000', `--print-to-pdf=${out}`, `http://127.0.0.1:${port}/catalogue/catalogue.html?lang=${lang}`];
    import('node:child_process').then(({ spawn }) => {
      const child = spawn(CHROME, args, { stdio: 'ignore' });
      child.on('exit', code => (code === 0 ? resolve() : reject(new Error(`Chrome exited with ${code}`))));
    });
  });
  // Exactly one page (template §12.4): count the PDF's page objects.
  const pages = (fs.readFileSync(out, 'latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  const target = path.join(root, 'assets', `calibration-gas-catalogue-${lang}.pdf`);
  try { fs.copyFileSync(out, target); } catch (error) { console.error(`Could not overwrite ${target} (is it open in a viewer?)`); throw error; }
  console.log(`${lang}: ${pages} page(s), ${Math.round(fs.statSync(out).size / 1024)} KB → assets/calibration-gas-catalogue-${lang}.pdf`);
}
server.close();
