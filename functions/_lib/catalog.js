// Prices are recomputed on the server from the storefront's own modules, so the amount charged can
// never be set by the browser. The browser sends only: a catalogue SKU + quantity, or a custom
// mixture recipe (gases, balance gas, cylinder size) + quantity.
import catalogue from "../../src/data/products.json";
import { discounted } from "../../src/lib/pricing.js";
import {
  buildCustomProduct, checkMixture, componentError, balanceError, isBalanceId, cylinderBySize, gasById, UNITS
} from "../../src/lib/custom-mix.js";

const bySku = new Map(catalogue.map((product) => [product.id, product]));
const MAX_QUANTITY = 1000;

// Same checks the browser applies when it restores a saved mixture (lib/custom-mix.js loadCustomProducts).
function validMix(spec) {
  return Boolean(
    spec && cylinderBySize(spec.size) && Array.isArray(spec.components) &&
    spec.components.every((c) => gasById(c?.gas) && UNITS.includes(c.unit) && !componentError(c)) &&
    checkMixture(spec.components).valid &&
    isBalanceId(spec.balance) && !balanceError(spec.balance, spec.balanceText, spec.components)
  );
}

function resolveProduct(raw) {
  if (raw?.customMix) return validMix(raw.customMix) ? buildCustomProduct(raw.customMix, "") : null;
  const product = bySku.get(String(raw?.sku || ""));
  return product ? { ...product, prices: discounted(product.prices) } : null;
}

// rawItems: [{ sku, quantity, customMix? }, ...] -> { items, subtotal (VND), subtotalUsd }
export function resolveOrderItems(rawItems) {
  if (!Array.isArray(rawItems)) return { items: [], subtotal: 0, subtotalUsd: 0 };

  let subtotal = 0;
  let subtotalUsdCents = 0;
  const items = rawItems
    .map((raw) => {
      const product = resolveProduct(raw);
      if (!product) return null;

      const quantity = Math.min(MAX_QUANTITY, Math.max(1, Math.round(Number(raw.quantity) || 1)));
      const unitPrice = product.prices.VND;
      const unitUsdCents = Math.round(product.prices.USD * 100);
      subtotal += unitPrice * quantity;
      subtotalUsdCents += unitUsdCents * quantity;

      return {
        sku: product.id,
        name: product.display_name_vi,
        variant: [product.cylinder_vi, product.edition].filter(Boolean).join(" · "),
        quantity,
        unitPrice,
        lineTotal: unitPrice * quantity,
        unitPriceUsd: unitUsdCents / 100,
        ...(product.custom_spec ? { customMix: product.custom_spec } : {})
      };
    })
    .filter(Boolean);

  return { items, subtotal, subtotalUsd: subtotalUsdCents / 100 };
}
