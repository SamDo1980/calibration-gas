import { element, icon, productImage } from '../lib/dom.js';
import { language, t } from '../lib/locale.js';
import { formatPrice, getProductName, getProductPrice } from '../lib/storefront.js';
import { productCode, productCylinder, productProfile } from '../lib/product-profile.js';
import { markNextLockedStep } from '../lib/locked-steps.js';
import { scrollToElement } from '../lib/scroll.js';
import { GASES, GAS_GROUPS, BALANCE_GASES, BALANCE_OTHER, BALANCE_TEXT_MAX, CYLINDERS, PRESETS, STARTERS, MAX_GASES } from '../data/custom-mix.js';
import {
  gasById, isBalanceId, balanceLabel as balanceShort, balanceError, unitsFor, unitLabel, toVolPercent, componentError, checkMixture,
  formatComposition, formatVol, resolveMixProduct, saveCustomProducts,
} from '../lib/custom-mix.js';
import { createQuantityStepper } from './quantity-stepper.js';
import { createStepper } from './purchase-stepper.js';
import { createOrderCompletion } from './order-completion.js';

const STATE_KEY = 'calibration-gas.mix-builder.v1';
const nameOf = item => item[`name_${language}`] ?? item.name_en;

// The ORDER section for calibration gas: 1 build the mixture · 2 cylinder size · 3 review and add,
// then the shared Contact & Shipping and Payment steps. Every cylinder is refillable (no basis step).
export function createMixBuilder({ catalogue, cart, announce, checkout, storage }) {
  let session;
  try { session = window.sessionStorage; } catch { /* Builder works without storage. */ }
  const state = restore();
  let mixProduct = null;

  const section = element('section', 'configurator mix-builder');
  section.id = 'find-your-sign';
  section.setAttribute('aria-labelledby', 'configurator-title');
  const heading = element('div', 'configurator-heading');
  const title = element('h2', '', t('ORDER'));
  title.id = 'configurator-title';
  const reset = element('button', 'configurator-reset', t('Reset selection'));
  reset.type = 'button';
  heading.append(title, reset);

  const main = element('div', 'configurator-main');
  const steps = element('div', 'configuration-steps');
  const completion = createOrderCompletion(checkout);
  completion.setStartNumber(4);
  main.append(steps, completion.element);
  section.append(heading, main);

  // ---- Step 1: build the mixture ----------------------------------------------------------
  // Order since 2026-12-03: 1 cylinder size → 2 mixture → 3 review (the price depends on the cylinder only).
  const mixStep = step(2, t('Build your mixture'), 'mixture', 'Select gas types, concentrations and balance gas yourself.');
  const presetLabel = element('p', 'mix-label', t('Start from a suggested mixture or build your own'));
  const presets = element('div', 'mix-presets');
  const presetButtons = new Map();
  for (const [familyId, components] of Object.entries(PRESETS)) {
    const sizes = catalogue.products.filter(p => p.product_family_id === familyId).map(p => p.dimensions_display);
    const button = element('button', 'mix-preset');
    button.type = 'button';
    button.append(element('span', 'mix-preset-name', formatComposition(components, language)),
      element('span', 'mix-preset-detail', `${t('Balance')} N₂ · ${sizes.join(' / ')}`));
    button.addEventListener('click', () => {
      state.components = components.map(c => ({ ...c, value: String(c.value) }));
      state.balance = 'n2';
      state.custom = false;
      if (!sizes.includes(state.size)) state.size = sizes[0];
      renderRows(); update();
      announce(t('Suggested mixture loaded. You can change it.'));
    });
    presetButtons.set(familyId, button);
    presets.append(button);
  }
  // Starter tiles for common detectors (custom mixtures, any size).
  const starterButtons = new Map();
  for (const starter of STARTERS) {
    const button = element('button', 'mix-preset mix-preset-starter');
    button.type = 'button';
    button.append(element('span', 'mix-preset-name', `${starter[`name_${language}`]}: ${formatComposition(starter.components, language)}`),
      element('span', 'mix-preset-detail', `${t('Balance')} ${balanceShort(starter.balance, '', language)} · ${CYLINDERS.map(c => c.size).join(' / ')}`));
    button.addEventListener('click', () => {
      state.components = starter.components.map(c => ({ ...c, value: String(c.value) }));
      state.balance = starter.balance;
      state.custom = true;
      renderRows(); update();
      announce(t('Suggested mixture loaded. You can change it.'));
    });
    starterButtons.set(starter.id, button);
    presets.append(button);
  }
  // Last tile: start an empty mixture and pick every gas yourself.
  const customTile = element('button', 'mix-preset mix-preset-custom');
  customTile.type = 'button';
  customTile.append(element('span', 'mix-preset-name', `+ ${t('Custom mixture')}`),
    element('span', 'mix-preset-detail', t('Choose your own gases and concentrations')));
  customTile.addEventListener('click', () => {
    state.components = [];
    state.custom = true;
    renderRows(); update();
    add.focus();
  });
  presets.append(customTile);
  // No standard or suggested mixtures (2026-12-03): hide the tile row; customers start straight from "Add a gas".
  presetLabel.hidden = presets.hidden = !Object.keys(PRESETS).length && !STARTERS.length;

  const gasesLabel = element('p', 'mix-label', t('Gases in your mixture'));
  // The two limits, always visible (2026-12-03): up to MAX_GASES gases, total up to 100% per cylinder.
  const limitHint = element('span', 'mix-limit');
  gasesLabel.append(' ', limitHint);
  const rows = element('div', 'mix-rows');
  const addWrap = element('div', 'mix-add');
  const addLabel = element('label', 'mix-add-label', t('Add a gas'));
  const add = element('select', 'mix-add-select');
  add.id = 'mix-add-gas';
  addLabel.htmlFor = add.id;
  add.addEventListener('change', () => {
    if (!add.value || state.components.length >= MAX_GASES) { add.value = ''; return; } // hard cap: 10 gases per cylinder
    const gas = gasById(add.value);
    state.components.push({ gas: gas.id, value: '', unit: gas.unit });
    renderRows(); update();
    rows.querySelector(`[data-gas="${gas.id}"] input`)?.focus();
  });
  addWrap.append(addLabel, add);

  const balanceLabel = element('p', 'mix-label', t('Balance gas'));
  const balanceOptions = element('div', 'attribute-options mix-balance');
  // The "Other (write your own)" balance option was removed 2026-12-02: custom balance gases are ordered via Contact Sales.
  const balanceButtons = BALANCE_GASES.map(gas => {
    const button = element('button', 'attribute-option');
    button.type = 'button';
    button.dataset.value = gas.id;
    button.append(element('span', 'option-label', gas.id === BALANCE_OTHER ? t(gas.name_en) : nameOf(gas)));
    button.addEventListener('click', () => {
      state.balance = gas.id; update();
      if (gas.id === BALANCE_OTHER) otherInput.focus();
    });
    balanceOptions.append(button);
    return button;
  });
  // "Other": the customer types the balance gas they need (e.g. "Methane", "CO₂").
  const otherWrap = element('div', 'mix-balance-other');
  const otherLabel = element('label', 'mix-add-label', t('Your balance gas'));
  const otherInput = element('input', 'mix-value mix-balance-input');
  otherInput.type = 'text';
  otherInput.id = 'mix-balance-other';
  otherInput.maxLength = BALANCE_TEXT_MAX;
  otherInput.placeholder = t('e.g. Methane');
  otherInput.autocomplete = 'off';
  otherLabel.htmlFor = otherInput.id;
  const otherError = element('p', 'mix-row-error');
  otherError.id = 'mix-balance-error';
  otherInput.setAttribute('aria-describedby', otherError.id);
  let otherTouched = false;
  otherInput.addEventListener('input', () => { state.balanceText = otherInput.value; update(); });
  otherInput.addEventListener('blur', () => { otherTouched = true; update(); });
  otherWrap.append(otherLabel, otherInput, otherError);
  const balanceConflict = element('p', 'mix-row-error mix-balance-conflict');
  // Guidance (2026-12-02 gas advice): concentrations follow the detector; special gases and options go via sales.
  // One compact advisory block (spec 2026-12-04).
  const guidanceBox = element('div', 'mix-guidance-box');
  const guidance = element('ul', 'mix-guidance');
  for (const text of [
    t('Select the concentration according to the instrument model, measuring range and sensor type.'),
    t('Multiple gases can be combined in the same mixture.'),
    t('Some gases, cylinder sizes, valves or certifications may require separate availability checks.'),
  ]) guidance.append(element('li', '', text));
  guidanceBox.append(element('p', 'mix-guidance-title', t('Before choosing a configuration')), guidance);

  const total = element('div', 'mix-total');
  total.setAttribute('aria-live', 'polite');
  const bar = element('div', 'mix-total-bar');
  const barFill = element('span', 'mix-total-fill');
  // Two segments (2026-12-04): gases (navy, never thinner than a visible sliver) + balance gas (light blue).
  const barBalance = element('span', 'mix-total-balance');
  bar.append(barFill, barBalance);
  const totalText = element('p', 'mix-total-text');
  const totalError = element('p', 'mix-total-error');
  total.append(bar, totalText, totalError);
  mixStep.content.append(presetLabel, presets, gasesLabel, rows, addWrap, balanceLabel, balanceOptions, otherWrap, balanceConflict, total, guidanceBox);

  // ---- Step 2: cylinder size --------------------------------------------------------------
  const sizeStep = step(1, t('Choose cylinder size'), 'size', 'Choose a cylinder size based on the selected configuration, expected usage and required quantity.');
  const sizeOptions = element('div', 'mix-sizes');
  const sizeButtons = CYLINDERS.map(cylinder => {
    const button = element('button', 'attribute-option mix-size');
    button.type = 'button';
    button.dataset.value = cylinder.size;
    const check = element('span', 'option-check', '✓');
    check.setAttribute('aria-hidden', 'true');
    const price = element('span', 'mix-size-price');
    button.append(element('span', 'option-label', cylinder.size),
      element('span', 'option-detail', `${cylinder[`material_${language}`]} · ${t('refillable')}`), price, check);
    button.addEventListener('click', () => {
      state.size = cylinder.size; update(); // stays on step 1; the customer moves on with TIẾP TỤC
    });
    sizeOptions.append(button);
    return { button, price, size: cylinder.size };
  });
  sizeStep.content.append(sizeOptions);

  // ---- Step 3: review and add ---------------------------------------------------------------
  const reviewStep = step(3, t('Review and add'), 'review', 'Review the gas components, concentrations, balance gas, cylinder size and quantity before adding the product to your cart.');
  reviewStep.root.classList.add('edition-purchase'); // same image + details layout as the catalogue purchase card
  const identity = element('div', 'edition-identity');
  const imageSlot = element('div', 'edition-preview');
  const details = element('div', 'edition-details');
  const copy = element('div', 'result-copy');
  const productTitle = element('h3', 'result-title');
  const cylinderLine = element('p', 'result-impa');
  const kindLine = element('p', 'result-reference');
  copy.append(productTitle, cylinderLine); // kind line ("Custom mixture") and feasibility note removed 2026-12-03
  const form = element('form', 'edition-controls');
  const price = element('div', 'result-price');
  const priceValue = element('strong');
  price.append(element('span', 'price-label', t('Unit price')), priceValue);
  const quantity = createQuantityStepper('', { onChange() { updateAddButton(); } });
  const quantityGroup = element('div', 'edition-quantity');
  quantityGroup.append(element('span', 'price-label', t('Quantity')), quantity.element);
  const addButton = element('button', 'button button-primary add-to-cart', t('Add to order'));
  addButton.type = 'submit';
  const feedback = element('p', 'edition-feedback');
  feedback.setAttribute('role', 'status');
  form.append(price, quantityGroup, addButton, feedback);
  details.append(copy, form);
  identity.append(imageSlot, details);
  reviewStep.content.append(identity);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!mixProduct) return;
    try {
      const product = catalogue.register(mixProduct);
      if (product.custom_spec) {
        const inOrder = new Set(cart.getItems().map(item => item.id));
        saveCustomProducts(storage, [...catalogue.products.filter(p => p.custom_spec && inOrder.has(p.id)), product]
          .filter((p, i, all) => all.findIndex(other => other.id === p.id) === i));
      }
      cart.add(product.id, quantity.getValue());
      quantity.setValue(1);
      feedback.replaceChildren(icon('check'), element('span', '', t('Added to order')));
      setTimeout(() => feedback.replaceChildren(), 1200);
    } catch (error) { announce(error.message); }
  });

  steps.append(sizeStep.root, mixStep.root, reviewStep.root);
  section.insertBefore(createStepper(section), main);

  function step(number, label, field, description) {
    const root = element('fieldset', 'configuration-step');
    root.dataset.field = field;
    const legend = element('legend');
    legend.tabIndex = -1;
    legend.append(element('span', 'step-number', String(number)), element('span', '', label));
    const message = element('p', 'locked-message');
    message.id = `locked-${field}`;
    const content = element('div', 'step-choices');
    root.append(legend);
    if (description) root.append(element('p', 'step-description', t(description)));
    root.append(content, message);
    return { root, legend, content, message };
  }

  function setStepState(item, stateName, lockedText) {
    item.root.dataset.state = stateName;
    const locked = stateName === 'locked';
    item.root.disabled = locked;
    item.root.setAttribute('aria-disabled', String(locked));
    item.message.textContent = locked ? t(lockedText) : '';
    item.message.hidden = !locked;
    if (locked) item.root.setAttribute('aria-describedby', item.message.id); else item.root.removeAttribute('aria-describedby');
    if (stateName === 'current') item.legend.setAttribute('aria-current', 'step'); else item.legend.removeAttribute('aria-current');
  }

  function renderRows() {
    rows.replaceChildren(...state.components.map((component, index) => {
      const gas = gasById(component.gas);
      const row = element('div', 'mix-row');
      row.dataset.gas = gas.id;
      const name = element('div', 'mix-gas');
      name.append(element('strong', 'mix-gas-formula', gas.formula), element('span', 'mix-gas-name', nameOf(gas)));
      const input = element('input', 'mix-value');
      input.type = 'number';
      input.inputMode = 'decimal';
      input.min = '0';
      input.step = 'any';
      input.value = component.value;
      input.id = `mix-value-${gas.id}`;
      input.setAttribute('aria-label', `${t('Concentration')} ${gas.formula}`);
      input.addEventListener('input', () => { component.value = input.value; update(); });
      const unit = element('select', 'mix-unit');
      unit.setAttribute('aria-label', `${t('Unit')} ${gas.formula}`);
      for (const value of unitsFor(gas)) {
        const option = element('option', '', unitLabel(value));
        option.value = value;
        unit.append(option);
      }
      unit.value = component.unit;
      unit.addEventListener('change', () => { component.unit = unit.value; update(); });
      const remove = element('button', 'mix-remove', '×');
      remove.type = 'button';
      remove.setAttribute('aria-label', `${t('Remove')} ${gas.formula}`);
      remove.addEventListener('click', () => {
        state.components.splice(index, 1);
        renderRows(); update();
        (rows.querySelector('input') ?? add).focus();
      });
      const vol = element('p', 'mix-row-vol');
      const error = element('p', 'mix-row-error');
      error.id = `mix-error-${gas.id}`;
      input.setAttribute('aria-describedby', error.id);
      row.append(name, input, unit, remove, vol, error);
      return row;
    }));
    // Gases already in the mixture are left out of the "Add a gas" list.
    const used = new Set(state.components.map(c => c.gas));
    const placeholder = element('option', '', t('Choose a gas…'));
    placeholder.value = '';
    add.replaceChildren(placeholder, ...GAS_GROUPS.map(group => {
      const optgroup = element('optgroup');
      optgroup.label = group[`name_${language}`];
      optgroup.append(...GASES.filter(gas => gas.group === group.id && !used.has(gas.id)).map(gas => {
        const option = element('option', '', `${gas.formula} — ${nameOf(gas)}`);
        option.value = gas.id;
        return option;
      }));
      return optgroup;
    }).filter(optgroup => optgroup.children.length));
    add.value = '';
    add.disabled = state.components.length >= MAX_GASES;
  }

  function update() {
    const mixCheck = checkMixture(state.components);
    const balanceProblem = balanceError(state.balance, state.balanceText, state.components);
    const check = { ...mixCheck, valid: mixCheck.valid && !balanceProblem };
    // Per-row: error text and the % vol equivalent for ppm entries.
    for (const row of rows.children) {
      const component = state.components.find(c => c.gas === row.dataset.gas);
      const error = componentError(component);
      const touched = component.value !== '';
      row.querySelector('.mix-row-error').textContent = touched && error ? t(error) : '';
      row.querySelector('input').setAttribute('aria-invalid', String(Boolean(touched && error)));
      const vol = toVolPercent(component);
      row.querySelector('.mix-row-vol').textContent = !error && component.unit !== '%' ? `= ${formatVol(vol, language)}${t('% vol')}` : '';
    }
    limitHint.textContent = `${state.components.length}/${MAX_GASES} ${t('gases')} · ${t('total max 100% per cylinder')}`;
    limitHint.classList.toggle('is-full', state.components.length >= MAX_GASES);
    const isOther = state.balance === BALANCE_OTHER;
    balanceButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.value === state.balance)));
    otherWrap.hidden = !isOther;
    if (isOther && otherInput.value !== (state.balanceText ?? '')) otherInput.value = state.balanceText ?? '';
    const showOtherError = isOther && otherTouched && Boolean(balanceProblem);
    otherError.textContent = showOtherError ? t(balanceProblem) : '';
    otherInput.setAttribute('aria-invalid', String(showOtherError));
    balanceConflict.textContent = !isOther && balanceProblem ? t(balanceProblem) : '';
    const shortName = balanceShort(state.balance, state.balanceText, language) || '…';
    barFill.style.width = `${Math.min(100, check.total)}%`;
    barFill.classList.toggle('has-gas', check.total > 0);
    total.classList.toggle('is-over', check.total > 100);
    // Legend with colour keys matching the two bar segments.
    const legendItem = (kind, label, value) => {
      const item = element('span', `mix-legend mix-legend-${kind}`);
      item.append(element('span', 'mix-legend-key'), element('span', 'mix-legend-label', label), element('strong', '', `${value}%`));
      return item;
    };
    totalText.replaceChildren(...(state.components.length ? [
      legendItem('gas', t('Gases'), formatVol(check.total, language)),
      legendItem('balance', `${t('Balance')} ${shortName}`, formatVol(Math.max(0, check.balance), language)),
    ] : []));
    totalError.textContent = check.error && (check.total > 100 || !state.components.length || check.error.startsWith('Max')) ? t(check.error) : '';
    // An empty mixture is a starting point, not a mistake: show the message as a grey hint.
    totalError.classList.toggle('is-hint', !state.components.length);
    for (const [familyId, button] of presetButtons) {
      const sameAsPreset = state.balance === 'n2' && JSON.stringify(PRESETS[familyId].map(c => [c.gas, toVolPercent(c)]).sort())
        === JSON.stringify(state.components.map(c => [c.gas, toVolPercent(c)]).sort());
      button.setAttribute('aria-pressed', String(sameAsPreset));
    }
    // The custom tile is lit once chosen, or whenever the gases match no standard mixture.
    const sameMix = components => JSON.stringify(components.map(c => [c.gas, toVolPercent(c)]).sort())
      === JSON.stringify(state.components.map(c => [c.gas, toVolPercent(c)]).sort());
    for (const starter of STARTERS) starterButtons.get(starter.id).setAttribute('aria-pressed', String(state.balance === starter.balance && sameMix(starter.components)));
    const anyPreset = [...presetButtons.values(), ...starterButtons.values()].some(button => button.getAttribute('aria-pressed') === 'true');
    customTile.setAttribute('aria-pressed', String(!anyPreset && (state.custom || state.components.length > 0)));

    const spec = { components: state.components, balance: state.balance, balanceText: state.balanceText, size: state.size };
    for (const option of sizeButtons) {
      option.button.setAttribute('aria-pressed', String(option.size === state.size));
      option.button.querySelector('.option-check').hidden = option.size !== state.size;
      // Price not shown on the size cards (2026-12-03); it appears in step 3 and the order summary.
      option.price.textContent = '';
      option.price.hidden = true;
    }

    mixProduct = check.valid && state.size ? resolveMixProduct(spec, catalogue, productProfile.productImage) : null;
    setStepState(sizeStep, state.size ? 'complete' : 'current');
    setStepState(mixStep, !state.size ? 'locked' : check.valid ? 'complete' : 'current', 'Select a cylinder size first');
    // Step 3 is done once the cart holds something (it was always 'current' before, so it never got a ✓).
    setStepState(reviewStep, !mixProduct ? 'locked' : cart.getItems().length ? 'complete' : 'current', state.size ? 'Complete your mixture first' : 'Select a cylinder size first');
    if (mixProduct) {
      productTitle.textContent = getProductName(mixProduct, language);
      cylinderLine.textContent = `${productCylinder(mixProduct)} · ${t('refillable')}`;
      // No product code shown for now (2026-12-03).
      kindLine.textContent = mixProduct.custom_spec ? t('Custom mixture') : `${t('Standard mixture')} · ${productCode(mixProduct)}`;
      const p = getProductPrice(mixProduct, language);
      priceValue.textContent = formatPrice(p.amount, p.currency);
      if (!imageSlot.firstChild) imageSlot.append(productImage(mixProduct, { eager: true }));
    }
    updateAddButton();
    reset.disabled = !state.components.length && !state.size && !state.custom;
    save();
    markNextLockedStep(section);
  }

  function updateAddButton() {
    addButton.disabled = !mixProduct || !quantity.element.querySelector('input').validity.valid;
  }

  function restore() {
    try {
      const saved = JSON.parse(session?.getItem(STATE_KEY) ?? 'null');
      if (saved && Array.isArray(saved.components)) {
        return {
          components: saved.components.filter(c => gasById(c.gas) && unitsFor(gasById(c.gas)).includes(c.unit))
            .map(c => ({ gas: c.gas, value: String(c.value ?? ''), unit: c.unit })).slice(0, MAX_GASES),
          balance: isBalanceId(saved.balance) && saved.balance !== BALANCE_OTHER ? saved.balance : 'n2',
          balanceText: typeof saved.balanceText === 'string' ? saved.balanceText.slice(0, BALANCE_TEXT_MAX) : '',
          size: CYLINDERS.some(c => c.size === saved.size) ? saved.size : null,
          custom: saved.custom === true,
        };
      }
    } catch { /* Start fresh. */ }
    return { components: [], balance: 'n2', balanceText: '', size: null, custom: false };
  }
  function save() { try { session?.setItem(STATE_KEY, JSON.stringify(state)); } catch { /* Ignore. */ } }

  reset.addEventListener('click', () => {
    Object.assign(state, { components: [], balance: 'n2', balanceText: '', size: null, custom: false });
    otherTouched = false;
    renderRows(); update();
    presetButtons.values().next().value?.focus();
  });

  renderRows();
  update();
  cart.subscribe(() => update()); // re-check step 3 when items are added or removed
  return section;
}
