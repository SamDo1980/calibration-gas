import { element, icon } from '../lib/dom.js';
import { GASES, CYLINDERS } from '../data/custom-mix.js';
import { language, t } from '../lib/locale.js';
import { scrollToElement } from '../lib/scroll.js';
import { productProfile } from '../lib/product-profile.js';

// Hero background photo (offshore scene with the cylinders). Until the file exists the hero keeps the
// designed navy backdrop and shows the cylinder photo on a light panel instead.
const HERO_PHOTO = './src/assets/products/calibration-gas/hero.webp';
// The gas card shows a real mixture from the catalogue, read from the product data.
// Example mixture for the hero card (decorative; there are no standard SKUs since 2026-12-03).
const SAMPLE_MIX = { en: 'O₂ 20.9% · CO 500 ppm · H₂S 50 ppm · CH₄ 3% · CO₂ 2.5%', vi: 'O₂ 20,9% · CO 500 ppm · H₂S 50 ppm · CH₄ 3% · CO₂ 2,5%' };

const FACT_ICONS = {
  flask: '<path d="M9.5 3h5M10.5 3v6L5 19a1.5 1.5 0 0 0 1.3 2h11.4a1.5 1.5 0 0 0 1.3-2L13.5 9V3"/><path d="M7.5 15h9"/>',
  cylinder: '<path d="M10 2.8h4M12 2.8v2.4"/><path d="M8 9a4 3.5 0 0 1 8 0v11a1.2 1.2 0 0 1-1.2 1.2H9.2A1.2 1.2 0 0 1 8 20z"/><path d="M10.5 13.5h3v3h-3z"/>',
  valve: '<path d="M9 4h6M12 4v4"/><rect x="8.5" y="8" width="7" height="5" rx="1"/><path d="M3 11.5h5.5M15.5 11.5H21M3 9v5M21 9v5M12 13v3"/><circle cx="12" cy="18" r="2"/>',
  shield: '<path d="M12 2.8 5.4 5.3v5.1c0 4.6 2.8 8.6 6.6 10.8 3.8-2.2 6.6-6.2 6.6-10.8V5.3L12 2.8Z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
};

function factIcon(name) {
  const box = element('span', 'hero-fact-icon');
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${FACT_ICONS[name]}</svg>`;
  return box;
}

// Counts come from the configurator data (spec 2026-12-04): gas count rounded down to tens, e.g. 33 → "30+".
export const gasCountLabel = () => `${Math.floor(GASES.length / 10) * 10}+`;

function createFacts(products) {
  const facts = [
    ['flask', `${gasCountLabel()} ${t('gas types')}`, ''],
    ['shield', t('Custom mixtures'), ''],
  ];
  const list = element('ul', 'hero-facts');
  for (const [name, value, label, spoken = `${value} ${label}`] of facts) {
    const item = element('li', 'hero-fact');
    const text = element('span', 'hero-fact-text');
    // Value only on screen (grey labels removed 2026-12-02); the label stays for screen readers.
    item.setAttribute('aria-label', spoken);
    text.append(element('strong', 'hero-fact-value', value));
    item.append(factIcon(name), text);
    list.append(item);
  }
  return list;
}

function createGasCard(products) {
  const composition = SAMPLE_MIX[language] ?? SAMPLE_MIX.en;
  const card = element('dl', 'hero-gas-card');
  card.setAttribute('aria-label', composition);
  // "O₂ 20.9% · CO 500 ppm · …" → one row per gas: name, then concentration.
  for (const part of composition.split(' · ')) {
    const [gas, ...value] = part.split(' ');
    const row = element('div', 'hero-gas-row');
    row.append(element('dt', '', gas), element('dd', '', value.join(' ')));
    card.append(row);
  }
  return card;
}

function createStage() {
  const stage = element('figure', 'hero-stage');
  const image = element('img', 'hero-stage-image');
  image.src = productProfile.productImage;
  image.alt = t('Handyman calibration gas cylinders');
  image.width = 1920;
  image.height = 1920;
  image.loading = 'eager';
  image.decoding = 'async';
  stage.append(image);
  return stage;
}

export function createHero(products = []) {
  const hero = element('section', 'hero');
  hero.setAttribute('aria-labelledby', 'hero-title');
  const probe = new Image();
  probe.addEventListener('load', () => {
    // Absolute URL: a relative url() inside a custom property resolves against the stylesheet, not the page.
    hero.style.setProperty('--hero-photo', `url('${new URL(HERO_PHOTO, document.baseURI).href}')`);
    hero.classList.add('hero-has-photo');
  });
  probe.src = HERO_PHOTO;

  // Photo layer (shown once the photo loads) under the navy overlay.
  const backdrop = element('div', 'hero-backdrop');
  backdrop.setAttribute('aria-hidden', 'true');
  backdrop.append(element('div', 'hero-backdrop-photo'));
  hero.append(backdrop);

  const inner = element('div', 'container hero-inner');
  const copy = element('div', 'hero-copy');
  const eyebrow = element('p', 'eyebrow');
  eyebrow.append(`${productProfile.brand} `, element('span', 'eyebrow-accent', 'BY HANDYMAN'));
  const title = element('h1', '', t('CALIBRATION GAS CYLINDERS'));
  title.id = 'hero-title';
  const intro = element('p', 'hero-intro', t('Choose from {g} gas types, multiple concentrations and {s} cylinder sizes. Build a custom mixture for 4-gas detectors, LEL, PID and specialised calibration needs.')
    .replace('{g}', gasCountLabel()).replace('{s}', CYLINDERS.length));

  const actions = element('div', 'hero-actions');
  const order = element('a', 'button button-primary hero-action');
  order.append(element('span', '', t('Order')), icon('arrow'));
  order.href = '#find-your-sign';
  order.addEventListener('click', event => {
    const target = document.querySelector('#find-your-sign');
    if (!target) return;
    event.preventDefault();
    scrollToElement(target, { focus: true });
    history.replaceState(null, '', '#find-your-sign');
  });
  const catalogue = element('a', 'button hero-action hero-action-secondary');
  catalogue.append(element('span', '', t('View catalogue')), icon('arrow'));
  catalogue.href = `./${productProfile.catalogueURL}`;
  catalogue.target = '_blank';
  catalogue.rel = 'noopener';
  actions.append(order, catalogue);
  copy.append(eyebrow, title, intro, actions, createFacts(products));

  const card = createGasCard(products);
  inner.append(copy, createStage());
  // The card sits in the content column, so its right edge lines up with the header (CONTACT SALES).
  if (card) inner.append(card);
  hero.append(inner);
  return hero;
}
