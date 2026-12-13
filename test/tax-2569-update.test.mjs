// อัปเดตหน้าวางแผนภาษี ธ.ค. 2569: ประกันสังคม 10,500 · มาตรการพิเศษปี 2569 · ภาษีวิธีที่ 2
// เครดิตภาษีเงินปันผล · ภาษีหัก ณ ที่จ่าย/ภ.ง.ด.94 · ลองวางแผนก่อน-หลัง · disclaimer
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const RULES = JSON.parse(readFileSync(new URL('../data/tax-rules.json', import.meta.url), 'utf8'));
function grab(sig){
  const i = html.indexOf(sig); assert.notEqual(i, -1, sig);
  let d = 0, st = false;
  for(let j = i; j < html.length; j++){
    if(html[j] === '{'){ d++; st = true; } else if(html[j] === '}'){ d--; if(st && d === 0) return html.slice(i, j + 1); }
  }
}
const sb = vm.createContext({});
vm.runInContext(['taxExpenseFor','taxIncomeSummary','taxDeductions','taxDonation','taxOf','taxCompute',
  'taxPlanOptions','taxHeadroom','taxEfficientCeiling','taxAllocate','taxPackages']
  .map(n => grab('function ' + n + '(')).join('\n'), sb);
const C = (n, ...a) => vm.runInContext(n, sb)(...a);
const line = (r, kw) => r.deductions.lines.find(l => l.label.includes(kw));

test('ประกันสังคมปี 2569 เพดาน 10,500 (875 × 12)', () => {
  const r = C('taxCompute', {income:{s40_1:{amount:600000}}, deductions:{socialSecurity:20000}}, RULES);
  assert.equal(line(r, 'ประกันสังคม').amount, 10500);
  assert.match(RULES.deductions.others.socialSecurity.note, /17,500/);
});

test('มาตรการพิเศษปี 2569 มีครบห้ารายการ เพดานถูก และไม่นับรวมเพดานกลุ่มอื่น', () => {
  const it = RULES.deductions.special2569.items;
  assert.deepEqual(Object.fromEntries(Object.entries(it).map(([k, v]) => [k, v.cap])),
    {thaiEsgxFromLtf:50000, solarRooftop:200000, artPurchase:100000, floodHome:100000, floodCar:30000});
  const d = {thaiEsgxFromLtf:90000, solarRooftop:250000, artPurchase:150000, floodHome:120000, floodCar:40000, thaiEsg:300000};
  const r = C('taxCompute', {income:{s40_1:{amount:3000000}}, deductions:d}, RULES);
  assert.equal(line(r, 'Solar').amount, 200000);
  assert.equal(line(r, 'งานศิลปะ').amount, 100000);
  assert.equal(line(r, 'ค่าซ่อมบ้าน').amount, 100000);
  assert.equal(line(r, 'ค่าซ่อมรถ').amount, 30000);
  assert.equal(line(r, 'สับเปลี่ยนจาก LTF').amount, 50000);
  // Thai ESG ปกติยังได้เต็ม 300,000 เพราะส่วน LTF แยกเพดาน
  assert.equal(r.deductions.groups.find(g => g.id === 'thaiEsg').used, 300000);
  for (const k of ['solarRooftop', 'flood2569', 'artPurchase', 'thaiEsgxFromLtf', 'method2', 'dividendCredit'])
    assert.ok(RULES.sources[k], 'ต้องมีแหล่งอ้างอิงของ ' + k);
});

test('ภาษีวิธีที่ 2: เงินได้ไม่ใช่เงินเดือนเกินเกณฑ์ และวิธีปกติต่ำกว่า ต้องเสียตามวิธีที่ 2', () => {
  // หมอคลินิก 40(6) 2 ล้าน หักเหมา 60% และลดหย่อนเยอะ วิธีปกติเหลือน้อย
  const inp = {income:{s40_6:{amount:2000000, option:'medical'}},
    deductions:{life:100000, pensionInsurance:200000, rmf:300000, thaiEsg:300000}};
  const r = C('taxCompute', inp, RULES);
  assert.equal(r.method2Tax, 10000);                  // 2,000,000 × 0.5%
  assert.ok(r.tax1 < 10000);
  assert.equal(r.tax, 10000);
  assert.equal(r.usedMethod2, true);
  // ไม่ถึง 120,000 หรือคิดได้ไม่เกิน 5,000 ได้รับยกเว้น
  assert.equal(C('taxCompute', {income:{s40_8:{amount:900000}}, deductions:{}}, RULES).method2Tax, 0);
  assert.equal(C('taxCompute', {income:{s40_1:{amount:5000000}}, deductions:{}}, RULES).method2Tax, 0);
  // วิธีที่ 2 เป็นพื้น ระบบต้องไม่เสนอแพ็กเกจลดหย่อนที่ไม่ช่วยอะไร
  const h = C('taxHeadroom', inp, r, RULES);
  assert.deepEqual(Array.from(C('taxPackages', r, h, RULES, null)), []);
});

test('เงินปันผล: คิดทั้งสองแบบ เลือกแบบที่จ่ายน้อยกว่า ตัวเลขตรงกับเครดิต 20/80', () => {
  const income = {s40_1:{amount:1260000}, s40_2:{amount:200000}, s40_3:{amount:40000},
    s40_5:{amount:180000, option:'building'}, s40_8:{amount:300000, option:'rate60'}};
  const r = C('taxCompute', {income, dividend:{amount:60000, rateId:'r20', mode:'auto'}, deductions:{}}, RULES);
  assert.equal(r.dividend.credit, 15000);             // 60,000 × 20/80
  assert.equal(r.dividend.wht, 6000);
  assert.equal(Math.round(r.dividend.burdenExc - r.dividend.burdenInc), 2250);
  assert.equal(r.dividend.mode, 'include');
  assert.equal(r.income.gross, 1980000 + 75000);       // ปันผลรวมเครดิต
  // บังคับไม่นำมารวม ภาระทั้งปีต้องเท่ากับภาษีปกติ + 10% ที่ถูกหัก
  const x = C('taxCompute', {income, dividend:{amount:60000, rateId:'r20', mode:'exclude'}, deductions:{}}, RULES);
  assert.equal(x.burden, x.tax + 6000);
  assert.equal(x.income.gross, 1980000);
  // ปันผลจากกิจการที่ได้รับยกเว้น ไม่มีเครดิต
  assert.equal(C('taxCompute', {income, dividend:{amount:60000, rateId:'r0'}, deductions:{}}, RULES).dividend.credit, 0);
});

test('ภาษีหัก ณ ที่จ่ายและ ภ.ง.ด.94 ต้องหักออกจนรู้ว่าจ่ายเพิ่มหรือได้คืน', () => {
  const r = C('taxCompute', {income:{s40_1:{amount:600000, wht:20000}, s40_8:{amount:200000, wht:5000}},
    pnd94: 3000, deductions:{}}, RULES);
  assert.equal(r.withheld, 25000);
  assert.equal(r.credits, 28000);
  assert.equal(r.payable, r.tax - 28000);
  const back = C('taxCompute', {income:{s40_1:{amount:400000, wht:30000}}, deductions:{}}, RULES);
  assert.ok(back.payable < 0, 'ถูกหักไว้เกินต้องได้คืน');
});

test('หน้าเว็บมีส่วนลองวางแผน ปุ่มลัด ข้อมูลตัวอย่าง กล่องติดต่อ และ disclaimer ใหม่', () => {
  for (const s of ['function renderTaxTry(', 'function taxTryFill(', 'function renderTaxTryOut(',
    'function taxFillSample(', 'function taxClear(', 'function renderTaxPaidForm(',
    "taxTryFill('full')", "taxTryFill('next')", 'ลองใส่ข้อมูลตัวอย่าง',
    'ไม่มีผลผูกพันทางกฎหมาย', 'ไม่ได้ส่งไปเก็บที่ใด', 'https://line.me/R/ti/p/@doctorguginsurance',
    'body:has(#page-tax.active) .foot-note', 'ดูตารางคำนวณภาษีตามขั้นบันได'])
    assert.ok(html.includes(s), 'ไม่พบ ' + s);
  // หน้าภาษีต้องไม่ฝังตัวเลขมาตรการใหม่ในโค้ด
  const eng = grab('function taxCompute(') + grab('function taxDeductions(');
  for (const magic of ['200000', '10500', '0.005', '120000'])
    assert.ok(!eng.includes(magic), 'พบเลข ' + magic + ' ฝังในโค้ด');
});

test('หน้าภาษีส่งก้อนลดหย่อนไปผู้ช่วยเลือกแบบประกันจริง ไม่เลือกแบบเอง', () => {
  const fn = grab('function taxProductButtons(');
  const c = vm.createContext({}); vm.runInContext(fn, c);
  const B = (id, a) => vm.runInContext('taxProductButtons', c)(id, a);
  // ก้อนประกันชีวิตและสุขภาพต้องถามก่อนว่ามีประกันสุขภาพหรือยัง และมีทางไปทั้งสองผู้ช่วย
  const ins = B('insurance', 60000);
  assert.match(ins, /มีประกันสุขภาพที่วงเงินพอแล้วหรือยัง/);
  assert.match(ins, /taxToHealthAdvisor\(60000\)/);
  assert.match(ins, /taxToLifeAdvisor\(60000\)/);
  assert.match(B('pensionInsurance', 114500), /taxToPensionAdvisor\(114500\)/);
  // กองทุนไม่ใช่ผลิตภัณฑ์ประกัน และยอดศูนย์ไม่ต้องมีปุ่ม
  assert.equal(B('rmf', 100000), '');
  assert.equal(B('insurance', 0), '');
  // ผู้ช่วยประกันบำนาญรับงบและฐานภาษีจากหน้าภาษี
  assert.match(grab('function taxToPensionAdvisor('), /openPensionAdvisorWith\(\{mode: 'budget', budget: Math\.round\(amount\)/);
  assert.match(grab('function taxToHealthAdvisor('), /getElementById\('ai_budget'\)/);
  assert.match(grab('function taxToLifeAdvisor('), /lifeAdvisorState\.budget = Math\.round\(amount\)/);
  // แพ็กเกจตามงบส่งรหัสช่องลดหย่อนมาด้วย ปุ่มจะได้รู้ว่าก้อนไหนเป็นอะไร
  assert.match(grab('function taxAllocate('), /out\.push\(\{id: x\.id,/);
});
