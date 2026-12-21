// หน้า /must-know ข้อควรทราบก่อนและตอนใช้ประกันสุขภาพ
// เป็นหน้าที่หมอกึ๊กส่งให้ลูกค้าบ่อย จึงต้องมีทั้งตัวหน้า ทางเข้าที่เห็นชัด และข้อมูลสำคัญครบ
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const og = readFileSync(new URL('../lib/og-pages.js', import.meta.url), 'utf8');

function pageHtml(){
  const s = html.indexOf('<div id="page-mustknow" class="page">');
  const e = html.indexOf('<div id="page-faq" class="page">', s);
  assert.ok(s > 0 && e > s, 'ไม่พบหน้า page-mustknow');
  return html.slice(s, e);
}

test('route /must-know ใช้ได้ทั้งในเว็บ ใน Vercel และตอนแชร์ลิงก์', () => {
  assert.match(html, /\n  mustknow: '\/must-know',\n/);
  assert.ok(vercel.rewrites.some(r => r.source === '/must-know' && r.destination === '/index.html'), 'ไม่มี rewrite /must-know');
  assert.ok(og.includes('"/must-know"'), 'lib/og-pages.js ไม่มี /must-know');
});

test('ทางเข้าเด่น: ปักหมุดบนหน้าแรก หน้า FAQ หน้าความรู้ และอยู่บนสุดของเมนูความรู้', () => {
  const pins = html.match(/<a class="mk-pinbar" href="\/must-know"/g) || [];
  assert.equal(pins.length, 3, 'แถบปักหมุดต้องมี 3 จุด');
  const home = html.slice(html.indexOf('<div id="page-home"'), html.indexOf('<div id="page-contact"'));
  assert.ok(home.includes('class="mk-pinbar"'), 'หน้าแรกไม่มีแถบปักหมุด');
  const faq = html.slice(html.indexOf('<div id="page-faq"'), html.indexOf('<div id="page-knowledge"'));
  assert.ok(faq.indexOf('class="mk-pinbar"') < faq.indexOf('id="faqBody"'), 'แถบปักหมุดต้องอยู่เหนือรายการคำถาม');
  const know = html.slice(html.indexOf('<div id="page-knowledge"'), html.indexOf('<div class="foot-note">'));
  assert.ok(know.includes('class="mk-pinbar"'), 'หน้าความรู้ไม่มีแถบปักหมุด');
  const panel = html.slice(html.indexOf('id="navMorePanel"'), html.indexOf('</div>', html.indexOf('id="navMorePanel"')));
  const first = panel.match(/data-page="([a-z]+)"/);
  assert.equal(first && first[1], 'mustknow', 'ข้อควรทราบต้องเป็นปุ่มแรกของเมนูความรู้');
});

test('ระยะรอคอยครบทุกชั้นตามที่หมอกึ๊กกำหนด', () => {
  const p = pageHtml();
  for(const s of ['คุ้มครองทันที', '<b>30 วัน</b>', '<b>120 วัน</b>', '<b>180 วัน</b>', 'ส่วนใหญ่ 90 วัน'])
    assert.ok(p.includes(s), `ระยะรอคอยขาด ${s}`);
});

test('เรื่องเคลมสำคัญต้องอยู่ครบ', () => {
  const p = pageHtml();
  for(const s of ['ใบเสร็จตัวจริง', 'ใบเคลม', 'ใบรับรองแพทย์อย่างเดียว', 'ไม่เพียงพอ', 'พรีเคลม (Pre-claim)', 'Refer',
                  'ประกันสัมพันธ์', 'ส่วนลดค่าห้อง', 'e-Card', '2 ปีแรก', '<b>90 วัน</b>'])
    assert.ok(p.includes(s), `หน้าขาดเรื่อง ${s}`);
});

test('ลิงก์ปลายทางที่หมอกึ๊กให้มา และลิงก์ภายในไป FAQ', () => {
  const p = pageHtml();
  for(const u of ['https://1drv.ms/b/c/1e7277a9a291ef6f/IQCZy11I1v7zSpDQx_z8d5yoAQCISRJi9dj43E_JGIGI7bo',
                  'https://www.muangthai.co.th/th/copayment',
                  'https://www.muangthai.co.th/th/mtl-smile-hospital-network',
                  'https://www.muangthai.co.th/th/service/receiving/receiving-bank-account-mdc',
                  'https://line.me/ti/p/~nuengburut', 'https://www.facebook.com/Nuengburut.Tiamtanom', 'tel:0852312027'])
    assert.ok(p.includes(u), `ขาดลิงก์ ${u}`);
  for(const k of ['waiting-period', 'health-exclusions', 'fax-claim', 'copayment'])
    assert.ok(p.includes(`href="/faq#${k}"`), `ขาดลิงก์ไป FAQ ${k}`);
  // ลิงก์ภายนอกต้องเปิดแท็บใหม่แบบปลอดภัย
  for(const m of p.matchAll(/<a [^>]*href="https:[^"]+"[^>]*>/g))
    assert.ok(/target="_blank" rel="noopener"/.test(m[0]), `ลิงก์ภายนอกต้องมี target/rel: ${m[0].slice(0, 80)}`);
});

test('ปุ่มลัดในหน้าชี้หัวข้อที่มีอยู่จริง', () => {
  const p = pageHtml();
  const ids = [...p.matchAll(/mkJump\('([a-z-]+)'\)/g)].map(m => m[1]);
  assert.ok(ids.length >= 7);
  for(const id of ids) assert.ok(p.includes(`id="${id}"`), `ไม่มีหัวข้อ ${id}`);
  assert.match(html, /function mkJump\(id\)\{/);
});
