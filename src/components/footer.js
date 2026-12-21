import { element } from '../lib/dom.js';
import { t } from '../lib/locale.js';
import { corporate } from '../data/corporate.js';
import { POLICIES, policyHref } from '../data/policies.js';

// One navy ocean band (also used by the catalogue). The filled icons are the
// catalogue's own; Zalo uses its app icon.
const ICONS = {
  mail: '<path fill="currentColor" d="M3.5 4.5h17A1.5 1.5 0 0 1 22 6v12a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 18V6a1.5 1.5 0 0 1 1.5-1.5zm.8 2.2v.4l7.7 5.4 7.7-5.4v-.4zm15.4 2.8-7.1 5a1 1 0 0 1-1.2 0l-7.1-5v7.8h15.4z"/>',
  globe: '<g fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9.2"/><ellipse cx="12" cy="12" rx="4" ry="9.2"/><path d="M2.8 12h18.4M4.5 7h15M4.5 17h15"/></g>',
  facebook: '<path fill="currentColor" d="M12 2a10 10 0 0 0-1.6 19.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.5h-1.2c-1.2 0-1.6.8-1.6 1.6V12h2.8l-.4 2.9h-2.4v7A10 10 0 0 0 12 2z"/>',
  whatsapp: '<path fill="currentColor" d="M12 2a9.9 9.9 0 0 0-8.5 15l-1.4 5 5.2-1.4A9.9 9.9 0 1 0 12 2zm0 18.1a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3.1.8.8-3-.2-.3A8.2 8.2 0 1 1 12 20.1zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.6.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2s.2-1.1.1-1.2l-.4-.3z"/>',
};

function contactLink(label, href, iconName) {
  const link = element('a', 'footer-link');
  link.href = href;
  if (href.startsWith('https:')) { link.target = '_blank'; link.rel = 'noopener'; }
  if (iconName === 'zalo') {
    const image = element('img', 'footer-link-icon');
    image.src = './assets/icons/zalo.png';
    image.alt = '';
    image.width = 24;
    image.height = 24;
    link.append(image);
  } else {
    const holder = element('span', 'footer-link-icon');
    // Only the static paths above are used.
    holder.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[iconName]}</svg>`;
    link.append(holder);
  }
  link.append(element('span', '', label));
  return link;
}

// Two columns (2026-12-02 redesign): the company block (legal name, tax code, Bộ Công Thương badge — required
// for payment-provider checks, template §10) on the left; "Contact" and the five links in a 2-column grid on the right.
export function createFooter() {
  const footer = element('footer', 'site-footer');
  const band = element('div', 'footer-band');
  const grid = element('div', 'container footer-grid');

  // Company block. The legal name stays Vietnamese on both pages; only "Tax code" is translated.
  const legal = element('div', 'footer-legal');
  const company = element('p', 'footer-company');
  company.append(element('span', 'footer-company-name', corporate.legal_name), element('span', 'footer-tax', `${t('Tax code')}: ${corporate.tax_code}`));
  const badge = element('a', 'footer-badge');
  badge.href = corporate.moit_href;
  badge.target = '_blank';
  badge.rel = 'noopener';
  const badgeImage = element('img');
  badgeImage.src = './assets/badges/bo-cong-thuong-da-thong-bao.png';
  badgeImage.alt = 'Đã thông báo Bộ Công Thương';
  badgeImage.width = 690;
  badgeImage.height = 261;
  badgeImage.loading = 'lazy';
  badge.append(badgeImage);
  legal.append(company, badge);

  // Contacts: heading + the five links (same targets as the header's CONTACT SALES menu).
  const contact = element('nav', 'footer-contact');
  contact.id = 'contact';
  contact.setAttribute('aria-labelledby', 'footer-contact-title');
  const heading = element('h2', 'footer-title', t('Contact'));
  heading.id = 'footer-contact-title';
  const links = element('div', 'footer-links');
  const digits = corporate.phone_href.replace(/\D/g, '');
  links.append(
    contactLink(corporate.email, `mailto:${corporate.email}`, 'mail'),
    contactLink(corporate.website, corporate.website_href, 'globe'),
    contactLink('Facebook', corporate.facebook_href, 'facebook'),
    contactLink('WhatsApp', `https://wa.me/${digits}`, 'whatsapp'),
    contactLink(corporate.zalo_label, corporate.zalo_href, 'zalo'),
  );
  contact.append(heading, links);

  // Policies: the four sales policies, each opening its text on the policies page.
  const policies = element('nav', 'footer-policies');
  policies.setAttribute('aria-labelledby', 'footer-policies-title');
  const policiesHeading = element('h2', 'footer-title', t('Policies'));
  policiesHeading.id = 'footer-policies-title';
  const policyLinks = element('div', 'footer-policy-links');
  policyLinks.append(...POLICIES.map(({ id, label }) => {
    const link = element('a', 'footer-link', t(label));
    link.href = policyHref(id);
    return link;
  }));
  policies.append(policiesHeading, policyLinks);

  grid.append(legal, policies, contact);
  band.append(grid);
  footer.append(band);
  return footer;
}
