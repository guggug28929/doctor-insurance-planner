// ดาวน์โหลดรูป (รูปเดียว) และ PDF บนมือถือ: มือถือห้ามพึ่ง window.print อย่างเดียว
// เพราะเบราว์เซอร์ใน LINE / Facebook / Instagram กดพิมพ์แล้วเงียบ
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const i18n = JSON.parse(readFileSync(new URL('../data/i18n-en.json', import.meta.url), 'utf8'));
const cut = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return html.slice(i, j); };

test('ปุ่มดาวน์โหลดรูปอยู่ทั้งหน้าคำนวณเบี้ยและหน้าเปรียบเทียบแผน', () => {
  assert.match(html, /onclick="exportPremiumTableImage\(\)">ดาวน์โหลดรูป<\/button>/);
  assert.match(html, /onclick="pkgExportImage\(\)"\$\{ok\.length \? '' : ' disabled'\}>ดาวน์โหลดรูป<\/button>/);
});

test('มือถือสร้างไฟล์ PDF จริงก่อนถึง window.print ทั้งสองหน้า', () => {
  for(const fn of ['function exportPremiumTablePdf(){', 'function pkgExportPdf(){']){
    const body = cut(fn, '\n}\n');
    const i = body.indexOf('if(dgUseFilePdf()){'), j = body.indexOf('window.print()');
    assert.ok(i > 0 && j > i, `${fn} ต้องเช็กมือถือก่อนเรียก window.print`);
    assert.match(body.slice(i, j), /dgPdfFromBlocks\(/);
  }
});

test('ไลบรารีโหลดเฉพาะตอนกด และแชร์/บันทึกต้องเกิดจากการแตะของผู้ใช้', () => {
  const mod = cut('/* ---------- ดาวน์โหลดรูป และ PDF บนมือถือ', '/* ย่อขนาดอักษรจนตารางกว้างพอดีพื้นที่พิมพ์จริง');
  assert.match(mod, /cdnjs\.cloudflare\.com\/ajax\/libs\/html2canvas\//);
  assert.match(mod, /cdnjs\.cloudflare\.com\/ajax\/libs\/jspdf\//);
  assert.doesNotMatch(html.slice(0, html.indexOf('<body')), /html2canvas|jspdf/, 'ห้ามโหลดไลบรารีตอนเปิดหน้า');
  // navigator.share เรียกในปุ่มของหน้าต่างเท่านั้น ไม่เรียกต่อจากงานที่รอนาน
  const offer = cut('function dgOfferFile(', '\n}\n');
  assert.match(offer, /sh\.onclick = async \(\) => \{\s*try \{ await navigator\.share/);
  assert.match(mod, /DG_MAX_CANVAS_AREA = 15e6/);
});

test('ตัดหน้า PDF ที่ท้ายแถว ไม่ตัดกลางแถว และขึ้นหน้าใหม่ตามที่ CSS กำหนด', () => {
  const src = cut('function dgPageSlices(', '\n}\n') + '\n}';
  const sb = {};
  vm.createContext(sb);
  // จำลองกรอบสูง 2500px มีแถวทุก 30px และมีจุดขึ้นหน้าใหม่ที่ 1500
  const rows = Array.from({length: 80}, (_, i) => ({top: i * 30, bottom: i * 30 + 30, before: i === 50}));
  sb.getComputedStyle = el => ({breakBefore: el.before ? 'page' : 'auto', breakAfter: 'auto'});
  sb.box = {
    scrollHeight: 2400,
    getBoundingClientRect: () => ({top: 0}),
    querySelectorAll: () => rows.map(r => ({getBoundingClientRect: () => ({top: r.top, bottom: r.bottom, height: 30}), before: r.before, nextElementSibling: null})),
  };
  vm.runInContext(src + '\nthis.out = dgPageSlices(box, 700);', sb);
  const out = sb.out;
  for(const [a, b] of out){
    assert.ok(b - a <= 700, 'สูงไม่เกินหน้ากระดาษ');
    assert.equal(b % 30, 0, 'ตัดที่ท้ายแถวพอดี');
  }
  assert.ok(out.some(([a]) => a === 1500), 'ต้องขึ้นหน้าใหม่ตรงจุดที่ CSS บังคับ');
  assert.equal(out[out.length - 1][1], 2400);
});

test('ข้อความใหม่มีคำแปลอังกฤษ', () => {
  for(const k of ['ดาวน์โหลดรูป', 'รูปพร้อมแล้ว', 'ไฟล์ PDF พร้อมแล้ว', 'บันทึกรูป / แชร์', 'เปิดไฟล์',
    'กำลังสร้างไฟล์ PDF รอสักครู่', 'กำลังสร้างรูป รอสักครู่'])
    assert.ok(i18n.dict[k], `ขาดคำแปล: ${k}`);
});

test('รูปหน้าเปรียบเทียบ: เบี้ยอายุปัจจุบันและทุก 5 ปี ถึงอายุ 80 เท่านั้น', () => {
  assert.match(html, /const PKG_SHOT_MAX_AGE = 80;/);
  assert.match(cut('function pkgExportImage(){', '\n}\n'), /pkgSummaryTable\(results, \{maxAge: PKG_SHOT_MAX_AGE\}\)/);
  assert.match(cut('function pkgSummaryTable(', '\n}\n'), /Math\.min\(Math\.max\(\.\.\.ok\.map\(r => r\.T\.endAge\)\), opts\.maxAge \|\| Infinity\)/);
});
