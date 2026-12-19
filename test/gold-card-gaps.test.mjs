import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

/* หน้าบัตรทองไม่ครอบคลุมอะไรบ้าง: ทุกรายการต้องมีสถานะที่รู้จัก มีแหล่งอ้างอิงที่เปิดได้ และมีครบทุกหัวข้อ
   ข้อมูลสิทธิเป็นเรื่องที่ผิดแล้วกระทบการตัดสินใจของคนไข้ จึงห้ามมีรายการที่ไม่มีที่มา */
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));

function load(){
  const s = html.indexOf('const GCG_CHECKED'), e = html.indexOf('function showPage(name, options = {}){', s);
  assert.ok(s > 0 && e > s, 'ไม่พบโค้ดหน้าบัตรทอง');
  const box = {innerHTML: ''};
  const c = {document: {getElementById: id => id === 'gcgContent' ? box : null, querySelectorAll: () => []}};
  vm.createContext(c);
  vm.runInContext(html.slice(s, e) + '\nrenderGoldGapPage(); this.I = GCG_ITEMS; this.S = GCG_SRC; this.ST = GCG_STATUS; this.INS = GCG_INS; this.C = GCG_CATS; this.X = GCG_X; this.SC = GCG_SCHEMES;', c);
  return {c, out: box.innerHTML};
}

test('มี route และ rewrite ของหน้า /gold-card-gaps', () => {
  assert.match(html, /goldgap: '\/gold-card-gaps'/);
  assert.ok(vercel.rewrites.some(r => r.source === '/gold-card-gaps' && r.destination === '/index.html'));
  assert.match(html, /<div id="page-goldgap" class="page">/);
  assert.match(html, /<button data-page="goldgap">/);
});

test('ทุกรายการมีครบทุกหัวข้อ สถานะถูกต้อง และมีแหล่งอ้างอิง', () => {
  const {c} = load();
  assert.ok(c.I.length >= 45, `มีแค่ ${c.I.length} รายการ`);
  const ids = new Set(), cats = new Set(c.C.map(x => x[0]));
  for(const it of c.I){
    assert.ok(!ids.has(it.id), `id ซ้ำ ${it.id}`); ids.add(it.id);
    assert.ok(cats.has(it.cat), `หมวดไม่รู้จัก ${it.id}`);
    assert.ok(c.ST[it.st], `สถานะไม่รู้จัก ${it.id}`);
    assert.ok(c.INS[it.ins], `ไม่มีข้อความประกัน ${it.id}`);
    for(const f of ['name', 'what', 'use', 'alt', 'status']) assert.ok(it[f] && it[f].length >= 8, `${it.id} ขาด ${f}`);
    assert.ok(it.src && it.src.length, `${it.id} ไม่มีแหล่งอ้างอิง`);
    for(const k of it.src) assert.ok(c.S[k], `${it.id} อ้างแหล่ง ${k} ที่ไม่มี`);
  }
  // ทุกรายการต้องมีสถานะครบสามสิทธิ: บัตรทอง ข้าราชการ ประกันสังคม
  assert.equal(c.SC.map(x => x[0]).join(','), 'uc,cs,ss');
  for(const it of c.I){
    const x = c.X[it.id];
    assert.ok(x, `${it.id} ไม่มีสถานะข้าราชการ/ประกันสังคม`);
    for(const k of ['cs', 'ss']){
      assert.ok(Array.isArray(x[k]) && c.ST[x[k][0]], `${it.id} สถานะ ${k} ไม่รู้จัก`);
      assert.ok(x[k][1] && x[k][1].length >= 8, `${it.id} ไม่มีคำอธิบาย ${k}`);
    }
  }
  for(const k of Object.keys(c.X)) assert.ok(c.I.some(it => it.id === k), `GCG_X มี ${k} ที่ไม่มีรายการ`);
  // ทุกหมวดต้องมีรายการ
  for(const [id] of c.C) assert.ok(c.I.some(it => it.cat === id), `หมวด ${id} ว่าง`);
});

test('แหล่งอ้างอิงเป็นลิงก์ https และไม่ลิงก์ไปเว็บตัวแทนของบริษัท', () => {
  const {c, out} = load();
  for(const [label, url] of Object.values(c.S)){
    assert.ok(label && /^https:\/\//.test(url), `ลิงก์ไม่ถูกต้อง ${label}`);
    assert.ok(!/muangthai-agent\.com/.test(url));
  }
  assert.ok(!/muangthai-agent\.com/.test(out));
});

test('ตัวเลขเงินในหน้าต้องมีแหล่ง: ทุกรายการที่มี cost อ้างแหล่งอย่างน้อยหนึ่งแหล่ง และมีวันที่ตรวจข้อมูล', () => {
  const {c, out} = load();
  for(const it of c.I.filter(x => x.cost)) assert.ok(it.src.length >= 1);
  assert.match(out, /ตรวจข้อมูลล่าสุด \d{1,2} [ก-๙.]+ 25\d\d/);
  assert.match(out, /1330 กด 5/);
});

test('ลิงก์เข้าหน้านี้มีครบ: การ์ดบทความ FAQ สิทธิรัฐ คู่มือเลือกประกัน และ FAQ หมวด 2', () => {
  assert.match(html, /dest:\{page:'goldgap'\}/);
  assert.match(html, /k:'wf-ucgap'[\s\S]{0,3000}showPage\('goldgap'\)/);
  assert.match(html, /healthGuideRiskTableHtml\(\) \+ '<p class="gcg-note">[^\n]*goldgap/);
  assert.match(html, /k:'cov-med2'[\s\S]{0,6000}showPage\('goldgap'\)/);
});
