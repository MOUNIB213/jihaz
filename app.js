import { $, root, clamp, plain, el, t, say, visible, image, links, contacts, start, loop, onResize, pointer, view, wake, site } from './shell.js';
import { CONTACTS, contactUrl, contactLabel } from './model.js';
import { createScene } from './scene.js';

const text = {
  ar: { calm: 'أوقف الحركة', rise: 'إلى الأعلى', ask: 'عندك فكرة؟ راسلني.', press: 'اضغط زراً على الجهاز.', reach: 'راسلني' },
  en: { calm: 'Stop motion', rise: 'Back to top', ask: 'Have an idea? Message me.', press: 'Press a button on the device.', reach: 'Message me' },
};
const HOLD = 1;
let scene = null, main, quality = 1, spots = {}, words = [], hover = -1, ways = [];

// ---- الأقسام

const ratioOf = (p) => (p.images[0] ? clamp(p.images[0].w / p.images[0].h, .5, 1.9) : 1.6);
function draw() {
  const words = t('name').split(' ');
  $('name').replaceChildren(...words.flatMap((w, i) => [i ? ' ' : '', el('span', { data: { ink: '' } }, w)]));
  $('story').textContent = say(site.content.about);
  $('services').replaceChildren(...site.content.services.map((s) => el('li', {}, el('h3', {}, say(s.name)), el('p', {}, say(s.text)))));
  const list = visible();
  $('projects').replaceChildren(...list.map((p) => el('article', { className: 'project', id: `p-${p.id}` },
    el('h3', { className: 'title' }, plain(say(p.title))),
    el('a', { className: 'shot stage', href: `#project=${p.id}`, tabIndex: -1, ariaHidden: true, data: { layer: p.id }, style: `--r:${ratioOf(p)}` }, p.images[0] && image(p.images[0], { alt: '' })),
    el('div', { className: 'text' }, el('p', {}, say(p.summary)), p.tags.length > 0 && el('ul', { className: 'kit' }, p.tags.map((x) => el('li', {}, el('bdi', {}, x)))), links(p)))));
  if (!list.length && $('problem').hidden) $('projects').append(el('p', { className: 'none' }, t('empty')));
  $('keys').replaceChildren(...contacts('key'));
  $('keys').querySelectorAll('a').forEach((a, i) => { for (const on of ['pointerenter', 'focus']) a.addEventListener(on, () => { hover = i; wake(); });
    a.addEventListener('focus', () => { if (scene && !root.classList.contains('shut')) $('contact').scrollIntoView({ behavior: 'instant' }); }); // من يتنقل بـ Tab يصل إلى الجهاز المركَّب
    for (const off of ['pointerleave', 'blur']) a.addEventListener(off, () => { if (hover === i) hover = -1; wake(); }); });
  ways = CONTACTS.filter((k) => contactUrl(k, site.content.contact[k])).map((k) => [t(k), contactLabel(k, site.content.contact[k])]);
  scene?.build({ name: t('name'), keys: ways.map(([n]) => n), rtl: site.lang === 'ar', label: t('title'), services: site.content.services.map((s) => say(s.name)), projects: list.map((p) => ({ id: p.id, src: p.images[0] && (p.images[0].url || p.images[0].src), ratio: ratioOf(p) })) });
  measure();
}

/** أماكن الطبقات في الصفحة. تُقاس من العناصر، فيتبعها المجسم في كل مقاس ولغة. */
function measure() {
  spots = {}; main.querySelectorAll('[data-layer]').forEach((n) => { const r = n.getBoundingClientRect(); spots[n.dataset.layer] = { x: r.left, y: r.top + scrollY, w: r.width, h: r.height }; });
  words = [...document.querySelectorAll('.bar > *, .name span, .lead, .title, .text, .work h2, #services li')].map((n) => { const r = n.getBoundingClientRect(), bar = !!n.closest('.bar'); return { bar, x: r.left - 12, y: r.top - 8 + (bar ? 0 : scrollY), w: r.width + 24, h: r.height + 16 }; });
  scene?.resize(root.clientWidth, view.h, Math.min(devicePixelRatio, 1.75) * quality); wake();
}

// ---- كل إطار

let frames = 0, slow = 0, shown = '';
function frame({ dt, raw, time, y }) {
  if (!scene) return;
  if (scene.lost) { scene = null; root.classList.remove('gl', 'shut'); $('keys').querySelectorAll('a').forEach((a) => a.removeAttribute('style')); return; }
  if (frames < 50 && !site.calm) { frames++; if (raw > .03) slow++; if (frames === 50 && slow > 25 && quality > .5) { quality *= .72; frames = slow = 0; measure(); } }
  const h = view.h, rects = Object.fromEntries(Object.entries(spots).map(([k, r]) => [k, { ...r, y: r.y - y }])), c = rects.contact, far = c.y + c.h / 2 - h / 2;
  // الجهاز يثبت في وسط الشاشة وهو يتفكك في أولها، وهو يُركَّب في آخرها
  if (!site.calm) { rects.hero.y += clamp(y, 0, h * HOLD); c.y -= clamp(far, 0, h * .8); }
  const open = clamp((y - h * .03) / (h * 1.45)), close = clamp(1.03 - far / (h * 1.2)), shut = close > .95;
  root.classList.toggle('shut', shut); root.classList.toggle('near', close > .74);
  if (!shut && !$('keys').contains(document.activeElement)) hover = -1;
  const lines = close > .9 ? (ways[hover] || [t('reach')]) : null;
  const clear = words.map((r) => (r.bar ? r : { ...r, y: r.y - y })).filter((r) => r.y < h && r.y + r.h > 0);
  scene.draw({ rects, clear, y, open, close, pointer, press: pointer.press, time, dt, speed: view.speed, lines, hover, rtl: site.lang === 'ar', calm: site.calm });
  if (close > .8) {
    const keys = scene.keyRects(site.lang === 'ar'); $('keys').querySelectorAll('a').forEach((a, i) => { const k = keys[i]; a.style.cssText = `left:${k.x}px;top:${k.y}px;width:${k.w}px;height:${k.h}px`; });
  }
  if (site.calm && raw) { const now = `${hover} ${close}`; if (now !== shown) { shown = now; wake(); } }
}

/** مشروع جديد: تهبط شاشته من فوق وتستقر في مكانها بين الطبقات. */
function added(id) {
  $(`p-${id}`)?.scrollIntoView({ block: 'center', behavior: 'instant' });
  if (!site.calm) scene?.land(id);
}

start({
  text, draw, added, fonts: ['800 60px Rubik', '400 18px Rubik'],
  before() { main = document.querySelector('main'); scene = createScene($('scene')); root.classList.toggle('gl', !!scene); if (scene) scene.onload = wake; },
  ready() { onResize(measure); loop(frame); addEventListener('pointermove', wake, { passive: true }); },
});
