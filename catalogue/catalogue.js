// Calibration gas catalogue (A4, EN + VI). Reads the same data as the landing page:
// custom-mix.js (gases, balance gases, cylinders and their final prices) and the site footer.
import { element } from '../src/lib/dom.js';
import { language, t } from '../src/lib/locale.js';
import { customPrice } from '../src/lib/custom-mix.js';
import { formatPrice } from '../src/lib/storefront.js';
import { GASES, GAS_GROUPS, BALANCE_GASES, CYLINDERS } from '../src/data/custom-mix.js';
import { createFooter } from '../src/components/footer.js';

const vi = language === 'vi';
const L = (en, viText) => (vi ? viText : en);
const nameOf = item => (vi ? item.name_vi : item.name_en);

async function build() {
  const currency = vi ? 'VND' : 'USD';
  const sheet = document.querySelector('#sheet');

  // Header band: sky + logo + document title.
  const header = element('header', 'cat-header');
  const logo = element('img', 'cat-logo');
  logo.src = './assets/handyman-logo.png';
  logo.alt = 'Handyman — Where jobs get done';
  header.append(logo, element('p', 'cat-doc', L('Product catalogue', 'Catalogue sản phẩm')));

  // Hero: navy over the offshore photo, as on the landing page.
  const hero = element('section', 'cat-hero');
  const heroCopy = element('div', 'cat-hero-copy');
  const eyebrow = element('p', 'cat-eyebrow');
  eyebrow.append('CALIBRATION GAS ', element('span', '', 'BY HANDYMAN'));
  heroCopy.append(eyebrow, element('h1', '', t('CALIBRATION GAS CYLINDERS'))); // intro sentence removed 2026-12-03
  hero.append(heroCopy);

  // Prices by cylinder (2026-12-03): no standard mixtures; every mixture is built by the customer and
  // priced by its cylinder only. Final prices (CUSTOM_PRICING), no product codes for now.
  const standard = element('section', 'cat-block');
  standard.append(element('h2', 'cat-h2', L('Price by cylinder', 'Bảng giá theo bình')));
  const table = element('table', 'cat-table');
  const head = element('tr');
  for (const label of [L('Cylinder (refillable)', 'Bình (nạp lại được)'), L('Material', 'Vật liệu'), L('Unit price', 'Đơn giá')])
    head.append(element('th', '', label));
  table.append(element('thead'));
  table.tHead.append(head);
  const body = element('tbody');
  for (const cylinder of CYLINDERS) {
    const row = element('tr');
    const price = customPrice({ size: cylinder.size });
    row.append(element('td', 'cat-mix', cylinder.size), element('td', 'cat-cyl', vi ? cylinder.material_vi : cylinder.material_en),
      element('td', 'cat-price', formatPrice(price[currency], currency)));
    body.append(row);
  }
  table.append(body);
  standard.append(table,
    element('p', 'cat-note', L('One price per cylinder, whatever the gases and concentrations. Prices exclude VAT and shipping. Certificate of Analysis included. Preparation tolerance ±10%, certified accuracy ±2%, stability 12 months.',
      'Một giá cho mỗi bình, bất kể loại khí và nồng độ. Giá chưa gồm VAT và phí vận chuyển. Kèm giấy chứng nhận phân tích. Dung sai pha chế ±10%, độ chính xác chứng nhận ±2%, sử dụng trong 12 tháng.')));

  // Custom mixtures: what the online builder offers.
  const custom = element('section', 'cat-block cat-custom');
  custom.append(element('h2', 'cat-h2', L('Custom mixtures', 'Hỗn hợp tùy chỉnh')),
    element('p', 'cat-lead', L('Pick your gases, set each concentration in % or ppm and choose the balance gas. Order and see the price online.',
      'Chọn loại khí, đặt nồng độ từng khí theo % hoặc ppm và chọn khí nền. Đặt hàng và xem giá trực tuyến.')));
  // Redesigned 2026-12-02: one column per gas group (formula + name per line), then a strip of options.
  const gasGrid = element('div', 'cat-gas-grid');
  for (const group of GAS_GROUPS) {
    const col = element('div', 'cat-gas-col');
    col.append(element('h3', 'cat-h3', vi ? group.name_vi : group.name_en));
    const list = element('ul', 'cat-gas-list');
    for (const gas of GASES.filter(item => item.group === group.id)) {
      const row = element('li');
      row.append(element('strong', '', gas.formula), element('span', '', nameOf(gas)));
      list.append(row);
    }
    col.append(list);
    gasGrid.append(col);
  }
  const options = element('dl', 'cat-options');
  for (const [term, value] of [
    [t('Balance gas'), BALANCE_GASES.map(nameOf).join(' · ')],
    [L('Cylinders', 'Bình'), `${CYLINDERS.map(c => `${c.size} ${(vi ? c.material_vi : c.material_en).toLowerCase()}`).join(' · ')} — ${L('refillable', 'nạp lại được')}`],
    [L('On request', 'Theo yêu cầu'), `${L('Other balance gases and sizes, valves, ISO 17025 / 17034 / NIST certificates', 'Khí nền và dung tích khác, van, chứng nhận ISO 17025 / 17034 / NIST')}`],
  ]) {
    const cell = element('div');
    cell.append(element('dt', '', term), element('dd', '', value));
    options.append(cell);
  }
  // The two limits, highlighted (2026-12-03).
  const rule = element('p', 'cat-rule');
  rule.append(element('strong', '', L('Up to 10 gases per cylinder', 'Tối đa 10 loại khí mỗi bình')), ' · ',
    element('strong', '', L('total up to 100%', 'tổng nồng độ tối đa 100%')), ' · ', L('the rest is your balance gas', 'phần còn lại là khí nền'));
  custom.append(rule, gasGrid, options, element('p', 'cat-note', L(
    'Choose concentrations to match your detector model, range and sensor. On-request items: contact sales.',
    'Nồng độ chọn theo model máy, dải đo và cảm biến. Hạng mục theo yêu cầu: liên hệ sales.')));

  const footer = createFooter();
  footer.classList.add('cat-footer');
  footer.querySelector('.footer-legal')?.remove(); // catalogue keeps contacts only; the full legal footer is for the site
  sheet.append(header, hero, standard, custom, footer);
  document.title = L('Handyman Calibration Gas — Catalogue', 'Khí chuẩn Handyman — Catalogue');
  await document.fonts.ready;
  await Promise.all([...document.images].map(img => img.decode().catch(() => {})));
  window.catalogueReady = true;
}

build();
