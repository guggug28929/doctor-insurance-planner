import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

/* ปุ่มขึ้นบนสุด ลอยเหนือปุ่ม LINE ทุกหน้า โผล่เมื่อเลื่อนลงไกล */

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('มีปุ่ม อยู่นอกหน้าย่อย (ใช้ได้ทุกหน้า) และมี aria-label', () => {
  const btn = html.match(/<button type="button" class="to-top" id="toTopBtn" onclick="scrollToTop\(\)" aria-label="เลื่อนขึ้นบนสุด">/);
  assert.ok(btn, 'ไม่พบปุ่ม');
  // ต้องอยู่ถัดจากปุ่ม LINE ไม่ได้ซ่อนอยู่ในหน้าใดหน้าหนึ่ง
  const i = html.indexOf('id="toTopBtn"');
  assert.ok(html.lastIndexOf('id="lineFab"', i) > html.lastIndexOf('<div id="page-', i), 'ปุ่มต้องอยู่หลังหน้าย่อยทั้งหมด');
});

test('ตำแหน่ง: เหนือปุ่ม LINE และไม่ทับกัน ทั้งเดสก์ท็อปและมือถือ', () => {
  const line = html.match(/\.line-fab\{position:fixed;right:(\d+)px;bottom:(\d+)px/);
  const top = html.match(/\.to-top\{position:fixed;right:(\d+)px;bottom:(\d+)px;z-index:(\d+);width:(\d+)px;height:(\d+)px/);
  assert.ok(line && top);
  assert.ok(+top[2] >= +line[2] + 44, 'ปุ่มต้องสูงกว่าปุ่ม LINE อย่างน้อยความสูงปุ่ม LINE');
  const mLine = html.match(/@media\(max-width:640px\)\{\s*\.line-fab\{right:(\d+)px;bottom:(\d+)px;padding:13px;\}/);
  const mTop = html.match(/\.to-top\{right:(\d+)px;bottom:(\d+)px;width:(\d+)px;height:(\d+)px;\}/);
  assert.ok(mLine && mTop);
  // ปุ่ม LINE บนมือถือสูง 22 + 13x2 = 48px
  assert.ok(+mTop[2] >= +mLine[2] + 48, 'มือถือ: ปุ่มซ้อนทับปุ่ม LINE');
  assert.match(html, /@media print\{ \.line-fab, \.ss-btn, \.to-top\{display:none !important;\} \}/);
});

test('ซ่อนตอนเปิดกล่องค้นหา และกลับมาเมื่อปิด', () => {
  const open = html.slice(html.indexOf('function openSiteSearch()'), html.indexOf('function closeSiteSearch()'));
  const close = html.slice(html.indexOf('function closeSiteSearch()'), html.indexOf('function scrollToTop()'));
  assert.match(open, /getElementById\('toTopBtn'\)[\s\S]*hidden = true/);
  assert.match(close, /getElementById\('toTopBtn'\)[\s\S]*hidden = false/);
});

test('พฤติกรรม: โผล่เมื่อเลื่อนเกินเกณฑ์ ซ่อนเมื่ออยู่ใกล้บนสุด และกดแล้วเลื่อนขึ้น 0', () => {
  const s = html.indexOf('function scrollToTop()');
  const e = html.indexOf('})();', s) + 5;
  assert.ok(s > 0 && e > s);
  const cls = new Set();
  const btn = { classList: { toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) } };
  let listener = null, scrolled = null;
  const win = {
    pageYOffset: 0, innerHeight: 800,
    matchMedia: () => ({ matches: false }),
    addEventListener: (ev, fn) => { if (ev === 'scroll') listener = fn; },
    scrollTo: o => { scrolled = o; },
  };
  const ctx = { window: win, document: { getElementById: id => (id === 'toTopBtn' ? btn : null), documentElement: {} }, requestAnimationFrame: fn => fn() };
  vm.createContext(ctx);
  vm.runInContext(html.slice(s, e), ctx);
  assert.ok(!cls.has('show'), 'ต้นหน้าไม่ควรโชว์ปุ่ม');
  win.pageYOffset = 300; listener(); assert.ok(!cls.has('show'));
  win.pageYOffset = 1500; listener(); assert.ok(cls.has('show'), 'เลื่อนลงไกลแล้วต้องโชว์');
  win.pageYOffset = 100; listener(); assert.ok(!cls.has('show'), 'กลับขึ้นไปใกล้บนสุดต้องซ่อน');
  vm.runInContext('scrollToTop()', ctx);
  assert.equal(scrolled.top, 0);
  assert.equal(scrolled.behavior, 'smooth');
});
