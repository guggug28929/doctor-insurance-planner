import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

/* แท็บเมืองไทยสไมล์คลับ + Fit Point
   ตัวเลขทุกตัวคัดมาจากเว็บบริษัท จึงตรวจทั้งการต่อสาย (เมนู เส้นทาง หน้า) และตัวเลขสำคัญที่ห้ามเพี้ยน */

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));

function renderPage(){
  const s = html.indexOf('let scRendered = false;');
  const e = html.indexOf('function showPage(name, options = {}){');
  assert.ok(s > 0 && e > s, 'ไม่พบโค้ดหน้า Smile Club');
  const box = {innerHTML: ''};
  const ctx = {document: {getElementById: id => (id === 'scContent' ? box : null)}};
  vm.createContext(ctx);
  vm.runInContext(html.slice(s, e) + '\nrenderSmileClubPage();', ctx);
  return box.innerHTML;
}

test('มีปุ่มเมนู หน้า เส้นทาง และการเรียก render ครบ', () => {
  assert.match(html, /<button data-page="smileclub">Smile Club<\/button>/);
  assert.match(html, /<div id="page-smileclub" class="page">/);
  assert.match(html, /smileclub: '\/smile-club'/);
  assert.match(html, /if\(name === 'smileclub' && typeof renderSmileClubPage === 'function'\) renderSmileClubPage\(\);/);
  assert.ok(vercel.rewrites.some(r => r.source === '/smile-club' && r.destination === '/index.html'), 'vercel.json ขาด /smile-club');
  assert.match(html, /smileclub: 'เมืองไทยสไมล์คลับ Fit Point/); // ค้นหาทั้งเว็บเจอด้วยคำว่า Fit Point
});

test('เรนเดอร์ได้ไม่พัง และมีครบทุกส่วน', () => {
  const out = renderPage();
  for(const id of ['sc-fit', 'sc-earn', 'sc-calc', 'sc-tier', 'sc-point', 'sc-prod', 'sc-tips', 'sc-faq'])
    assert.ok(out.includes(`id="${id}"`), `ขาดส่วน ${id}`);
  assert.ok(!/undefined|NaN|\[object/.test(out), 'มีค่า undefined/NaN หลุดเข้าหน้า');
  // ปุ่มลัดทุกปุ่มต้องชี้ไปส่วนที่มีจริง
  for(const m of out.matchAll(/scGo\('([\w-]+)'\)/g)) assert.ok(out.includes(`id="${m[1]}"`), `ปุ่มลัดชี้ไป ${m[1]} ที่ไม่มี`);
});

test('ตัวเลข Fit Point ที่ห้ามเพี้ยนตรงกับเว็บบริษัท', () => {
  const out = renderPage();
  const must = [
    '20 Fit Point = 1 บาท', 'สูงสุด 15%', '7,500', '2,000 บาท', '25 เท่า', '50,000 บาทต่อปี',
    '32 วัน', '5 วันทำการ', '1 เดือน', '55,000 Fit Point', '30,000 Fit Point', '15,000 Fit Point', '50,000 Fit Point', '150,000 Fit Point',
    '10.5%', '5,250', '11%', '5,500', '12%', '6,000', '13%', '6,500', '14%', '7,000',
    '2,200', '5.5%', '1,000', '2.5%', '0.1%', '0.5%',
    '100,000 ขึ้นไป', '90,000 ขึ้นไป', '400 ขึ้นไป', '390 ขึ้นไป',
    '180 วัน', '1 ต.ค. 2569',
  ];
  for(const s of must) assert.ok(out.includes(s), `ขาดตัวเลข ${s}`);
});

test('ตารางปีสมาชิก: เพดานบาท = ร้อยละ x 50,000 ทุกปี (ตรวจว่าไม่ได้พิมพ์ผิด)', () => {
  const rows = [[10.5, 5250], [11, 5500], [12, 6000], [13, 6500], [14, 7000], [15, 7500]];
  for(const [pct, cap] of rows) assert.equal(Math.round(pct * 500), cap);
  const out = renderPage();
  for(const [pct, cap] of rows){
    const re = new RegExp(`<td>${String(pct).replace('.', '\\.')}%</td><td>${cap.toLocaleString('en-US')}</td>`);
    assert.match(out, re, `แถว ${pct}% / ${cap} ไม่ตรงในตาราง`);
  }
});

test('ตัวอย่างคำนวณของหมอ: ผลตรวจระดับ 6 ที่เบี้ย 30,000 = 1,650 บาท = 5.5%', () => {
  const mult = Math.min(30000, 50000) / 2000;
  assert.equal(mult, 15);
  const fp = 2200 * mult;
  assert.equal(fp, 33000);
  assert.equal(fp / 20, 1650);
  assert.equal((fp / 20) / 30000, 0.055);
  const out = renderPage();
  assert.ok(out.includes('33,000 Fit Point') && out.includes('1,650 บาท') && out.includes('750 Fit Point'));
});

test('ตารางสะสมต่อสัปดาห์ครบ 6 ระดับ ทั้งนาทีออกกำลังกายและก้าวเดิน', () => {
  const out = renderPage();
  for(const lv of [1, 2, 3, 4, 5, 6]) assert.ok(out.includes(`<td class="sc-td-head">ระดับ ${lv}</td>`), `ขาดระดับ ${lv}`);
  assert.ok(out.includes('<td>60 – 119</td><td>50 – 109</td><td>1</td>'));
  assert.ok(out.includes('<td>40,000 – 54,999</td><td>35,000 – 44,999</td><td>1</td>'));
});

test('สิทธิตามระดับและวันเกิด: ตัวเลขและเงื่อนไขหลัก', () => {
  const out = renderPage();
  for(const s of ['200,000', '1,999,999', '2,000,000', '4,999,999', '5,000,000', 'Starbucks e-Coupon มูลค่า 300 บาท', 'Magic Gift E-Voucher',
                  '60 นาที', '4 เดือนนับรวมเดือนเกิด', 'มี.ค. 2569 – ก.พ. 2570', '31 ธ.ค. 2569', '28 ก.พ. 2570', '1 มี.ค. – 31 ธ.ค. 2569'])
    assert.ok(out.includes(s), `ขาด ${s}`);
});

test('Smile Point และ Product Privilege: ตัวเลขหลัก', () => {
  const out = renderPage();
  for(const s of ['ทุก 1,000 บาท = 1 คะแนน', 'ทุก 10,000 บาท = 1 คะแนน', '3 ปี', '30 มิ.ย.', '31 ธ.ค.',
                  '30,000 บาทขึ้นไปต่อปี', '500,000 บาทขึ้นไปต่อปี', '1,000,000 บาทขึ้นไปต่อปี', '1 ม.ค. – 30 ก.ย. 2569'])
    assert.ok(out.includes(s), `ขาด ${s}`);
});

test('รายชื่อสัญญาเพิ่มเติมที่เข้าร่วมรวม 30 รายการตามหน้าบริษัท', () => {
  const out = renderPage();
  assert.ok(out.includes('กลุ่มสุขภาพ (16 รายการ)') && out.includes('กลุ่มโรคร้ายแรง (14 รายการ)'));
});

test('ทุกส่วนมีลิงก์ไปเว็บต้นฉบับ และลิงก์ชี้หน้าที่ถูกต้อง', () => {
  const out = renderPage();
  const ok = new Set(['', '/fitpoint', '/fitpoint/activity', '/tier-privilege', '/product-privilege', '/about-us']
    .map(p => 'https://www.muangthai.co.th/th/smileclub' + p));
  for(const id of ['sc-fit', 'sc-earn', 'sc-calc', 'sc-tier', 'sc-point', 'sc-prod', 'sc-tips', 'sc-faq']){
    const s = out.indexOf(`id="${id}"`);
    const next = out.slice(s + 10).search(/id="sc-(fit|earn|calc|tier|point|prod|tips|faq)"/);
    const sec = out.slice(s, next < 0 ? out.length : s + 10 + next);
    assert.match(sec, /href="https:\/\/www\.muangthai\.co\.th\/th\/smileclub/, `ส่วน ${id} ไม่มีลิงก์ต้นฉบับ`);
  }
  for(const m of out.matchAll(/href="(https?:[^"]+)"/g)) assert.ok(ok.has(m[1]), `ลิงก์ไม่อยู่ในรายการที่ตรวจแล้ว: ${m[1]}`);
  assert.ok(!/#/.test([...out.matchAll(/href="(https?:[^"]+)"/g)].map(m => m[1]).join('')), 'ห้ามมี anchor ที่ไม่ได้ตรวจ');
  assert.ok(!/target="_blank"(?![^>]*rel="noopener")/.test(out), 'ลิงก์ _blank ต้องมี rel=noopener');
});

test('ห้ามใส่ลิงก์ muangthai-agent.com ให้ลูกค้า และห้ามมี title tooltip ในหน้านี้', () => {
  const out = renderPage();
  assert.ok(!/muangthai-agent\.com/.test(out));
  assert.ok(!/ title="/.test(out), 'พบ title tooltip ซึ่งกดบนมือถือไม่ได้');
  for(const m of out.matchAll(/href="(https?:[^"]+)"/g)) assert.match(m[1], /^https:\/\/www\.muangthai\.co\.th\/th\/smileclub/);
});
