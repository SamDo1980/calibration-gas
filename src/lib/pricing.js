// Every price shown is the list price × PRICE_FACTOR (template §12.2: 10% off from 2026-10-03).
// The data keeps the list prices; ending or changing the discount = changing this one number.
// Used for the catalogue SKUs (main.js) and for custom gas mixtures (lib/custom-mix.js).
export const PRICE_FACTOR = 0.9;
const pricePercent = Math.round(PRICE_FACTOR * 100);

// VND to the whole đồng, USD to the cent. Integer maths so a half rounds up reliably (2.85 → 256.5¢ → 2.57).
export const discounted = ({ VND, USD }) => ({
  VND: Math.round(VND * pricePercent / 100),
  USD: Math.round(Math.round(USD * 100) * pricePercent / 100) / 100,
});

// Prices exclude VAT; 10% is added at checkout (on the goods; the Viettel Post fee already includes its own VAT).
// VAT is rounded per order line, the same way the Odoo invoice computes it.
export const VAT_PERCENT = 10;
export const vatOf = amount => Math.round(amount * VAT_PERCENT / 100);
