// เบี้ยที่ลดหย่อนภาษีได้: สัดส่วนมาจาก data/tax-deduct.json เพดานมาจาก data/tax-rules.json
// สุขภาพไม่เกินเพดานสุขภาพ ชีวิตรวมสุขภาพไม่เกินเพดานกลุ่ม สัญญาที่ไม่มีข้อมูลต้องไม่ถูกนับ
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const D = JSON.parse(readFileSync(new URL('../data/tax-deduct.json', import.meta.url), 'utf8'));
const RULES = JSON.parse(readFileSync(new URL('../data/tax-rules.json', import.meta.url), 'utf8'));
const i18n = JSON.parse(readFileSync(new URL('../data/i18n-en.json', import.meta.url), 'utf8'));

const cut = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return html.slice(i, j); };
const mod = cut('/* ---------- เบี้ยที่ใช้ลดหย่อนภาษีได้', 'function calcBuildTable(inp){');
class XHR { open(m, u){ this.u = u; } send(){ this.status = 200; this.responseText = JSON.stringify(D); } }
const sb = vm.createContext({
  XMLHttpRequest: XHR, DATA_VERSION: 't', console, TAX_RULES: RULES,
  fmt: n => Math.round(n).toLocaleString('en-US'), plannerEscapeHtml: x => String(x),
});
vm.runInContext(mod, sb);
const run = (fn, ...a) => vm.runInContext(fn, sb)(...a);
const caps = run('taxDeductCaps');

const T = (cols, rows, periods = 1) => ({cols, paymentInfo: {periods}, rows});
const base = o => Object.assign({mainPlan: '99_20', gender: 'm', occupationClass: '1', healthList: [], opdList: [],
  cancerPlan: '300k', paPlan: 'none'}, o);

test('สัดส่วนมะเร็งและ CI Perfect Care ตรงกับไฟล์ของบริษัท', () => {
  assert.equal(D.pctByAge.cancer.byPlan['300k'].m['18'], 82.8);       // ตัวอย่างในไฟล์ RCA012 ชาย 18 = 82.80%
  assert.equal(D.pctByAge.cancer.byPlan['2m'].f['70'], 76.47);
  assert.equal(Object.keys(D.pctByAge.cancer.byPlan['1m'].m).length, 53);   // อายุ 18-70
  assert.equal(Object.keys(D.pctByAge.cipc.bySex.f).length, 85);            // อายุ 0-84
  assert.deepEqual(D.pa.bands.find(b => b.from === 16).amounts, [1079.5, 1632.5, 2265, 4064, 5364, 8930, 13930]);
  assert.match(D.source, /Summary CI Health tax_Sent\.xlsx/);
});

test('เพดานอ่านจาก tax-rules.json และไม่ฝังตัวเลขในโค้ด', () => {
  assert.equal(caps.health, RULES.deductions.insuranceGroup.items.healthSelf.cap);
  assert.equal(caps.group, RULES.deductions.insuranceGroup.cap);
  assert.equal(caps.pension, RULES.deductions.retirementGroup.items.pensionInsurance.cap);
  for(const magic of ['100000', '25000', '200000', '100,000', '25,000']) assert.ok(!mod.includes(magic), `พบเลข ${magic} ในโค้ด`);
});

test('มะเร็งคิดตาม % ของอายุในปีนั้น · สุขภาพเต็มจำนวน · ชีวิตเต็มจำนวน', () => {
  const inp = base({healthList: [{type: 'dhl'}], cancerPlan: '300k'});
  const cols = [{key: 'main', label: '99/20'}, {key: 'health_0', label: 'DHL'}, {key: 'cancer', label: 'Cancer'}];
  const tax = run('taxDeductTable', inp, T(cols, [{age: 18, policyYear: 1, values: {main: 20000, health_0: 5000, cancer: 1000}}]), D, caps, null);
  const r = tax.rows[0];
  assert.equal(r.items.find(i => i.key === 'cancer').eligible, 828);
  assert.equal(r.health, 5828);
  assert.equal(r.life, 20000);
  assert.equal(r.total, 25828);
});

test('สุขภาพเกินเพดานถูกตัด และชีวิตใช้ได้เฉพาะที่เหลือในเพดานกลุ่ม', () => {
  const inp = base({healthList: [{type: 'ehp'}]});
  const cols = [{key: 'main', label: 'main'}, {key: 'health_0', label: 'Elite'}];
  const tax = run('taxDeductTable', inp, T(cols, [{age: 40, policyYear: 1, values: {main: 95000, health_0: 60000}}]), D, caps, null);
  const r = tax.rows[0];
  assert.equal(r.healthRaw, 60000);
  assert.equal(r.health, caps.health);
  assert.equal(r.life, caps.group - caps.health);
  assert.equal(r.total, caps.group);
});

test('Easy Protection 5/5 ลดหย่อนไม่ได้ · สัญญาโรคร้ายแรง/ชดเชย/TPD นับสุขภาพเต็ม · ภายในระยะเวลา 10 ปีขึ้นไปนับชีวิต', () => {
  const inp = base({mainPlan: 'easy_protection_5_5', termPlan: '15/5'});
  const cols = ['mci', 'hb', 'tpd', 'pure_cancer', 'happy_lady', 'diabetes', 'smart_silver', 'dcare_0', 'term']
    .map(key => ({key, label: key}));
  cols.unshift({key: 'main', label: 'EP 5/5'});
  const values = {main: 3000, mci: 4000, hb: 2000, tpd: 500, pure_cancer: 1000, happy_lady: 600, diabetes: 700, smart_silver: 800, dcare_0: 900, term: 5000};
  const r = run('taxDeductTable', inp, T(cols, [{age: 30, policyYear: 1, values}]), D, caps, null).rows[0];
  assert.equal(r.items.find(i => i.key === 'main').cat, 'none');
  assert.equal(r.healthRaw, 4000 + 2000 + 500 + 1000 + 600 + 700 + 800 + 900);
  assert.equal(r.life, 5000);
  assert.equal(r.noDataPaid, 0);
  for(const pl of ['10/5', '19/19']){
    const t = run('taxDeductTable', base({termPlan: pl}), T([{key: 'term', label: 'term'}], [{age: 30, policyYear: 1, values: {term: 1000}}]), D, caps, null).rows[0];
    assert.equal(t.life, 1000, pl);
  }
  // ต่ำกว่า 10 ปีไม่นับ (กันไว้ ถ้ามีแผนสั้นเพิ่มในอนาคต)
  const short = run('taxDeductTable', base({termPlan: '5/5'}), T([{key: 'term', label: 'term'}], [{age: 30, policyYear: 1, values: {term: 1000}}]), D, caps, null).rows[0];
  assert.equal(short.total, 0);
  // วัยเก๋า 99/10 ยังไม่มีสัดส่วน ต้องไม่นับ
  const wg = run('taxDeductTable', base({mainPlan: 'sabaijai_99_10'}), T([{key: 'main', label: 'WG'}], [{age: 60, policyYear: 1, values: {main: 30000}}]), D, caps, null);
  assert.equal(wg.rows[0].total, 0);
  assert.match(run('taxNotes', wg).join(' '), /ยังไม่นับรวม.*WG/);
});

test('PA ใช้จำนวนเงินส่วนค่ารักษาตามช่วงอายุ เฉพาะอาชีพขั้น 1-2', () => {
  const cols = [{key: 'pa', label: 'PA'}];
  const row = {age: 62, policyYear: 1, values: {pa: 2300}};
  const ok = run('taxDeductTable', base({paPlan: '2'}), T(cols, [row]), D, caps, null).rows[0];
  assert.equal(ok.health, 1932.5);
  const occ3 = run('taxDeductTable', base({paPlan: '2', occupationClass: '3'}), T(cols, [row]), D, caps, null).rows[0];
  assert.equal(occ3.health, 0);
});

test('CI Perfect Care คิดตามงวดชำระทั้งปี', () => {
  const cols = [{key: 'cipc', label: 'CIPC'}];
  const pct = D.pctByAge.cipc.bySex.f['35'];
  const tax = run('taxDeductTable', base({gender: 'f'}), T(cols, [{age: 35, policyYear: 1, values: {cipc: 1000}}], 12), D, caps, null);
  assert.equal(tax.rows[0].health, Math.round(12000 * pct) / 100);
});

test('แบบบำนาญใช้สิทธิหมวดชีวิตที่เหลือก่อน ส่วนเกินไปหมวดบำนาญ · แฮปปี้ รีไทร์ 60 เป็นชีวิต', () => {
  const cols = [{key: 'main', label: 'บำนาญ'}];
  const row = {age: 40, policyYear: 1, values: {main: 150000}};
  const p = run('taxDeductTable', base({mainPlan: 'pension'}), T(cols, [row]), D, caps, 'mt_8560_g15');
  assert.ok(p.hasPension);
  assert.equal(p.rows[0].life, caps.life);
  assert.equal(p.rows[0].pension, 150000 - caps.life);
  const h = run('taxDeductTable', base({mainPlan: 'pension'}), T(cols, [row]), D, caps, 'mt_happy_retire_60');
  assert.equal(h.rows[0].pension, 0);
  assert.equal(h.rows[0].life, caps.life);
});

test('เชื่อมกับตารางเบี้ย Excel PDF และหน้าเปรียบเทียบ', () => {
  const render = cut('function renderAll(){', '\n}\n');
  assert.match(render, /const tax = calcTaxFor\(inp, T\);/);
  assert.match(render, /taxTableHeaders\(tax\)/);
  assert.match(render, /taxTableCells\(tax, i\)/);
  // สรุปภาษีอยู่ใต้กรอบตารางเบี้ย (นอกกรอบเลื่อน) และพับรายละเอียดรายสัญญาไว้
  assert.match(render, /taxSummaryHtml\(tax, \{compact: true\}\)/);
  assert.doesNotMatch(render, /\$\{tax \? taxSummaryHtml\(tax\) : ''\}<table>/);
  assert.match(html, /<div class="table-wrap" id="tableWrap">[\s\S]{0,200}?<\/div>\n    <div id="taxSummary"><\/div>/);
  assert.match(cut('function taxSummaryHtml(', '\n}\n'), /<details class="tax-more">/);
  assert.match(cut('async function exportPremiumTableExcel(){', '\n}\n'), /taxNotes\(tax\)/);
  assert.match(cut('function exportPremiumTablePdf(){', '\n}\n'), /taxSummaryHtml\(lastCalcTax\)/);
  assert.match(cut('function pkgComputeAll(){', '\n}\n'), /calcTaxFor\(inp, T\)/);
  assert.match(html, /\$\{typeof taxPlanSection === 'function' \? taxPlanSection\(id\) : ''\}/);
});

test('ข้อความภาษีมีคำแปลอังกฤษ', () => {
  const need = ['ลดหย่อนได้ หมวดชีวิต', 'รวมเบี้ยที่ลดหย่อนได้/ปี', 'ลดหย่อนภาษีได้เท่าไร', 'รวมเบี้ยที่ลดหย่อนภาษีได้ ปีแรก', 'ลดหย่อนภาษีได้/ปี'];
  for(const k of need) assert.ok(i18n.dict[k], `ขาดคำแปล: ${k}`);
});
