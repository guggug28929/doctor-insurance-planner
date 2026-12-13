// หน้ารีวิวกรมธรรม์: ไฟ 5 ดวงต้องมาจากเกณฑ์ใน data/review-rules.json เท่านั้น
// ค่าที่ว่างคือ "ไม่รู้" ต่างจาก 0 ที่แปลว่า "ไม่มี" และมูลค่าเวนคืนต้องมาจากตัวเลขที่กรอก ไม่ได้คำนวณเอง
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const rulesTxt = readFileSync(new URL('../data/review-rules.json', import.meta.url), 'utf8');
const R = JSON.parse(rulesTxt);
const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const og = readFileSync(new URL('../lib/og-pages.js', import.meta.url), 'utf8');

const cut = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return html.slice(i, j); };
const reviewSrc = cut('/* ---------- หน้ารีวิวกรมธรรม์', '/* ---------- หน้าค้นหาโรงพยาบาลคู่สัญญา');
class XHR { open(){} send(){ this.status = 200; this.responseText = rulesTxt; } }
const sb = vm.createContext({ XMLHttpRequest: XHR, DATA_VERSION: 't', currentBEYear: () => 2569, console });
vm.runInContext(cut('/* ---------- หน้าวางแผนเกษียณ', '/* ---------- หน้าค้นหาโรงพยาบาลคู่สัญญา'), sb);
const base = () => JSON.parse(JSON.stringify(vm.runInContext('REVIEW_DEFAULT', sb)));
const C = s => vm.runInContext('reviewCompute', sb)(s, R);
const area = (s, id) => C(s).areas.find(a => a.id === id);
const newPolicy = () => vm.runInContext('reviewNewPolicy()', sb);

test('มีหน้า เมนู เส้นทาง และ og ของหน้ารีวิว', () => {
  assert.match(html, /<button data-page="review">รีวิวประกันที่มี<\/button>/);
  assert.match(html, /review: '\/policy-review'/);
  assert.match(html, /<div id="page-review" class="page">/);
  assert.match(html, /if\(name === 'review' && typeof renderReviewPage === 'function'\) renderReviewPage\(\);/);
  assert.ok(vercel.rewrites.some(r => r.source === '/policy-review' && r.destination === '/index.html'));
  assert.match(og, /\/policy-review/);
  assert.equal(R.status, 'approved', 'เกณฑ์ต้องผ่านการอนุมัติของหมอก่อนขึ้นเว็บ');
});

test('ไม่ฝังเกณฑ์และไม่ยุ่งกับอัตราเบี้ย', () => {
  assert.doesNotMatch(reviewSrc, /premium-rates|PREMIUM_RATES|premiumQuote|calcPremium/);
  const engine = cut('function reviewTotals(', 'function reviewNum(');
  for(const v of [R.health.tiers.private.target, R.health.tiers.premium.target, R.ci.minTarget, R.pa.minTarget, R.life.finalExpense])
    assert.ok(!engine.includes(String(v)), `ตัวเลข ${v} ต้องอยู่ในไฟล์เกณฑ์ ไม่ใช่ในโค้ด`);
  assert.match(reviewSrc, /data\/review-rules\.json/);
});

test('เว้นว่าง = ยังไม่รู้, 0 = ไม่มี', () => {
  const s = base(); s.age = 35; s.monthlyIncome = 30000;
  for(const id of ['health', 'life', 'ci', 'pa']) assert.equal(area(s, id).light, 'unknown', id);
  s.q.healthType = 'none'; s.q.lifeSum = 0; s.q.ciSum = 0; s.q.paSum = 0;
  s.dependents = 'yes'; s.supportMonthly = 10000;
  assert.equal(area(s, 'health').light, 'red');
  assert.equal(area(s, 'life').light, 'red');
  assert.equal(area(s, 'ci').light, 'red');
  assert.equal(area(s, 'pa').light, 'red');
});

test('สุขภาพ: เทียบเป้าตามระดับโรงพยาบาล แบบแยกค่าใช้จ่ายและสวัสดิการที่ทำงานได้มากสุดแค่เหลือง', () => {
  const s = base(); s.q.healthType = 'lump';
  const T = R.health.tiers;
  s.q.healthLimit = T.private.target; assert.equal(area(s, 'health').light, 'green');
  s.q.healthLimit = T.private.target * R.light.yellowAt; assert.equal(area(s, 'health').light, 'yellow');
  s.q.healthLimit = T.private.target * R.light.yellowAt - 1; assert.equal(area(s, 'health').light, 'red');
  s.tier = 'premium'; s.q.healthLimit = T.private.target; assert.notEqual(area(s, 'health').light, 'green');
  s.tier = 'gov'; assert.equal(area(s, 'health').light, 'green');
  s.q.healthType = 'separate'; s.q.healthLimit = T.gov.target * 10;
  assert.equal(area(s, 'health').light, 'yellow');
  assert.ok(C(s).notes.some(n => n.k === 'separate'));
  const g = base(); g.q.healthType = 'none'; g.groupIpd = T.private.target * 3;
  assert.equal(area(g, 'health').light, 'yellow');
  assert.ok(C(g).notes.some(n => n.k === 'group'));
});

test('ชีวิต: เป้า = หนี้ + ค่าเลี้ยงดู × ปี ไม่มีคนพึ่งและไม่มีหนี้ไม่ขึ้นแดง', () => {
  const s = base(); s.dependents = 'yes'; s.supportMonthly = 20000; s.supportYears = 10; s.debts = 1000000; s.q.lifeSum = 0;
  assert.equal(area(s, 'life').target, 1000000 + 20000 * 12 * 10);
  s.supportYears = null;
  assert.equal(area(s, 'life').target, 1000000 + 20000 * 12 * R.life.defaultSupportYears);
  const n = base(); n.q.lifeSum = 0;
  assert.equal(area(n, 'life').target, R.life.finalExpense);
  assert.equal(area(n, 'life').light, 'yellow');
});

test('โรคร้ายแรงและอุบัติเหตุ: เป้าผูกกับรายได้ และมีขั้นต่ำ', () => {
  const s = base(); s.monthlyIncome = 50000; s.q.ciSum = 0; s.q.paSum = 0;
  assert.equal(area(s, 'ci').target, Math.max(R.ci.minTarget, 600000 * R.ci.incomeYears));
  assert.equal(area(s, 'pa').target, Math.max(R.pa.minTarget, 600000 * R.pa.incomeYears));
  s.monthlyIncome = 0;
  assert.equal(area(s, 'ci').target, R.ci.minTarget);
  // ไม่มี PA แต่ประกันสุขภาพพอ: ค่ารักษาจากอุบัติเหตุมีคนจ่ายแล้ว จึงเป็นเหลือง ไม่ใช่แดง
  s.q.healthType = 'lump'; s.q.healthLimit = R.health.tiers.private.target;
  assert.equal(area(s, 'pa').light, 'yellow');
  assert.ok(area(s, 'pa').flags.includes('healthCovers'));
});

test('เกษียณ: ใช้สูตรเดียวกับหน้าวางแผนเกษียณ', () => {
  const s = base(); s.age = 35; s.monthlyIncome = 40000; s.retireSaved = 500000; s.retireMonthly = 5000;
  const a = area(s, 'retire');
  const direct = vm.runInContext('retireCompute', sb)({age: 35, retireAge: R.retire.retireAge, lifeAge: R.retire.lifeAge,
    monthlyExpense: 40000 * R.retire.expenseShareOfIncome, inflation: R.retire.inflation, medicalYear: 0, medicalInflation: 0,
    postReturn: R.retire.postReturn, assets: [{pv: 500000, ret: R.retire.preReturn}],
    pvd: {balance: 0, ret: R.retire.preReturn, salary: 5000, ee: 100, er: 0, growth: 0}, incomes: [], saveReturn: R.retire.preReturn});
  assert.equal(Math.round(a.target), Math.round(direct.need));
  assert.equal(Math.round(a.have), Math.round(direct.have));
  const u = base(); assert.equal(area(u, 'retire').light, 'unknown');
});

test('กรอกจากเล่ม: มูลค่าเวนคืนต่อทุน 1,000 คูณทุนให้ และเทียบกับเบี้ยที่จ่ายไปแล้ว', () => {
  const s = base(); s.mode = 'detail';
  const p = Object.assign(newPolicy(), {type: 'whole', sum: 500000, premium: 18500, startBE: 2566, payYears: 20, cv: 41, cvUnit: 'per1000'});
  s.policies = [p];
  const x = C(s).totals.policies[0];
  assert.equal(x.policyYear, 4);
  assert.equal(x.cvBaht, 20500);
  assert.equal(x.paid, 18500 * 4);
  assert.ok(C(s).notes.some(n => n.k === 'cvLow'));
  p.cvUnit = 'baht'; p.cv = 24000; p.received = 4000; p.paidOverride = 50000;
  const y = C(s).totals.policies[0];
  assert.equal(y.cvBaht, 24000); assert.equal(y.back, 28000); assert.equal(y.paid, 50000);
  p.cv = null;
  assert.equal(C(s).totals.policies[0].cvBaht, null, 'ไม่กรอกมูลค่าเวนคืน ต้องไม่เดาให้');
  // จ่ายครบระยะชำระแล้ว ไม่นับเบี้ยปีที่ไม่ได้จ่าย
  p.startBE = 2540; p.payYears = 10; p.paidOverride = null;
  assert.equal(C(s).totals.policies[0].paid, 18500 * 10);
});

test('กรอกจากเล่ม: รวมสัญญาเพิ่มเติมเข้าแต่ละด้าน และบำนาญเข้าเงินเกษียณ', () => {
  const s = base(); s.mode = 'detail'; s.age = 40; s.monthlyIncome = 50000;
  s.policies = [
    Object.assign(newPolicy(), {type: 'whole', sum: 300000, premium: 10000, riders: [
      {type: 'ipd_lump', amount: 1000000, room: 4000, endAge: 75, premium: 15000},
      {type: 'ci', amount: 500000, premium: 3000}, {type: 'pa', amount: 600000, premium: 1000}, {type: 'term', amount: 1000000, premium: 2000}]}),
    Object.assign(newPolicy(), {type: 'standalone', sum: 999999, premium: 20000, riders: [{type: 'ipd_separate', amount: 200000, premium: 0}]}),
    Object.assign(newPolicy(), {type: 'annuity', sum: 100000, premium: 50000, pensionYear: 60000, pensionFrom: 60, pensionTo: 85}),
  ];
  const r = C(s), A = Object.fromEntries(r.areas.map(a => [a.id, a]));
  assert.equal(A.life.haveInd, 1300000, 'ทุนชีวิต = สัญญาหลัก + ชีวิตเพิ่ม ไม่นับแบบไม่มีทุนชีวิตและบำนาญ');
  assert.equal(A.health.haveInd, 1200000);
  assert.equal(A.ci.have, 500000);
  assert.equal(A.pa.have, 600000);
  assert.equal(r.totals.premiumYear, 10000 + 15000 + 3000 + 1000 + 2000 + 20000 + 50000);
  assert.equal(JSON.stringify(r.totals.pensions), JSON.stringify([{amount: 60000, start: 60, end: 85}]));
  assert.ok(A.health.flags.includes('room') && A.health.flags.includes('endAge'));
  assert.ok(A.retire.rc.incomesTotal > 0);
});

test('ภาระเบี้ยเทียบรายได้ และคำเตือนไม่ให้ยกเลิกของเดิมก่อน', () => {
  const s = base(); s.monthlyIncome = 10000;
  s.q.premiumYear = 120000 * R.premiumBurden.okAtOrBelow; assert.equal(C(s).burden.light, 'green');
  s.q.premiumYear = 120000 * R.premiumBurden.heavyAbove; assert.equal(C(s).burden.light, 'yellow');
  s.q.premiumYear = 120000 * R.premiumBurden.heavyAbove + 1; assert.equal(C(s).burden.light, 'red');
  s.q.premiumYear = null; assert.equal(C(s).burden.light, 'unknown');
  assert.ok(C(s).notes.some(n => n.k === 'noCancelFirst'));
});

test('ลิงก์ LINE เป็นข้อความชวนคุยของ OA หมอ และไม่มีข้อมูลสุขภาพ', () => {
  const s = base(); s.q.healthType = 'none';
  const url = vm.runInContext('reviewLineUrl', sb)(C(s));
  assert.ok(url.startsWith('https://line.me/R/oaMessage/%40doctorguginsurance/?'));
  const text = decodeURIComponent(url.split('?')[1]);
  assert.match(text, /ค่ารักษาพยาบาล: ยังขาด/);
  assert.doesNotMatch(text, /\d{4,}/, 'ไม่ส่งตัวเลขรายได้หรือทุนไปในข้อความ');
});
