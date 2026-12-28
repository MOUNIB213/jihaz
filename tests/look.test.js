// الجهاز في متصفح حقيقي: يُركَّب في آخر الصفحة، وروابط التواصل فوق أزراره تماماً، والماوس يديره.
import test, { describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.js';

let chromium, server, browser, url;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* غير موجود */ }
const opts = { skip: !chromium && 'Playwright غير موجود', timeout: 45000 };
const until = async (check, what) => { for (let i = 0; i < 80; i++) { if (await check()) return; await new Promise((r) => setTimeout(r, 100)); } assert.fail(what); };

describe('الجهاز', { concurrency: 2 }, () => {
  before(async () => { if (!chromium) return; server = await serve(); url = `http://127.0.0.1:${server.address().port}/`; browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); });
  after(async () => { await browser?.close(); server?.close(); });
  const open = async (options = {}, query = '') => { const page = await (await browser.newContext({ viewport: { width: 1000, height: 640 }, ...options })).newPage(); await page.goto(url + query); await page.waitForSelector('html.ready.gl'); return page; };
  const has = (page, name) => page.evaluate((c) => document.documentElement.classList.contains(c), name);
  const end = (page) => page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  /** كل رابط: مكانه، وهل هو فعلاً ما تصل إليه الضغطة في وسطه. */
  const keys = (page) => page.evaluate(() => [...document.querySelectorAll('#keys a')].map((a) => { const r = a.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return { x, y, w: r.width, h: r.height, href: a.href, hit: document.elementFromPoint(x, y)?.closest('a') === a }; }));

  for (const [name, options, query, rtl] of [['الحاسوب بالعربية', {}, '', true], ['الهاتف بالإنجليزية', { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true }, '?lang=en', false]]) {
    test(`يُركَّب في آخر الصفحة، وكل زر عليه رابط يعمل: ${name}`, opts, async () => {
      const page = await open(options, query);
      assert.equal(await has(page, 'shut'), false);
      assert.ok((await keys(page)).every((k) => !k.hit), 'لا روابط خفية فوق الصفحة قبل التركيب');
      await end(page);
      await until(async () => await has(page, 'shut') && (await keys(page)).every((k) => k.hit), 'الأزرار الأربعة قابلة للضغط');
      const k = await keys(page), { width, height } = page.viewportSize();
      assert.equal(k.length, 4);
      assert.ok(k.every((a) => a.w >= 44 && a.h >= 40 && a.x > 0 && a.x < width && a.y > 0 && a.y < height), JSON.stringify(k));
      assert.match(k[0].href, /t\.me/);
      assert.ok(rtl ? k[0].x > k[1].x : k[0].x < k[1].x, 'الأول عند بداية السطر');
      await page.close();
    });
  }

  test('الماوس يدير الجهاز، والروابط تتبع أزراره', opts, async () => {
    const page = await open(); await end(page); await until(() => has(page, 'shut'), 'مركَّب');
    const at = async (x) => { await page.mouse.move(x, 300); await page.waitForTimeout(900); return (await keys(page))[0]; };
    const left = await at(40), right = await at(960);
    assert.ok(Math.abs(left.w - right.w) > 1 || Math.abs(left.x - right.x) > 2, JSON.stringify([left, right]));
    await page.close();
  });

  test('من يتنقل بلوحة المفاتيح يصل إلى الجهاز المركَّب', opts, async () => {
    const page = await open({ reducedMotion: 'reduce' });
    await page.locator('#keys a').first().focus();
    await until(async () => await has(page, 'shut') && (await keys(page))[0].hit, 'انتقلت الصفحة إلى الجهاز');
    await page.close();
  });

  test('لكل قسم طبقة، ولكل شاشة مقاس يدخل في الجهاز', opts, async () => {
    const page = await open();
    const got = await page.evaluate(async () => {
      const d = await import('./device.js');
      return { layers: [...document.querySelectorAll('[data-layer]')].map((n) => n.dataset.layer), cards: [...document.querySelectorAll('.project')].map((n) => n.id.slice(2)), size: d.SIZE, screens: [.5, .75, 1, 1.6, 1.9].map((ratio) => { const g = d.buildScreen({ ratio }); return { ...g.userData, ratio }; }) };
    });
    assert.deepEqual(got.layers, ['hero', 'face', ...got.cards, 'board', 'contact']);
    for (const s of got.screens) assert.ok(s.w <= got.size.w && s.h <= got.size.h, JSON.stringify(s));
    await page.close();
  });
});
