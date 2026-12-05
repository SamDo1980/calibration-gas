import { GASES, BALANCE_GASES, BALANCE_OTHER, BALANCE_TEXT_MAX, CYLINDERS, CUSTOM_PRICING, PRESETS, MAX_GASES } from '../data/custom-mix.js';
import { discounted } from './pricing.js';

export const gasById = id => GASES.find(gas => gas.id === id);
export const balanceById = id => BALANCE_GASES.find(gas => gas.id === id) ?? BALANCE_GASES[0];
export const isBalanceId = id => id === BALANCE_OTHER || BALANCE_GASES.some(gas => gas.id === id);
const cleanText = text => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, BALANCE_TEXT_MAX);

/** Short balance-gas label for names and the total line: "N₂", "Ar", or the customer's own text. */
export function balanceLabel(balance, balanceText, language = 'en') {
  if (balance === BALANCE_OTHER) return cleanText(balanceText);
  const gas = balanceById(balance);
  return language === 'vi' && gas.formula_vi ? gas.formula_vi : gas.formula;
}

/** Error key for the balance gas choice, or null. */
export function balanceError(balance, balanceText, components = []) {
  if (balance === BALANCE_OTHER) return cleanText(balanceText) ? null : 'Enter the balance gas you need.';
  const linked = balanceById(balance).gas;
  return linked && components.some(c => c.gas === linked) ? 'The balance gas cannot also be one of the gases.' : null;
}
export const cylinderBySize = size => CYLINDERS.find(cylinder => cylinder.size === size);
export const UNITS = ['%', 'ppm'];
export const unitsFor = () => UNITS;
export const unitLabel = unit => unit;

/** Concentration in % vol (ppm ÷ 10,000). NaN for an invalid entry. */
export function toVolPercent({ gas, value, unit }) {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return NaN;
  if (unit === 'ppm') return number / 10_000;
  if (unit !== '%') return NaN;
  return number;
}

/** Error key for one component, or null when it is valid. */
export function componentError(component) {
  const number = Number(component.value);
  if (component.value === '' || component.value === null || !Number.isFinite(number) || number <= 0) return 'Enter a concentration above 0.';
  if (component.unit === 'ppm' ? number > 1_000_000 : number > 100) return component.unit === 'ppm' ? 'Enter a value up to 1,000,000 ppm.' : 'Enter a value up to 100.';
  return null;
}

/** Validation for the whole mixture: { valid, total (% vol), balance (% vol), error }. */
export function checkMixture(components) {
  if (!components.length) return { valid: false, total: 0, balance: 100, error: 'Add at least one gas.' };
  const total = components.reduce((sum, component) => sum + (toVolPercent(component) || 0), 0);
  const rounded = Math.round(total * 1e6) / 1e6;
  if (rounded > 100) return { valid: false, total: rounded, balance: 0, error: 'The gases add up to more than 100%. Lower a concentration.' };
  if (components.length > MAX_GASES) return { valid: false, total: rounded, balance: 100 - rounded, error: 'Max 10 gases per mixture.' };
  const rowError = components.some(component => componentError(component));
  return { valid: !rowError, total: rounded, balance: Math.round((100 - rounded) * 1e6) / 1e6, error: null };
}

const order = gas => GASES.findIndex(item => item.id === gas);
const sorted = components => [...components].sort((a, b) => order(a.gas) - order(b.gas));

/** "O₂ 20.9% · CO 500 ppm · CH₄ 3%", in the page language's number format. */
export function formatComposition(components, language = 'en') {
  const number = new Intl.NumberFormat(language === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: 4 });
  return sorted(components).map(({ gas, value, unit }) => {
    const shown = number.format(Number(value));
    return `${gasById(gas).formula} ${unit === 'ppm' ? `${shown} ppm` : `${shown}%`}`;
  }).join(' · ');
}

export const formatVol = (value, language = 'en') =>
  new Intl.NumberFormat(language === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: 4 }).format(value);

// Same mixture = same gases at the same % vol (any unit) with the same balance gas.
const mixtureKey = (components, balance, balanceText = '') =>
  `${sorted(components).map(c => `${c.gas}:${Math.round(toVolPercent(c) * 1e6)}`).join(',')}|${balance}${balance === BALANCE_OTHER ? `:${cleanText(balanceText).toLowerCase()}` : ''}`;

function hash(text) {
  let h = 0x811c9dc5;
  for (const char of text) { h ^= char.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0').slice(0, 6).toUpperCase();
}

/** Catalogue SKU for an unchanged standard mixture in one of its catalogue sizes, else null. */
export function matchPreset(spec, catalogue) {
  if (spec.balance !== 'n2') return null;
  const key = mixtureKey(spec.components, 'n2');
  for (const [familyId, components] of Object.entries(PRESETS)) {
    if (mixtureKey(components, 'n2') !== key) continue;
    return catalogue.products.find(product => product.product_family_id === familyId && product.dimensions_display === spec.size) ?? null;
  }
  return null;
}

/** Price of a mixture: one price per cylinder size, whatever the gases (final prices, 2026-12-03). */
export function customPrice(spec) {
  const VND = CUSTOM_PRICING.cylinderVND[spec.size];
  return { VND, USD: Math.round(VND / CUSTOM_PRICING.USD_RATE_VND) };
}

/** A product object (same shape as products.json, prices already −10%) for a custom mixture. */
export function buildCustomProduct(spec, imageURL) {
  const components = sorted(spec.components).map(({ gas, value, unit }) => ({ gas, value: Number(value), unit }));
  const balanceId = spec.balance === BALANCE_OTHER ? BALANCE_OTHER : balanceById(spec.balance).id;
  const clean = { components, balance: balanceId, ...(balanceId === BALANCE_OTHER ? { balanceText: cleanText(spec.balanceText) } : {}), size: spec.size };
  const id = `CUSTOM-${hash(`${mixtureKey(components, clean.balance, clean.balanceText)}|${clean.size}`)}`;
  const cylinder = cylinderBySize(clean.size);
  const composition_en = formatComposition(components, 'en');
  const composition_vi = formatComposition(components, 'vi');
  return {
    id, barcode: id, internal_reference: id, product_family_id: 'CUSTOM',
    display_name_en: `Calibration gas ${composition_en}, balance ${balanceLabel(clean.balance, clean.balanceText, 'en')}`,
    display_name_vi: `Khí chuẩn ${composition_vi}, nền ${balanceLabel(clean.balance, clean.balanceText, 'vi')}`,
    composition_en, composition_vi,
    cylinder_en: cylinder.name_en, cylinder_vi: cylinder.name_vi,
    dimensions_display: clean.size, edition: 'Refillable cylinder',
    prices: CUSTOM_PRICING.finalPrices ? customPrice(clean) : discounted(customPrice(clean)), currency: 'VND', unit: 'cylinder',
    image_url: imageURL, custom_spec: clean,
  };
}

/** Product for the builder's current mixture + size: the catalogue SKU when it is a standard mixture, else custom. */
export function resolveMixProduct(spec, catalogue, imageURL) {
  return matchPreset(spec, catalogue) ?? buildCustomProduct(spec, imageURL);
}

// Custom mixtures in the order are kept in the browser so the cart can restore them after a reload.
export const CUSTOM_MIXES_KEY = 'calibration-gas.custom-mixes.v1';
export function loadCustomProducts(storage, imageURL) {
  try {
    const saved = JSON.parse(storage?.getItem(CUSTOM_MIXES_KEY) ?? 'null');
    if (saved?.version !== 1 || !Array.isArray(saved.specs)) return [];
    return saved.specs.filter(spec => cylinderBySize(spec?.size) && Array.isArray(spec.components)
      && spec.components.every(c => gasById(c.gas) && UNITS.includes(c.unit) && !componentError(c)) && checkMixture(spec.components).valid
      && isBalanceId(spec.balance) && !balanceError(spec.balance, spec.balanceText, spec.components))
      .map(spec => buildCustomProduct(spec, imageURL));
  } catch { return []; }
}
export function saveCustomProducts(storage, products) {
  try { storage?.setItem(CUSTOM_MIXES_KEY, JSON.stringify({ version: 1, specs: products.map(product => product.custom_spec) })); } catch { /* Session only. */ }
}
