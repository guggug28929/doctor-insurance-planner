import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

/* เกณฑ์วงเงินสูงสุดของ HB บนหน้าแผน

   เดิมหน้าแผนบอกแค่ประโยคว่า "ต้องมีทุนสัญญาหลักขั้นต่ำตามวงเงินที่เลือก"
   ลูกค้าอ่านแล้วยังตอบไม่ได้ว่าตัวเองทำได้เท่าไร ต้องทักมาถามทุกราย
   ตอนนี้มีตารางเต็มบนหน้าแผน โดยอ่านจาก HB_TIERS ชุดเดียวกับที่เครื่องคำนวณใช้ตรวจ
   ถ้าวันหนึ่งมีคนไปพิมพ์ตัวเลขซ้ำไว้ในหน้าแผน เทสต์ชุดนี้จะจับได้ */

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function slice(from, to){
  const i = html.indexOf(from);
  assert.notEqual(i, -1, `ไม่พบจุดเริ่ม ${from}`);
  const j = html.indexOf(to, i);
  assert.notEqual(j, -1, `ไม่พบจุดจบ ${to}`);
  return html.slice(i, j);
}

const ctx = vm.createContext({});
// ตัดแค่ตัวตาราง อย่าเผลอลากโค้ดส่วนอื่นเข้ามารันใน vm ด้วย
vm.runInContext(slice('const HB_TIERS = [', '\n];') + '\n];\nglobalThis.T = HB_TIERS;', ctx);
const TIERS = ctx.T;

test('ตารางเกณฑ์ต้องอยู่บนหน้าแผน HB จริง', () => {
  assert.match(html, /function hbLimitSection\(\)\{/);
  assert.match(html, /detailSections: \(\) => hbLimitSection\(\)/);
  const sec = slice('function hbLimitSection()', '\n}\n');
  // สามด่านต้องอยู่ครบ ถ้าขาดด่านใดด่านหนึ่ง ลูกค้าจะคำนวณเองแล้วได้คำตอบสูงเกินจริง
  for(const s of ['รายได้ต่อปี ÷ 360', 'มีประกันสุขภาพเหมาจ่ายคู่กันไหม', 'ทุนประกันชีวิตของสัญญาหลัก'])
    assert.ok(sec.includes(s), `ขาดด่าน ${s}`);
  assert.ok(sec.includes('ต้องผ่าน<b>ครบทุกข้อ</b>'), 'ต้องบอกว่าใช้ตัวที่ต่ำที่สุด ไม่ใช่ตัวที่สูงที่สุด');
});

test('ตัวเลขในตารางต้องอ่านจาก HB_TIERS ไม่ใช่พิมพ์ค้างไว้', () => {
  const sec = slice('function hbLimitSection()', '\n}\n');
  assert.match(sec, /HB_TIERS\.map\(t =>/);
  assert.match(sec, /fmt\(t\.ipdMin\)/);
  assert.match(sec, /t\.noIpdMin === null \?/);
  /* ห้ามมีตัวเลขเพดานพิมพ์ค้าง ยกเว้นตัวอย่างที่อ้างอิงค่าจากตารางอยู่แล้ว
     ตรวจเฉพาะรูปแบบตัวเลขที่มีคอมมา ซึ่งเป็นรูปแบบที่คนมักพิมพ์มือ */
  assert.ok(!/[0-9]{1,3},[0-9]{3}/.test(sec.replace(/1,440,000|720,000|1,800,000/g, '')),
    'มีตัวเลขเพดานพิมพ์ค้างในหัวข้อนี้ ต้องอ่านจาก HB_TIERS ที่เดียว');
});

test('เกณฑ์ในตารางต้องตรงกับที่เครื่องคำนวณใช้ตรวจ', () => {
  // ค่าที่หน้าแผนแสดงกับค่าที่ใช้เตือนตอนคิดเบี้ย ต้องมาจากตัวเดียวกันเสมอ
  assert.ok(TIERS.length >= 8, 'ระดับวงเงินหายไปผิดปกติ');
  assert.equal(TIERS[0].amt, 1000);
  assert.equal(TIERS[TIERS.length-1].amt, 8000);
  const noIpdMax = TIERS.filter(t => t.noIpdMin !== null).slice(-1)[0];
  assert.equal(noIpdMax.amt, 5000, 'เพดานกรณีไม่มีสุขภาพเหมาจ่ายต้องเป็น 5,000 บาทต่อวัน');
  // ทุนขั้นต่ำต้องไม่ลดลงเมื่อวงเงินสูงขึ้น ทั้งสองกรณี
  let prevIpd = 0, prevNo = 0;
  for(const t of TIERS){
    assert.ok(t.ipdMin >= prevIpd, `ทุนขั้นต่ำกรณีมีสุขภาพลดลงที่วงเงิน ${t.amt}`);
    prevIpd = t.ipdMin;
    if(t.noIpdMin !== null){
      assert.ok(t.noIpdMin >= prevNo, `ทุนขั้นต่ำกรณีไม่มีสุขภาพลดลงที่วงเงิน ${t.amt}`);
      prevNo = t.noIpdMin;
    }
  }
  // กรณีมีสุขภาพเหมาจ่ายต้องผ่อนกว่าหรือเท่ากับกรณีไม่มีเสมอ ไม่งั้นข้อความบนหน้าแผนจะกลับด้าน
  for(const t of TIERS)
    if(t.noIpdMin !== null) assert.ok(t.ipdMin <= t.noIpdMin, `วงเงิน ${t.amt} เกณฑ์กลับด้าน`);
});

test('ตารางเบี้ยต้องมีครบทุกวงเงินที่บริษัทรับ ไม่ใช่แค่ต่อ 1,000 บาท', () => {
  /* เดิมหน้าแผนให้อัตราต่อวงเงิน 1,000 บาทต่อวันอย่างเดียว
     คนที่อยากได้วันละ 3,000 ต้องคูณเองในหัว ซึ่งไม่มีใครทำ และคนที่คูณก็ถามซ้ำว่าคิดถูกไหม */
  assert.match(html, /rateTable: \(freq='annual'\) => hbRateTableBlock\(freq\)/);
  const sec = slice('function hbRateTableBlock(', 'function hbLimitSection()');
  // ทุกช่องต้องคิดจาก hbPremium ตัวเดียวกับเครื่องคำนวณ ห้ามพิมพ์ตัวเลขเบี้ยไว้
  assert.ok(sec.includes('hbPremium(t.amt, age, freq)'), 'ต้องคิดเบี้ยจาก hbPremium');
  assert.ok(sec.includes('HB_TIERS.filter'), 'ต้องอ่านรายการวงเงินจาก HB_TIERS');
  assert.ok(!/[0-9]{1,3},[0-9]{3}/.test(sec), 'มีตัวเลขพิมพ์ค้างในตารางเบี้ย HB');
  // ช่วงอายุที่รับทำต้องครบ
  assert.ok(sec.includes('age=16') && sec.includes('age<=64'), 'ช่วงอายุที่รับทำเปลี่ยนไป');
});

test('วงเงินที่ต้องมีสุขภาพเหมาจ่ายแนบ ต้องแยกสีและมีหมายเหตุ', () => {
  const sec = slice('function hbRateTableBlock(', 'function hbLimitSection()');
  assert.ok(sec.includes("t.noIpdMin===null?' class=\"hb-high\"'"), 'ช่องวงเงินสูงต้องได้คลาสแยกสี');
  assert.ok(sec.includes('ต้องมีสุขภาพเหมาจ่าย (IPD) แนบอยู่'), 'หัวตารางต้องบอกเงื่อนไขของกลุ่มวงเงินสูง');
  assert.ok(sec.includes('เลือกได้แม้ไม่มีสุขภาพเหมาจ่าย'), 'หัวตารางต้องแยกสองกลุ่มให้ชัด');
  assert.ok(/รายได้ต่อปี ÷ 360/.test(sec), 'หมายเหตุต้องเตือนว่ายังต้องผ่านเกณฑ์รายได้ด้วย');
  // สีต้องมาจากตัวแปรธีม ไม่ใช่สีลอย ๆ
  assert.match(html, /\.hb-rate-table th\.hb-high\{background:var\(--gold/);
});

test('เครื่องคำนวณต้องยังเตือนครบทั้งสามด่าน', () => {
  assert.match(html, /const maxByIncome = Math\.floor\(inp\.hbIncome\/360\);/);
  assert.match(html, /ต้องแนบประกันสุขภาพเหมาจ่าย \(IPD\) ด้วย/);
  assert.match(html, /ต้องมีทุนประกันชีวิตสัญญาหลักอย่างน้อย/);
});

/* HB ต่ออายุได้ถึงอายุ 64 ปี คุ้มครองถึงอายุ 65 ปี (โบรชัวร์ HB หมายเหตุ 3)
   เดิมตารางเบี้ยในหน้าคำนวณ/ไฟล์ export ลากเบี้ย HB ไปจนอายุ 98 ทำให้เบี้ยรวมและเบี้ยสะสมสูงเกินจริง */
test('HB: เบี้ยคงที่ตามอายุแรกเข้า และหยุดหลังอายุ 64 ปี (คุ้มครองถึง 65)', () => {
  const RATES = JSON.parse(readFileSync(new URL('../data/premium-rates.json', import.meta.url), 'utf8'));
  assert.equal(RATES.hb.renew_to_age, 64);
  assert.equal(RATES.hb.coverage_to_age, 65);
  const c = vm.createContext({RATES, rateAtStart: (arr, age, start) => { const i = age - start; return Array.isArray(arr) && i >= 0 && i < arr.length && arr[i] != null ? Number(arr[i]) : null; }});
  vm.runInContext(slice('function hbPremium(amount, age, freq){', '\n/* ทุพพลภาพ') , c);
  const at = (age, freq = 'annual') => vm.runInContext(`hbPremiumAtAge(1000, 40, ${age}, '${freq}')`, c);
  assert.equal(at(40), 1800);
  assert.equal(at(64), 1800, 'อายุ 64 ยังต่ออายุได้ เบี้ยเท่าอายุแรกเข้า');
  assert.equal(at(65), null, 'อายุ 65 ขึ้นไปไม่มีเบี้ย HB');
  assert.equal(at(80), null);
  assert.equal(at(64, 'monthly'), 162);
  assert.equal(at(65, 'monthly'), null);
  // ตารางเบี้ยและตัวตรวจงวด/อาชีพต้องใช้ตัวที่หยุดตามอายุ
  const build = slice('function calcBuildTable(inp){', '\n  const issues = validateInputs(inp);');
  assert.match(build, /row\.values\.hb = hbPremiumAtAge\(inp\.hbAmount, entryAge, age, freq\)/);
  assert.doesNotMatch(build, /row\.values\.hb = hbPremium\(/);
  assert.match(html, /if\(colKey === 'hb'\) return inp\.useHb \? hbPremiumAtAge\(inp\.hbAmount, inp\.entryAge, age, 'annual'\) : null;/);
  // หน้าแผนบอกอายุต่ออายุ/คุ้มครองให้ลูกค้าเห็น
  assert.ok(html.includes('อายุรับประกัน 16 – 64 ปี ต่ออายุได้ปีต่อปีถึงอายุ 64 ปี คุ้มครองถึงอายุ 65 ปี หรือจนกว่ากรมธรรม์หลักสิ้นผลบังคับ'));
});
