import { createFooter } from './components/footer.js';

const productsURL = './src/data/products.json';
const familiesURL = './src/data/families.json';
const taxonomyURL = './src/data/taxonomy.json';
const configuratorURL = './src/data/configurator.json';
// Prices: list price × PRICE_FACTOR (10% off, template §12.2) — see lib/pricing.js.
import { discounted } from './lib/pricing.js';
import { loadCustomProducts } from './lib/custom-mix.js';
import { productProfile } from './lib/product-profile.js';
import { createMixBuilder } from './components/mix-builder.js';
import { createFinalCta } from './components/final-cta.js';
import { createCatalogue } from './lib/product-catalogue.js';
import { createCartStore } from './cart/cart-store.js';
import { checkoutConfig } from './checkout/config.js';
import { createPaymentService } from './checkout/payment-service.js';
import { createCheckoutStore } from './checkout/checkout-store.js';
import { createHeader } from './components/header.js';
import { createHero } from './components/hero.js';
// Story section (template §1.2) replaces the Feature section ("Built for reliable calibration").
import { createWhyHandyman } from './components/why-handyman.js';
import { language, t } from './lib/locale.js';
import { createOrderSummary } from './components/order-summary.js';
import { element } from './lib/dom.js';















const feedback = document.querySelector('#cart-feedback');
let toastTimer;
function positionToast() {
  if (!feedback.classList.contains('is-visible')) return;
  feedback.classList.remove('toast-announcement-only');
  feedback.style.left = ''; feedback.style.top = ''; feedback.style.bottom = ''; feedback.style.right = '';
  const box = feedback.getBoundingClientRect();
  const obstacles = [...document.querySelectorAll('button,input,a,select,.site-header,.mobile-summary-bar')]
    .map(el => el.getBoundingClientRect()).filter(r => r.width && r.height && r.bottom > 0 && r.top < innerHeight);
  const headerBottom = document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0;
  const candidates = [[box.left, box.top], [16, box.top], [innerWidth - box.width - 16, headerBottom + 8], [16, headerBottom + 8]];
  const safe = candidates.find(([x,y]) => y >= 0 && y + box.height <= innerHeight && !obstacles.some(r => x < r.right && x + box.width > r.left && y < r.bottom && y + box.height > r.top));
  if (safe) { feedback.style.left = `${safe[0]}px`; feedback.style.top = `${safe[1]}px`; feedback.style.bottom = 'auto'; feedback.style.right = 'auto'; }
  else feedback.classList.add('toast-announcement-only'); // Keep the live announcement; the shared summary remains visible feedback.
}
window.addEventListener('scroll', positionToast, { passive: true });
window.addEventListener('resize', positionToast);
function announce(message) {
  clearTimeout(toastTimer);
  feedback.textContent = '';
  requestAnimationFrame(() => {
    feedback.textContent = message;
    feedback.classList.add('is-visible');
    positionToast();
    toastTimer = setTimeout(() => feedback.classList.remove('is-visible'), 2200);
  });
}

async function start() {
  const [listProducts, families, taxonomy, mapping] = await Promise.all([productsURL, familiesURL, taxonomyURL, configuratorURL].map(async url => {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Catalogue request failed.');
    return response.json();
  }));
  // The one place prices enter the app: search, configurator, cart, summary and checkout all read these.
  const products = listProducts.map(product => product.prices ? { ...product, prices: discounted(product.prices) } : product);
  const catalogue = createCatalogue(products);
  let storage;
  try { storage = window.localStorage; } catch { /* Session-only cart remains usable. */ }
  // Custom gas mixtures already in the order are rebuilt first, so the cart can restore them.
  for (const product of loadCustomProducts(storage, productProfile.productImage)) catalogue.register(product);
  const cart = createCartStore(catalogue, storage, language);
  const checkout = createCheckoutStore({ cart, storage, currency: 'VND', language, config: checkoutConfig,
    service: createPaymentService(checkoutConfig),
    onEvent: (type, order) => window.dispatchEvent(new CustomEvent(`hyperion:${type}`, { detail: order })),
  });
  document.querySelector('.skip-link').textContent = t('Skip to order');
  // index.html is in Vietnamese (the default); the English page swaps in its own title and description.
  document.title = t('Calibration Gas for Gas Detectors | Handyman');
  document.querySelector('meta[name="description"]')?.setAttribute('content', t('Certified calibration gas by Handyman: build your own gas mixture in 8 L or 10 L aluminium or 40 L steel cylinders, with ±2% certified accuracy. Order online.'));
  document.querySelector('#site-header').replaceWith(createHeader());
  const workflow = element('div', 'shopping-layout container');
  const shopping = element('div', 'shopping-main');
  shopping.append(createMixBuilder({ catalogue, cart, announce, checkout, storage }));
  const summary = createOrderSummary({ catalogue, cart, announce, checkout });
  workflow.append(shopping, summary.element);
  document.querySelector('#main').replaceChildren(createHero(products), createWhyHandyman(), workflow, createFinalCta());
  document.querySelector('#main').after(createFooter());
  if (location.hash === '#find-your-sign') document.querySelector(location.hash)?.scrollIntoView();
}

start().catch(() => {
  const message = document.createElement('p');
  message.className = 'container startup-message';
  message.textContent = t('The product catalogue could not be loaded. Reload this page to try again.');
  message.setAttribute('role', 'alert');
  document.querySelector('#main').replaceChildren(message);
});
