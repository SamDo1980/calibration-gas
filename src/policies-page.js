import { createHeader } from './components/header.js';
import { createFooter } from './components/footer.js';
import { POLICIES, policyHref } from './data/policies.js';
import { policiesContent } from './data/policies-content.js';
import { element } from './lib/dom.js';
import { t } from './lib/locale.js';

// "info@dlvcorp.com" and "https://…" in the text become links.
function appendText(node, text) {
  let last = 0;
  for (const match of text.matchAll(/https:\/\/[^\s)]+[^\s).,;]|[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)) {
    node.append(text.slice(last, match.index));
    const link = element('a', '', match[0]);
    if (match[0].startsWith('https:')) { link.href = match[0]; link.target = '_blank'; link.rel = 'noopener'; }
    else link.href = `mailto:${match[0]}`;
    node.append(link);
    last = match.index + match[0].length;
  }
  node.append(text.slice(last));
  return node;
}

function createPolicy(id) {
  const { title, subtitle, sections } = policiesContent[id];
  const article = element('article', 'policy-content');
  const heading = element('h2', 'policy-title', title);
  heading.id = 'policy-title'; heading.tabIndex = -1;
  article.setAttribute('aria-labelledby', heading.id);
  article.append(heading);
  if (subtitle) article.append(element('p', 'policy-subtitle', subtitle));
  for (const { heading: name, body } of sections) {
    const section = element('section', name ? 'policy-section' : 'policy-intro');
    if (name) section.append(element('h3', '', name));
    for (const text of body) {
      const item = text.match(/^(\([a-z]\))\s+([\s\S]+)$/);
      if (!item) { section.append(appendText(element('p'), text)); continue; }
      const row = element('div', 'policy-item');
      row.append(element('span', '', item[1]), appendText(element('p'), item[2]));
      section.append(row);
    }
    article.append(section);
  }
  return article;
}

const requested = () => {
  const id = new URLSearchParams(location.search).get('policy');
  return POLICIES.some(policy => policy.id === id) ? id : POLICIES[0].id;
};

function start() {
  document.querySelector('.skip-link').textContent = t('Skip to content');
  document.querySelector('#site-header').replaceWith(createHeader({ home: false }));

  const page = element('div', 'container policies-page');
  const intro = element('header', 'policies-heading');
  intro.append(element('p', 'policies-eyebrow', t('POLICIES')), element('h1', '', t('Policies and terms')));
  const layout = element('div', 'policies-layout');
  const nav = element('nav', 'policies-nav');
  nav.setAttribute('aria-label', t('Choose a policy'));
  const panel = element('div', 'policies-panel');
  const links = new Map();

  function show(id, { focus = false } = {}) {
    for (const [key, link] of links) { if (key === id) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current'); }
    panel.replaceChildren(createPolicy(id));
    document.title = `${t(POLICIES.find(policy => policy.id === id).label)} | Handyman`;
    if (!focus) return;
    panel.querySelector('.policy-title').focus({ preventScroll: true });
    const headerBottom = document.querySelector('.site-header').getBoundingClientRect().bottom;
    const top = panel.getBoundingClientRect().top;
    // Long text: start the new policy at its title instead of keeping the old scroll position.
    if (top < headerBottom || top > innerHeight / 2) scrollBy(0, top - headerBottom - 16);
  }

  for (const { id, label } of POLICIES) {
    const link = element('a', 'policies-nav-link', t(label));
    link.href = policyHref(id);
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (id !== requested() || !location.search.includes('policy=')) history.pushState(null, '', link.href);
      show(id, { focus: true });
    });
    links.set(id, link);
    nav.append(link);
  }
  addEventListener('popstate', () => show(requested()));

  layout.append(nav, panel);
  page.append(intro, layout);
  const main = document.querySelector('#main');
  main.replaceChildren(page);
  main.after(createFooter());
  show(requested());
}

start();
