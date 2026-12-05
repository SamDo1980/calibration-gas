import { element } from '../lib/dom.js';
import { t } from '../lib/locale.js';
import { scrollToElement } from '../lib/scroll.js';

// Closing call to action (spec 2026-12-04): ordering stays the primary action; sales is for exceptions.
export function createFinalCta() {
  const section = element('section', 'final-cta');
  section.setAttribute('aria-label', t('Need a special configuration?'));
  const inner = element('div', 'container final-cta-inner');
  const title = element('h2', 'final-cta-title', t('Ready to order?'));
  title.id = 'final-cta-title';
  const text = element('p', 'final-cta-text', t('Review the specifications, add the product to your cart and complete your online payment.'));
  const order = element('a', 'button button-primary final-cta-button', t('ORDER NOW'));
  order.href = '#find-your-sign';
  order.addEventListener('click', event => {
    const target = document.querySelector('#find-your-sign');
    if (!target) return;
    event.preventDefault();
    scrollToElement(target, { focus: true });
  });
  const sales = element('p', 'final-cta-sales');
  const link = element('a', '', t('Contact sales.'));
  link.href = '#contact';
  sales.append(`${t('Need a special configuration?')} `, link);
  // Heading, text and ORDER NOW button removed 2026-12-04 at the business's request; only the sales line stays.
  inner.append(sales);
  section.append(inner);
  return section;
}
