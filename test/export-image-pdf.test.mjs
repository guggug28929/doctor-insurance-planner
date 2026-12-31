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

/* PDF มือถือข้อความตกกรอบ (31/12/2569)
   1) html2canvas จัดหน้าใหม่ในสำเนาที่กว้างเท่ากรอบ (760/1080px) แต่หน้าเว็บบนมือถือกว้าง 390px
      กฎ @media จอเล็กจึงทำงานต่างกัน ความสูงย่อหน้าต่างกันได้เป็นร้อย px
      ถ้าวัดจุดตัดหน้าจากหน้าเว็บ บรรทัดจะโดนตัดครึ่งตกขอบกระดาษ ต้องวัดจากสำเนา
   2) กรอบ PDF ห้ามบังคับตาราง 9pt ทับขนาดที่วัดให้พอดีกระดาษแล้ว ไม่งั้นคอลัมน์ด้านขวาตกขอบ */
test('PDF มือถือ: จุดตัดหน้ามาจากสำเนาที่ html2canvas วาดจริง ไม่ใช่หน้าเว็บ', async () => {
  const src = cut('function dgPageSlices(', '\n}\n') + '\n}\n' + cut('async function dgCapturePages(', '\n}\n') + '\n}';
  const mkBox = (rowH, n) => {
    const rows = Array.from({length: n}, (_, i) => ({top: i * rowH, bottom: (i + 1) * rowH}));
    return {
      scrollWidth: 760, scrollHeight: rowH * n,
      getBoundingClientRect: () => ({top: 0}),
      querySelectorAll: () => rows.map(r => ({tagName: 'TR', getBoundingClientRect: () => ({top: r.top, bottom: r.bottom, height: rowH}), nextElementSibling: null})),
    };
  };
  const main = mkBox(30, 100);   // หน้าเว็บ (กฎจอเล็ก) แถวละ 30px
  const clone = mkBox(33, 100);  // สำเนาที่ html2canvas วาด แถวละ 33px
  const calls = [], draws = [];
  const sb = {
    DG_MAX_CANVAS_AREA: 15e6, box: main, calls, draws,
    getComputedStyle: () => ({breakBefore: 'auto', breakAfter: 'auto'}),
    document: {createElement: () => ({width: 0, height: 0, getContext: () => ({fillRect(){}, drawImage: (...a) => draws.push(a)})})},
    dgCapture: async (box, opt) => {
      calls.push({y: opt.y, height: opt.height, onclone: !!opt.onclone});
      if(opt.onclone) opt.onclone({querySelector: () => clone}, clone);
      return {width: 760 * opt.scale, height: Math.round(opt.height * opt.scale)};
    },
  };
  vm.createContext(sb);
  vm.runInContext(src + '\nthis.run = () => dgCapturePages(box, 1000);', sb);
  const pages = await sb.run();
  assert.ok(calls[0].onclone, 'ครั้งแรกต้องวัดจุดตัดหน้าในสำเนา');
  const k = sb.calls.length && draws.length ? pages[0].height / 990 : 0;
  assert.ok(k > 0);
  let total = 0;
  for(const p of pages){
    const h = Math.round(p.height / k);
    assert.equal(h % 33, 0, 'ตัดที่ท้ายแถวของสำเนา ไม่ตัดกลางบรรทัด');
    assert.ok(h <= 1000);
    total += h;
  }
  assert.equal(total, 3300, 'เก็บครบถึงท้ายสำเนา แม้สำเนาสูงกว่าหน้าเว็บ');
  // ต้นหน้าของแต่ละหน้าต้องตรงกับท้ายแถวของสำเนา
  for(const d of draws) assert.equal(Math.round(d[2] / k) % 33, 0);
});

test('PDF มือถือ: ส่ง onclone ไปให้ html2canvas และหัวข้อไม่ค้างท้ายหน้า', () => {
  assert.match(cut('async function dgCapture(', '\n}\n'), /onclone: opt\.onclone/);
  const src = cut('function dgPageSlices(', '\n}\n') + '\n}';
  const els = [];
  for(let i = 0; i < 20; i++) els.push({tagName: 'P', top: i * 40, bottom: i * 40 + 40});
  els.push({tagName: 'H3', top: 640, bottom: 680});   // หัวข้อตรงช่วงท้ายหน้า
  for(let i = 0; i < 10; i++) els.push({tagName: 'P', top: 680 + i * 40, bottom: 720 + i * 40});
  const sb = {
    getComputedStyle: () => ({breakBefore: 'auto', breakAfter: 'auto'}),
    box: {scrollHeight: 1080, getBoundingClientRect: () => ({top: 0}),
      querySelectorAll: () => els.filter(e => e.tagName !== 'P' || e.top < 640 || e.top >= 680)
        .map(e => ({tagName: e.tagName, getBoundingClientRect: () => ({top: e.top, bottom: e.bottom, height: 40}), nextElementSibling: null}))},
  };
  vm.createContext(sb);
  vm.runInContext(src + '\nthis.out = dgPageSlices(box, 690);', sb);
  assert.equal(sb.out[0][1], 640, 'ตัดก่อนหัวข้อ ไม่ใช่หลังหัวข้อ');
});

test('PDF มือถือ: ตารางใช้ขนาดอักษรที่วัดให้พอดีกระดาษ ไม่โดนบังคับ 9pt', () => {
  const force = html.indexOf('.dg-stage .print-doc table{--print-font:9pt;}');
  const keep = html.indexOf('.dg-stage-pdf .print-doc[data-fit-pt] table{--print-font:inherit;}');
  assert.ok(force > 0 && keep > force, 'กฎคงขนาดที่วัดแล้วต้องอยู่หลังกฎ 9pt');
  // dgFitPrintTable ต้องติด data-fit-pt ให้ตารางที่วัดแล้ว
  assert.match(cut('function dgFitPrintTable(', '\n}\n'), /doc\.dataset\.fitPt = /);
});
