import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { renderOgHtml, ogFor, normalizeOgPath } from '../lib/og-page.js';
import handler from '../api/brochure.js';

/* พรีวิวลิงก์ใน LINE ต้องขึ้นหัวข้อของหน้านั้น ไม่ใช่หัวข้อหน้าแรกทุกลิงก์ */
const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));

test('lib/og-pages.js ตรงกับผลรัน scripts/build-og-pages.mjs ล่าสุด (แก้หน้าแผนแล้วต้องรันใหม่)', () => {
  const fresh = execFileSync(process.execPath, [new URL('../scripts/build-og-pages.mjs', import.meta.url).pathname, '--print'], {encoding:'utf8'});
  assert.equal(readFileSync(new URL('../lib/og-pages.js', import.meta.url), 'utf8'), fresh);
});

test('แต่ละหน้าได้หัวข้อของตัวเอง', () => {
  assert.match(ogFor('/plans/opd').title, /OPD/);
  assert.match(ogFor('/plans/d-health-lite').title, /^D Health Lite \| หมอกึ๊ก$/);
  assert.match(ogFor('/plans/extra-care').title, /^Extra Care \| หมอกึ๊ก$/);
  assert.match(ogFor('/plans/extra-care').description, /ค่าห้องจ่ายตั้งแต่บาทแรก/);
  assert.match(ogFor('/hospitals').title, /ค้นหา รพ\./);
  assert.match(ogFor('/calculator').title, /คำนวณเบี้ย/);
  assert.match(ogFor('/accident/pa-pay-max').title, /PA Pay Max/);
  assert.equal(ogFor('/plans/d-health-lite').image, '/public/plan-covers/d-health-lite.jpg');
  // ลิงก์ที่ไม่รู้จัก ใช้หัวข้อหน้าแรก
  assert.match(ogFor('/no-such-page').title, /วางแผนความคุ้มครอง/);
  assert.equal(ogFor('/stats').title, ogFor('/no-such-page').title);
  assert.equal(normalizeOgPath('/Plans/OPD/?utm_source=line'), '/plans/opd');
});

test('HTML พรีวิวมี og ครบ ใช้โดเมน doctor-insurance.com และกัน HTML injection', () => {
  const h = renderOgHtml('/plans/opd');
  for(const k of ['og:title','og:description','og:url','og:image']) assert.match(h, new RegExp(`property="${k}"`));
  assert.match(h, /content="https:\/\/www\.doctor-insurance\.com\/plans\/opd"/);
  assert.doesNotMatch(h, /muangthai-agent|vercel\.app/);
  assert.doesNotMatch(renderOgHtml('/"><script>alert(1)</script>'), /<script>/);
});

test('vercel.json ส่งเฉพาะตัวดึงพรีวิวไป ?og= และต้องอยู่ก่อน rewrite หน้าอื่น', () => {
  const r = vercel.rewrites[0];
  assert.equal(r.destination, '/api/brochure?og=/:path');
  const ua = new RegExp(r.has[0].value);
  for(const bot of ['facebookexternalhit/1.1;line-poker/1.0', 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)', 'Twitterbot/1.0', 'WhatsApp/2.23']) assert.ok(ua.test(bot), bot);
  // เบราว์เซอร์ในแอป LINE และ Googlebot ต้องได้หน้าเว็บจริง
  for(const human of ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit/605.1.15 Line/14.1.0', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'Mozilla/5.0 (Macintosh) Chrome/120 Safari/537.36']) assert.ok(!ua.test(human), human);
  assert.ok(readdirApi().length <= 12, 'Vercel Hobby จำกัด 12 functions');
});
function readdirApi(){ return JSON.parse(execFileSync(process.execPath, ['-e', "console.log(JSON.stringify(require('fs').readdirSync('api').filter(f=>f.endsWith('.js'))))"], {cwd:new URL('..', import.meta.url).pathname, encoding:'utf8'})); }

test('api/brochure ?og= ตอบ HTML พรีวิว และโหมดโบรชัวร์เดิมยังทำงาน', () => {
  const mk = () => { const r = {h:{}, code:0, body:''}; r.setHeader=(k,v)=>{r.h[k.toLowerCase()]=v}; r.status=c=>{r.code=c;return r}; r.send=b=>{r.body=b;return r}; r.json=b=>{r.body=JSON.stringify(b);return r}; r.writeHead=(c,h)=>{r.code=c;Object.assign(r.h,h)}; r.end=()=>{}; return r; };
  const a = mk(); handler({url:'/api/brochure?og=/plans/extra-care'}, a);
  assert.equal(a.code, 200); assert.match(a.h['content-type'], /text\/html/); assert.match(a.body, /<title>Extra Care \| หมอกึ๊ก<\/title>/);
  const b = mk(); handler({url:'/api/brochure?file=cancer.pdf'}, b);
  assert.equal(b.code, 302);
});
