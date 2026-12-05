import { element } from '../lib/dom.js';
import { t } from '../lib/locale.js';
import { scrollToElement } from '../lib/scroll.js';

// Horizontal five-step wizard (2026-12-04). The bar mirrors the data-state ("current" / "complete" /
// "locked") each step's fieldset already carries, and only ONE step is shown at a time below it.
const LABELS = ['Cylinder size', 'Mixture', 'Review', 'Shipping', 'Payment'];
const SHOW_EVENT = 'purchase:show-step';
// Next-button wording per step (the last step has only Back: it ends with the pay button).
const NEXT_LABELS = ['NEXT', 'REVIEW', 'NEXT', 'CONTINUE TO PAYMENT'];

/** Ask the wizard to open the step that contains `node` (e.g. the cart's "Proceed to checkout"). */
export function showStep(node) {
  document.dispatchEvent(new CustomEvent(SHOW_EVENT, { detail: node }));
}

export function createStepper(section) {
  section.classList.add('is-wizard');
  const nav = element('nav', 'purchase-stepper');
  nav.setAttribute('aria-label', t('Purchase steps'));
  const list = element('ol', 'purchase-stepper-list');
  const items = LABELS.map((label, index) => {
    const item = element('li', 'purchase-stepper-item');
    const button = element('button', 'purchase-stepper-button');
    button.type = 'button';
    const dot = element('span', 'purchase-stepper-dot', String(index + 1));
    dot.setAttribute('aria-hidden', 'true');
    button.append(dot, element('span', 'purchase-stepper-label', t(label)));
    item.append(button);
    list.append(item);
    return { item, button, dot, number: String(index + 1) };
  });
  nav.append(list);

  const fieldsets = () => [...section.querySelectorAll('.configuration-step')];
  let active = null; // index of the step on screen; null = follow the flow
  const firstOpen = steps => {
    const current = steps.findIndex(step => step.dataset.state === 'current');
    if (current >= 0) return current;
    const lastDone = steps.map(step => step.dataset.state).lastIndexOf('complete');
    return Math.max(0, lastDone);
  };

  // Back / Next row at the foot of every step. Next opens once the following step is unlocked.
  const pagers = new Map();
  function pager(step, index) {
    if (pagers.has(step)) return pagers.get(step);
    const row = element('div', 'wizard-pager');
    const back = element('button', 'button wizard-back', `← ${t('BACK')}`);
    back.type = 'button';
    back.hidden = index === 0;
    // Back opens the nearest earlier step that is open. Step 3 (review) locks again when the builder no longer
    // holds a complete mixture (e.g. after Reset or a new visit while the cart keeps its item), so skip past it.
    back.addEventListener('click', () => {
      const steps = fieldsets();
      for (let i = index - 1; i >= 0; i -= 1) if (steps[i].dataset.state !== 'locked') return go(i);
    });
    const next = element('button', 'button button-primary wizard-next', `${t(NEXT_LABELS[index] ?? 'NEXT')} →`);
    next.type = 'button';
    next.hidden = index >= LABELS.length - 1;
    next.addEventListener('click', () => go(index + 1));
    row.append(back, next);
    step.append(row);
    const entry = { back, next };
    pagers.set(step, entry);
    return entry;
  }

  function sync() {
    const steps = fieldsets();
    steps.forEach((step, index) => {
      const { next } = pager(step, index);
      next.disabled = !steps[index + 1] || steps[index + 1].dataset.state === 'locked';
    });
    // A step that became locked (e.g. after Reset) cannot stay on screen.
    if (active === null || steps[active]?.dataset.state === 'locked') active = firstOpen(steps);
    steps.forEach((step, index) => step.classList.toggle('is-active-step', index === active));
    items.forEach((entry, index) => {
      const state = steps[index]?.dataset.state ?? 'locked';
      const shown = index === active ? 'current' : state === 'complete' ? 'complete' : 'pending';
      entry.item.dataset.progress = shown;
      entry.dot.textContent = shown === 'complete' ? '✓' : entry.number;
      entry.button.disabled = state === 'locked';
      if (shown === 'current') entry.button.setAttribute('aria-current', 'step'); else entry.button.removeAttribute('aria-current');
      // Keep the active step visible inside the bar on narrow screens (horizontal only, never the page).
      if (shown === 'current') nav.scrollLeft = Math.max(0, entry.item.offsetLeft - 16);
    });
  }

  function go(index) {
    const steps = fieldsets();
    if (!steps[index] || steps[index].dataset.state === 'locked') return;
    active = index;
    sync();
    // Bring the bar back into view if the page has scrolled past it; then focus the step heading.
    if (nav.getBoundingClientRect().top < 60) scrollToElement(nav);
    steps[index].querySelector('legend')?.focus({ preventScroll: true });
  }

  items.forEach((entry, index) => entry.button.addEventListener('click', () => go(index)));
  document.addEventListener(SHOW_EVENT, event => {
    const index = fieldsets().findIndex(step => step === event.detail || step.contains(event.detail));
    if (index >= 0) go(index);
  });
  // Watches the fieldsets' data-state only; the bar itself writes data-progress / a class, so it cannot retrigger itself.
  new MutationObserver(sync).observe(section, { subtree: true, attributes: true, attributeFilter: ['data-state'] });
  queueMicrotask(sync);
  return nav;
}
