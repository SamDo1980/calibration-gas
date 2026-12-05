import { element } from '../lib/dom.js';
import { t } from '../lib/locale.js';
import { productProfile } from '../lib/product-profile.js';

// Copy of HandyPad's "Why HandyPad" section (handypad-new/src/components/why-handypad.js), template §1.2:
// only the content differs. Each sentence owns three photos in a draggable strip.
// Hovering a photo reveals its slogan picture (English lettering, shown on both EN and VI pages).
// Tiles start at their photo's own shape; a set narrower than the strip scales its tiles up a little
// (trimming top/bottom) to fill it. `position` frames that trim, `zoom` + `origin` move closer on a subject,
// and `cutout` shows a transparent product shot whole on a soft backdrop.
// Slogan pictures: not supplied yet (2026-12-02). Add `slogan: '<file>', sloganAlt: '<English slogan>'` to a tile
// and its slogan layer appears; tiles without one show the photo only.
// Order: photos 2 and 8 were swapped (set 1 ↔ set 3) so no photo is trimmed more than 2% (rule: ≤ 15%).
const STORY = [
  { sentence: 'Flexible composition, concentration and size, BS4 valve.', tiles: [
    { photo: 'pressure-gauge.jpg', width: 1067, height: 1600, alt: 'Pressure gauge on a gas line' },
    { photo: 'cylinder-range.jpg', width: 1600, height: 861, alt: 'Handyman calibration gas cylinders and regulators' },
    { photo: 'bump-test-regulator.jpg', width: 576, height: 347, alt: 'Calibration gas regulator connected to a gas detector' },
  ] },
  { sentence: 'Stable for 12 months of use.', tiles: [
    { photo: 'detector-calibration.jpg', width: 701, height: 438, alt: 'Technician calibrating a gas detector with a gas cylinder' },
    { photo: 'detector-alarm.jpg', width: 715, height: 429, alt: 'Portable gas detector showing an alarm during a bump test' },
    { photo: 'cylinder-kit.jpg', width: 1164, height: 1351, alt: 'Handyman calibration gas cylinders in a carry case', position: '50% 60%' },
  ] },
  { sentence: 'Easy cylinder refills.', tiles: [
    // Transparent cut-out: sits on a soft backdrop instead of a photo background.
    { photo: 'cylinders-cutout.png', width: 1200, height: 645, alt: 'Calibration gas cylinders and regulators', cutout: true },
    { photo: 'cylinder-group.webp', width: 1920, height: 1920, alt: 'Handyman calibration gas cylinders in several sizes' },
    { photo: 'gas-manifold.jpg', width: 1400, height: 1050, alt: 'Gas filling manifold with pressure gauges and valves' },
  ] },
];
const DRAG_THRESHOLD = 6;
const AUTOPLAY_MS = 3000; // time each set stays before the next one slides in
const GLIDE_MS = 1400;
const GLIDE_DELAY_MS = 250; // pause between the sentence lighting up and the set starting to slide
const easeInOut = p => (1 - Math.cos(Math.PI * p)) / 2; // ease-in-out sine: soft start and stop, no rush in the middle

function tileImage(className, file, alt, width, height) {
  const image = element('img', className);
  image.src = `./src/assets/products/calibration-gas/why/${file}`;
  image.alt = alt;
  image.width = width;
  image.height = height;
  image.loading = 'lazy';
  image.decoding = 'async';
  return image;
}

function createTile(tile) {
  // All tiles share one height and start at their photo's shape (CSS may widen them to fill the set).
  const root = element('div', `feature-tile story-tile${tile.cutout ? ' story-tile--cutout' : ''}`);
  root.style.aspectRatio = `${tile.width} / ${tile.height}`;
  const photo = tileImage('feature-photo', tile.photo, t(tile.alt), tile.width, tile.height);
  if (tile.position) photo.style.objectPosition = tile.position;
  if (tile.zoom) { photo.style.scale = tile.zoom; photo.style.transformOrigin = tile.origin ?? 'center'; }
  // Both images carry alt text, so screen readers get the photo and the slogan without hovering.
  root.append(photo);
  if (tile.slogan) root.append(tileImage('feature-tile-slogan', tile.slogan, tile.sloganAlt, 1440, 1080));
  return root;
}

export function createWhyHandyman() {
  const section = element('section', 'feature-section');
  section.id = 'why-calibration-gas';
  section.setAttribute('aria-labelledby', 'why-calibration-gas-title');
  const inner = element('div', 'container');

  // The red label is the section heading, as in Product Range.
  const title = element('h2', 'section-eyebrow', t('WHY HANDYMAN'));
  title.id = 'why-calibration-gas-title';
  title.tabIndex = -1;

  const strip = element('div', 'story-strip');
  strip.id = 'why-calibration-gas-photos';
  strip.tabIndex = 0;
  strip.setAttribute('role', 'group');
  strip.setAttribute('aria-label', t('WHY HANDYMAN'));
  const track = element('div', 'story-track');
  const sets = STORY.map(chapter => {
    const set = element('div', 'story-set');
    set.append(...chapter.tiles.map(createTile));
    return set;
  });
  track.append(...sets);
  strip.append(track);
  // One tile height for every set: the height at which the widest set (largest sum of photo
  // width/height ratios) exactly fills the strip. In narrower sets CSS grows each tile by the same amount.
  const widest = Math.max(...STORY.map(chapter => chapter.tiles.reduce((sum, tile) => sum + tile.width / tile.height, 0)));
  strip.style.setProperty('--max-ratio', widest.toFixed(4));
  const tiles = [...track.querySelectorAll('.feature-tile')];

  // Sentences are inline spans (not <button>s) so they flow as one wrapping paragraph.
  const text = element('p', 'story-text');
  const phrases = STORY.map((chapter, index) => {
    const phrase = element('span', 'story-phrase', t(chapter.sentence));
    phrase.setAttribute('role', 'button');
    phrase.tabIndex = 0;
    phrase.setAttribute('aria-controls', strip.id);
    // Only a click (or Enter / Space) changes the set; hovering just tints the sentence.
    phrase.addEventListener('click', () => go(index));
    phrase.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      go(index);
    });
    // One flowing paragraph (2026-12-02, at the business's request): no forced break before sentence 3.
    text.append(phrase, document.createTextNode(' '));
    return phrase;
  });

  // "View specs →" opens this product's catalogue PDF (the only specs file supplied).
  const link = element('a', 'feature-section-link');
  link.href = `./${productProfile.catalogueURL}`;
  link.download = productProfile.catalogueFile;
  link.append(element('span', '', t('View specs')), element('span', 'feature-section-link-arrow', '→'));

  // Scroll positions: each set starts at its first tile; the last set may stop at the strip's end.
  const maxScroll = () => strip.scrollWidth - strip.clientWidth;
  const setStart = index => Math.min(sets[index].offsetLeft - track.offsetLeft, maxScroll());
  let active = -1;
  function setActive(index) {
    if (index === active) return;
    active = index;
    phrases.forEach((phrase, i) => {
      phrase.classList.toggle('is-active', i === index);
      phrase.setAttribute('aria-pressed', String(i === index));
    });
  }
  // Glide: an eased scroll of the strip (smoother than the browser's 'smooth'), snapping off while
  // it runs. The sentence lights up first; after a short pause (and once the next set's pictures
  // are decoded, so nothing stutters mid-slide) the set slides in. It always slides — also with
  // reduced motion, at the business's request — and the target sentence stays lit throughout.
  let gliding = false, glideFrame = 0, glideDelay = 0, glideId = 0;
  function endGlide() {
    cancelAnimationFrame(glideFrame);
    clearTimeout(glideDelay);
    glideId++;
    gliding = false;
    strip.classList.remove('is-gliding');
  }
  const ready = set => Promise.all([...set.querySelectorAll('img')].map(img => {
    img.loading = 'eager';
    return img.decode().catch(() => {});
  }));
  async function glideTo(index) {
    endGlide();
    const id = glideId;
    gliding = true;
    strip.classList.add('is-gliding');
    const wait = new Promise(resolve => { glideDelay = setTimeout(resolve, GLIDE_DELAY_MS); });
    await Promise.all([wait, Promise.race([ready(sets[index]), new Promise(resolve => setTimeout(resolve, 800))])]);
    if (id !== glideId) return; // a newer glide or a drag took over
    const from = strip.scrollLeft, left = setStart(index);
    if (Math.abs(left - from) < 2) { endGlide(); return; }
    const start = performance.now();
    const step = now => {
      const p = Math.min(1, (now - start) / GLIDE_MS);
      strip.scrollLeft = from + (left - from) * easeInOut(p);
      if (p < 1) glideFrame = requestAnimationFrame(step);
      else endGlide();
    };
    glideFrame = requestAnimationFrame(step);
  }
  function go(index) {
    setActive(index); // the sentence lights up first; its set slides in just after
    glideTo(index);
    schedule();
  }

  // Autoplay: every 3 s the next set slides in and the next sentence lights up, looping forever.
  // It waits while the pointer is on the photos (so slogans can be read), while the section is
  // off screen or the tab hidden; any manual move restarts the 3 s.
  let autoTimer = 0, onPhotos = false, inView = false;
  const playing = () => inView && !onPhotos && !drag?.moved && !document.hidden;
  function schedule() {
    clearTimeout(autoTimer);
    if (playing()) autoTimer = setTimeout(() => go((active + 1) % sets.length), AUTOPLAY_MS);
  }
  strip.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') { onPhotos = true; schedule(); } });
  strip.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') { onPhotos = false; schedule(); } });
  document.addEventListener('visibilitychange', schedule);
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; schedule(); }, { threshold: .3 }).observe(strip);

  // Scrolling or dragging lights up the sentence whose photos lead the strip.
  let frame = 0;
  strip.addEventListener('scroll', () => {
    if (gliding) return;
    schedule(); // a manual scroll or swipe restarts the autoplay wait
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const left = strip.scrollLeft;
      let nearest = 0;
      sets.forEach((_, index) => { if (Math.abs(setStart(index) - left) < Math.abs(setStart(nearest) - left)) nearest = index; });
      setActive(nearest);
    });
  }, { passive: true });

  // Mouse: click-and-drag scrolls the strip (touch scrolls natively). The pointer is captured
  // only once it really moves, so a hover or plain click is left alone.
  let drag = null;
  strip.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, left: strip.scrollLeft, moved: false };
  });
  strip.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    const delta = event.clientX - drag.x;
    if (!drag.moved && Math.abs(delta) >= DRAG_THRESHOLD) {
      drag.moved = true;
      endGlide();
      strip.classList.add('is-dragging');
      strip.setPointerCapture(drag.id);
    }
    if (drag.moved) strip.scrollLeft = drag.left - delta;
  });
  const endDrag = event => {
    if (!drag || event.pointerId !== drag.id) return;
    drag = null;
    strip.classList.remove('is-dragging');
    schedule();
  };
  strip.addEventListener('pointerup', endDrag);
  strip.addEventListener('pointercancel', endDrag);
  strip.addEventListener('dragstart', event => event.preventDefault());

  // Touch has no hover: a tap toggles that photo's slogan (a swipe scrolls instead).
  strip.addEventListener('pointerup', event => {
    const tile = event.target.closest('.feature-tile');
    if (!tile || event.pointerType === 'mouse') return;
    const show = !tile.classList.contains('is-revealed');
    tiles.forEach(other => other.classList.toggle('is-revealed', show && other === tile));
  });
  // A tap elsewhere puts a revealed tile back to its photo.
  document.addEventListener('pointerdown', event => {
    if (!strip.contains(event.target)) tiles.forEach(tile => tile.classList.remove('is-revealed'));
  });

  setActive(0);
  inner.append(title, text, strip, link);
  section.append(inner);
  return section;
}
