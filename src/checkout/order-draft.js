import { countryByCode } from './countries.js';
import { vatOf } from '../lib/pricing.js';
import { hasRegionList, regionByCode } from './regions.js';
export const DRAFT_KEY = 'calibration-gas.order-draft.v1';
export const CUSTOMER_FIELDS = ['fullName', 'company', 'email', 'phone', 'taxCode'];
// Company and tax code are needed only when the customer asks for a VAT invoice (optional checkbox).
const INVOICE_FIELDS = ['company', 'taxCode'];
// cityProvinceCode: picked region (listed countries only); cityProvinceCountry: country the City / Province was entered for.
export const SHIPPING_FIELDS = ['country', 'countryCode', 'cityProvince', 'cityProvinceCode', 'cityProvinceCountry', 'address'];
const INTERNAL_SHIPPING_FIELDS = ['countryCode', 'cityProvinceCode', 'cityProvinceCountry'];
// Orders are always paid in full (the deposit option was removed 2026-10-03). The payload keeps
// `amountOption: 'full'` so the payment service receives the same order shape as before.
export const AMOUNT_OPTION = 'full';
export const PAYMENT_METHODS = ['card', 'paypal', 'zalopay', 'bank_transfer'];
// Per-currency restrictions: none now. The page is VND-only and PayPal is charged in USD by the server
// (functions/_lib/payments.js converts the VND total at USD_VND_RATE).
const METHOD_CURRENCIES = {};
// The storefront ships inside Vietnam only (Viettel Post).
const DOMESTIC_COUNTRY_CODE = 'VN';
export const methodOffered = (method, currency) => METHOD_CURRENCIES[method]?.includes(currency) ?? true;
const cleanFields = (value, fields) => Object.fromEntries(fields.map(key => [key, typeof value?.[key] === 'string' ? value[key].slice(0, 500) : '']));

export function restoreDraft(storage) {
  let saved;
  try { saved = JSON.parse(storage?.getItem(DRAFT_KEY)); } catch { /* Session-only draft. */ }
  const shipping = cleanFields(saved?.shipping, SHIPPING_FIELDS);
  // Domestic only: the country is always Vietnam, whatever an older saved draft says.
  const country = countryByCode(DOMESTIC_COUNTRY_CODE);
  shipping.countryCode = country.code; shipping.country = country.name;
  // A City / Province saved for a different country (or an unknown region) is not restored.
  if (shipping.cityProvinceCountry && shipping.cityProvinceCountry !== shipping.countryCode) Object.assign(shipping, { cityProvince: '', cityProvinceCode: '', cityProvinceCountry: '' });
  if (shipping.cityProvinceCode && !regionByCode(shipping.countryCode, shipping.cityProvinceCode)) shipping.cityProvinceCode = '';
  return {
    customer: cleanFields(saved?.customer, CUSTOMER_FIELDS),
    shipping,
    wantsInvoice: saved?.wantsInvoice === true,
    method: PAYMENT_METHODS.includes(saved?.method) ? saved.method : null,
    shippingService: typeof saved?.shippingService === 'string' ? saved.shippingService.slice(0, 20) : null,
  };
}

export function validateContact(customer, shipping, wantsInvoice = false) {
  const errors = {};
  for (const key of [...CUSTOMER_FIELDS.filter(key => wantsInvoice || !INVOICE_FIELDS.includes(key)), ...SHIPPING_FIELDS.filter(key => !INTERNAL_SHIPPING_FIELDS.includes(key))]) {
    if (!(customer[key] ?? shipping[key] ?? '').trim()) errors[key] = 'Required field';
  }
  if (wantsInvoice) {
    if (customer.company?.trim() && !/[\p{L}\p{N}]/u.test(customer.company)) errors.company = 'Enter a valid value';
    // Vietnamese tax codes (MST) are 10 digits, or 10 + 3 for a branch; other countries vary, so
    // there only something that looks like a registration number (4–20 letters / digits) is required.
    const taxCode = customer.taxCode?.trim() ?? '';
    const valid = shipping.countryCode === 'VN' ? /^\d{10}(-?\d{3})?$/.test(taxCode) : /^[\p{L}\p{N}][\p{L}\p{N} ./-]{3,19}$/u.test(taxCode);
    if (taxCode && !valid) errors.taxCode = shipping.countryCode === 'VN' ? 'Enter a valid tax code (10 or 13 digits)' : 'Enter a valid tax code';
  }
  if (customer.email?.trim() && !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(customer.email.trim())) errors.email = 'Enter a valid email address';
  // Vietnamese numbers: 0xxxxxxxxx (10 digits) or +84 / 84 followed by 9 digits; a few landlines have 11 digits.
  const phone = customer.phone?.trim() ?? '';
  if (phone && (!/^\+?[\d\s().-]+$/.test(phone) || !/^(?:\+?84|0)\d{9,10}$/.test(phone.replace(/[\s().-]/g, '')))) errors.phone = 'Enter a valid international phone number';
  for (const [key, value] of [['fullName', customer.fullName], ['address', shipping.address], ['cityProvince', shipping.cityProvince]]) {
    if (value?.trim() && !/[\p{L}\p{N}]/u.test(value)) errors[key] = 'Enter a valid value';
  }
  // Viettel Post accepts at most 150 bytes (UTF-8) for the full address, i.e. about 100 Vietnamese characters.
  if (shipping.address?.trim() && !errors.address && new TextEncoder().encode(`${shipping.address.trim()}, ${shipping.cityProvince?.trim() ?? ''}`).length > 150) errors.address = 'Address is too long. Please shorten it.';
  if (!countryByCode(shipping.countryCode) || countryByCode(shipping.countryCode)?.name !== shipping.country) errors.country = 'Select a country from the list';
  // Listed countries: City / Province must be one of that country's regions, picked from the list.
  if (shipping.cityProvince?.trim() && hasRegionList(shipping.countryCode) && !regionByCode(shipping.countryCode, shipping.cityProvinceCode)) errors.cityProvince = 'Select a province from the list';
  return errors;
}

// quote: the Viettel Post fee for this cart and address ({ status: 'ready', fee, hours } once known).
// The amount due is goods + shipping; until the fee is known it is the goods alone and the order cannot be paid.
export function buildOrderDraft(items, fields, currency, session = {}, quote = {}) {
  const factor = currency === 'VND' ? 1 : 100;
  const orderItems = items.map(item => ({
    barcode: item.id, displayName: item.display_name,
    size: item.dimensions, edition: item.edition, quantity: item.quantity,
    // A customer-built mixture carries its recipe (gases, values, units, balance gas) for the sales team.
    ...(item.custom_spec ? { customMix: item.custom_spec } : {}),
    unitPrice: item.prices[currency], lineSubtotal: Math.round(item.prices[currency] * factor) * item.quantity / factor,
  }));
  const merchandiseSubtotal = orderItems.reduce((sum, item) => sum + Math.round(item.lineSubtotal * factor), 0) / factor;
  const vatAmount = orderItems.reduce((sum, item) => sum + vatOf(Math.round(item.lineSubtotal * factor)), 0) / factor;
  const quoted = quote?.status === 'ready' && currency === 'VND';
  const shippingFee = quoted ? quote.fee : 0;
  return {
    orderId: session.orderId ?? null, currency, items: orderItems,
    // The tax code is sent only with an invoice request (it stays in the form if the box is unticked).
    customer: { ...cleanFields(fields.customer, CUSTOMER_FIELDS), ...(fields.wantsInvoice ? {} : { taxCode: '' }) },
    shipping: { ...cleanFields(fields.shipping, SHIPPING_FIELDS), carrier: 'viettelpost',
      feeStatus: quoted ? 'quoted' : 'to_be_confirmed', fee: quoted ? shippingFee : null, service: quoted ? quote.service ?? null : null, estimatedHours: quoted ? quote.hours ?? null : null },
    vatInvoice: fields.wantsInvoice === true,
    merchandiseSubtotal, vatAmount,
    payment: {
      amountOption: AMOUNT_OPTION, amountDueNow: merchandiseSubtotal + vatAmount + shippingFee,
      method: fields.method, status: session.status ?? 'idle',
      transactionId: session.transactionId ?? null, amountPaid: session.amountPaid ?? null,
    },
  };
}
