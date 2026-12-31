// หน้าเปรียบเทียบแผน: เบี้ยต้องมาจาก calcBuildTable ตัวเดียวกับหน้าคำนวณ
// ความคุ้มครองต้องมาจากตารางผลประโยชน์ชุดเดียวกับหน้ารายละเอียด และซ้อน Care Plus / OPD ที่แนบในแผนให้ถูก
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const RATES = JSON.parse(readFileSync(new URL('../data/premium-rates.json', import.meta.url), 'utf8'));
const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const og = readFileSync(new URL('../lib/og-pages.js', import.meta.url), 'utf8');

const cut = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return html.slice(i, j); };
const code = [
  cut('function fmt(n){', '\nfunction currentBEYear'),
  cut('const DHL_DEDUCT_LABELS = {', 'function rebuildDhlOptions'),
  cut('const EHP_REGIONS = {', 'function healthRiderPremium'),
  cut('const CAREPLUS_PLAN_NAMES', '\n', ) + '\n' + cut('const CAREPLUS_SUM_LABEL', '\n'),
  cut('function carePlusLinkText(){', 'const PLAN_COVER_IMAGES'),
  cut('function benefitRowKey(label){', 'const DHL_COMPARE_TIERS'),
  cut('const DHL_COMPARE_TIERS', 'const COMPARE_SELECTABLE_IDS'),
  cut('const COMPARE_ROW_DEFS = [', '/* หัวข้อด้านซ้ายของตารางเปรียบเทียบ'),
  cut('/* ---------- หน้าเปรียบเทียบแผน (แพ็กเกจ)', '/* ---------- หน้าวางแผนเกษียณ (Expense Method)'),
].join('\n');
const sb = vm.createContext({
  RATES, DATA_VERSION: 't', console, localStorage: {getItem: () => null, setItem(){}},
  plannerEscapeHtml: x => String(x), i18nT: x => x, i18nEN: () => false,
  mainPlanDisplayName: () => 'คุ้มครองตลอดชีพ 99/99', renderBenefitTable: () => '',
  currentBEYear: () => 2569, PAYMENT_FREQUENCIES: {annual: {label: 'รายปี', periods: 1}},
  paymentFrequencyInfo: () => ({label: 'รายปี', periods: 1}),
});
vm.runInContext(code + '\nthis.EHP_REGION_DEFAULT = EHP_REGION_DEFAULT;', sb);
const run = (fn, ...a) => vm.runInContext(fn, sb)(...a);

const base = (o) => Object.assign({mainPlan: '99_99', mainCapital: 50000, healthList: [], opdList: [], useCareplus: false,
  careplusPlans: [], careplusSum: '5m', dcareSelections: [], paPlan: 'none'}, o);
const cov = inp => run('pkgCoverage', inp);

test('เชื่อมหน้า เส้นทาง og และปุ่มในหน้าคำนวณครบ', () => {
  assert.match(html, /<div id="page-pkgcompare" class="page">/);
  assert.match(html, /pkgcompare: '\/compare-plans'/);
  assert.match(html, /<div id="pkgCalcBar"><\/div>\n<div class="layout">/);
  assert.match(html, /if\(name === 'pkgcompare' && typeof renderPkgComparePage === 'function'\) renderPkgComparePage\(\);/);
  assert.match(html, /if\(name === 'calc' && typeof pkgRenderCalcBar === 'function'\) pkgRenderCalcBar\(\);/);
  assert.ok(vercel.rewrites.some(r => r.source === '/compare-plans' && r.destination === '/index.html'));
  assert.match(og, /\/compare-plans/);
});

test('เบี้ยในหน้าเปรียบเทียบใช้สูตรเดียวกับตารางเบี้ยในหน้าคำนวณ', () => {
  assert.match(html, /function calcBuildTable\(inp\)\{/);
  const render = cut('function renderAll(){', '\n}\n');
  assert.match(render, /const T = calcBuildTable\(inp\);/);
  const compute = cut('function pkgComputeAll(){', '\n}\n');
  assert.match(compute, /calcRestoreState\(pkgApplyProfile\(plan\.state, pkgState\.profile\)\)/);
  assert.match(compute, /const T = calcBuildTable\(inp\);/);
  assert.match(compute, /calcRestoreState\(keep\);/, 'ต้องคืนฟอร์มของผู้ใช้กลับหลังคำนวณ');
  const mod = cut('/* ---------- หน้าเปรียบเทียบแผน (แพ็กเกจ)', '/* ---------- หน้าวางแผนเกษียณ');
  assert.doesNotMatch(mod, /premium-rates|healthRiderPremium\(|opdPremium\(|careplusPremium\(/, 'ห้ามคำนวณเบี้ยเองในหน้านี้');
});

test('ทุกแผนใช้ข้อมูลผู้เอาประกันชุดเดียวกัน', () => {
  const s = run('pkgApplyProfile', {radios: {gender: 'f', mainPlan: '99_99'}, values: {birthYear: '2500', occupationClass: '3', paymentFrequency: 'monthly', mainCapital: '50000'}},
    {gender: 'm', birthYear: 2525, occupationClass: '1', paymentFrequency: 'annual'});
  assert.equal(s.radios.gender, 'm'); assert.equal(s.values.birthYear, '2525');
  assert.equal(s.values.occupationClass, '1'); assert.equal(s.values.paymentFrequency, 'annual');
  assert.equal(s.values.mainCapital, '50000', 'สัญญาของแผนต้องไม่ถูกแตะ');
});

test('Elite 20 ล้าน + OPD รายครั้ง: หมวด 9-11 ของ Elite จ่ายเอง และ OPD มาจากสัญญาเพิ่มเติม', () => {
  const c = cov(base({healthList: [{type: 'ehp', plan: '20m', region: 'thailand'}], opdList: [{type: 'krang', plan: '2000'}]}));
  for(const k of ['n9', 'n10', 'n11']) assert.equal(c[k], 'จ่ายตามจริง', k);
  assert.match(c.opd_general, /OPD รายครั้ง/); assert.match(c.opd_general, /2,000/);
  assert.equal(c.region, 'เฉพาะประเทศไทย');
  assert.equal(c.specialist_ipd, 'จ่ายตามจริง');
  assert.equal(c.physiotherapy, undefined, 'ไม่มีแถวกายภาพบำบัดของ Elite');
});

test('D Health Lite + Care Plus มะเร็งและไตวาย: หมวด 9-11 เขียนว่า Care Plus จ่าย ไม่เขียนว่าไม่คุ้มครอง', () => {
  const dhl = {type: 'dhl', sum: '5m', mode: 'deduct', deduct: 'd0'};
  const c = cov(base({healthList: [dhl], useCareplus: true, careplusPlans: ['cackd']}));
  for(const k of ['n9', 'n10', 'n11']){
    assert.match(c[k], /Care Plus จ่ายตามจริง/, k);
    assert.doesNotMatch(c[k], /ไม่คุ้มครอง|ไม่ครอบคลุม|D Health Lite/, k);
  }
  assert.match(c.sum_insured, /Care Plus/);
  const alone = cov(base({healthList: [dhl]}));
  for(const k of ['n9', 'n10', 'n11']) assert.equal(alone[k], 'ไม่คุ้มครอง', 'ไม่มี Care Plus ต้องบอกตรง ๆ');
  const caOnly = cov(base({healthList: [dhl], useCareplus: true, careplusPlans: ['ca']}));
  assert.equal(caOnly.n9, 'ไม่คุ้มครอง', 'Care Plus มะเร็งอย่างเดียวไม่จ่ายล้างไต');
  assert.match(caOnly.n10, /Care Plus/);
});

test('Elite + Care Plus: แสดงทั้งของ Elite และ Care Plus ไม่ทับกัน', () => {
  const c = cov(base({healthList: [{type: 'ehp', plan: '40m', region: 'thailand'}], useCareplus: true, careplusPlans: ['cackd']}));
  assert.match(c.n10, /^จ่ายตามจริง<br>\+ <b>Care Plus/);
  assert.match(c.opd_general, /20,000/, 'OPD ในตัวของ Elite 40 ล้านยังอยู่');
});

test('ตารางความคุ้มครองตัดแถวที่ทุกแผนไม่มีข้อมูล และไม่มีปุ่มลากสลับคอลัมน์', () => {
  const r = inp => ({plan: {name: ''}, inp, T: null, issues: ['x']});
  const dhl = {type: 'dhl', sum: '5m', mode: 'deduct', deduct: 'd0'};
  const onlyDhl = run('pkgCoverageTable', [r(base({healthList: [dhl]}))]);
  assert.doesNotMatch(onlyDhl, /บิดา\/มารดา/, 'แถวที่มีเฉพาะ Elite ต้องหายไปเมื่อไม่มีแผน Elite');
  const withElite = run('pkgCoverageTable', [r(base({healthList: [dhl]})), r(base({healthList: [{type: 'ehp', plan: '75m', region: 'thailand'}]}))]);
  assert.match(withElite, /บิดา\/มารดา/);
  assert.match(withElite, /data-noreorder/);
  assert.match(html, /if\(t\.closest\('\[data-noreorder\]'\)\) return false;/);
});

test('สรุปเบี้ยบวกจากตารางเบี้ยรายปีจริง', () => {
  const rows = [44, 45, 46].map((age, i) => ({age, policyYear: i + 1, annualPayable: 1000 * (i + 1)}));
  let cum = 0; rows.forEach(x => { cum += x.annualPayable; x.cumulative = cum; });
  const res = [{plan: {}, inp: null, issues: [], T: {entryAge: 44, endAge: 46, rows, paymentInfo: {periods: 1}}}];
  const t = run('pkgSummaryTable', res);
  assert.match(t, /<td>1,000<\/td>/);
  assert.match(t, /<td>6,000<\/td>/, 'รวมจ่ายถึงอายุสุดท้าย = 1,000 + 2,000 + 3,000');
});

test('PDF เป็นกระดาษ A4 แนวตั้ง และมีตารางเบี้ยแยกหน้าแต่ละแผน', () => {
  assert.match(html, /@page pkgportrait\{size:A4 portrait;/);
  assert.match(html, /\.pkg-print\{page:pkgportrait;/);
  const pdf = cut('function pkgExportPdf(){', '\n}\n');
  assert.match(pdf, /pkgCoverageTable\(results, true\)/);
  assert.match(pdf, /pkgSummaryTable\(results\)/);
  assert.match(pdf, /pkgPremiumTable\(r\)/);
  assert.match(pdf, /RIDER_PREMIUM_ADJUST_NOTE/);
});

test('D Health Lite ที่ติ๊ก Convertible: บอกในตารางเทียบ รายการสัญญา และชื่อแผน', () => {
  vm.runInContext("var dhlConvText = cfg => cfg && cfg.conversions && cfg.conversions.length ? 'ใช้สิทธิ Convertible ' + cfg.conversions.map(c => 'ที่อายุ ' + c.age + ' ปี → ไม่มี Deductible').join(', ') : '';", sb);
  const inp = base({healthList: [{type: 'dhl', sum: '1m', mode: 'deduct', deduct: 'd20k', conversions: [{age: 11, to: 'd0'}]}]});
  const cov = run('pkgCoverage', inp);
  assert.match(cov.deductible, /20,000/);
  assert.match(cov.deductible, /ใช้สิทธิ Convertible ที่อายุ 11 ปี/);
  assert.match(cov.deductible, /คิดตาม Deductible ใหม่แล้ว/);
  assert.ok(run('pkgContractList', inp).join(' ').includes('ใช้สิทธิ Convertible ที่อายุ 11 ปี'));
  assert.match(run('pkgAutoName', inp), /Convert อายุ 11/);
  const plain = base({healthList: [{type: 'dhl', sum: '1m', mode: 'deduct', deduct: 'd20k'}]});
  assert.doesNotMatch(run('pkgCoverage', plain).deductible, /Convertible/);
  vm.runInContext('dhlConvText = undefined;', sb);
});

test('ระหว่างแก้แผน มีปุ่มกลับโดยไม่บันทึกทั้งในแถบบนและปุ่มลอย และออกจากหน้าคำนวณแล้วไม่ค้างโหมดแก้', () => {
  const bar = cut('function pkgRenderCalcBar(){', 'function renderPkgComparePage(){');
  assert.match(bar, /fl\.innerHTML = `<button[^`]*onclick="pkgCancelEdit\(\)"[^`]*← กลับ ไม่บันทึก[^`]*onclick="pkgSaveEdit\(\)"/);
  assert.ok(bar.includes('← กลับหน้าเปรียบเทียบ ไม่บันทึก'));
  assert.match(html, /function pkgLeaveEdit\(\)\{ if\(pkgEdit\)\{ pkgEdit = null; [^}]*pkgRenderCalcBar\(\); \} \}/);
  assert.match(html, /if\(name !== 'calc' && typeof pkgLeaveEdit === 'function'\) pkgLeaveEdit\(\);/);
});

test('ปุ่มลอยระหว่างแก้แผนกว้างตามเนื้อหา ไม่ถูกบีบครึ่งจอ และบนมือถืออยู่เหนือปุ่มขึ้นบน/LINE', () => {
  assert.match(html, /\.pkg-float\{position:fixed;left:50%;[^}]*width:max-content;max-width:calc\(100vw - 24px\);\}/);
  assert.match(html, /@media \(max-width:640px\)\{ \.pkg-float\{bottom:124px;\} \}/);
});

/* ชุดเปรียบเทียบของใครของมัน (31/12/2569): เปลี่ยนคนแล้วหน้าเปรียบเทียบต้องเปลี่ยนตาม */
function ownerSandbox(){
  const store = {};
  const ls = {getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; }};
  let calc = {gender: 'm', birthYear: '2528', occupationClass: '1', paymentFrequency: 'annual'};
  const toasts = [], patches = [];
  const box = vm.createContext({
    RATES, DATA_VERSION: 't', console, localStorage: ls, plannerEscapeHtml: x => String(x), i18nT: x => x, i18nEN: () => false,
    mainPlanDisplayName: () => '', renderBenefitTable: () => '', currentBEYear: () => 2569,
    PAYMENT_FREQUENCIES: {annual: {label: 'รายปี', periods: 1}}, paymentFrequencyInfo: () => ({label: 'รายปี', periods: 1}),
    setTimeout: (fn) => { box.__pending = fn; return 1; }, clearTimeout(){},
    document: {getElementById: () => null},
    SP_PLANS_URL: '/api/agent-plans',
  });
  vm.runInContext(code, box);
  vm.runInContext(`
    calcSnapshotState = () => ({radios: {gender: __calc().gender}, checks: {}, values: {birthYear: __calc().birthYear, occupationClass: __calc().occupationClass, paymentFrequency: __calc().paymentFrequency}, dcare: []});
    pkgToast = m => __toasts.push(m);
    pkgRenderCalcBar = () => {};
  `, Object.assign(box, {__calc: () => calc, __toasts: toasts}));
  const set = o => { calc = Object.assign({}, calc, o); };
  return {box, store, toasts, patches, set, run: c => vm.runInContext(c, box)};
}

test('เปลี่ยนเพศ/ปีเกิดในหน้าคำนวณเป็นอีกคน: เริ่มชุดใหม่ ชุดเดิมกู้คืนได้ และสลับกลับได้ชุดเดิม', () => {
  const t = ownerSandbox();
  t.run('pkgSeenId = pkgCalcIdentity(); pkgState = {profile: pkgProfileFromCalc(), plans: [], owner: null}; pkgAddCurrent(); pkgAddCurrent();');
  assert.equal(t.run('pkgState.plans.length'), 2);
  // ขั้นอาชีพเปลี่ยน = คนเดิม
  t.set({occupationClass: '2'}); t.run('pkgCheckPerson()');
  assert.equal(t.run('pkgState.plans.length'), 2);
  // ปีเกิดเปลี่ยน = อีกคน
  t.set({birthYear: '2535', gender: 'f'}); t.run('pkgCheckPerson()');
  assert.equal(t.run('pkgState.plans.length'), 0);
  assert.equal(t.run('pkgState.profile.birthYear'), '2535');
  assert.match(t.toasts.at(-1), /เริ่มชุดเปรียบเทียบใหม่ของ หญิง 34 ปี แล้ว · ชุดเดิม \(ชาย 41 ปี 2 แผน\) กู้คืนได้/);
  assert.match(t.run('pkgOwnerHtml()'), /ชุดก่อนหน้า:<\/span> <b>ชาย 41 ปี<\/b> · 2 <span>แผน/);
  // สลับกลับเป็นคนเดิม ได้ชุดเดิมคืน
  t.set({birthYear: '2528', gender: 'm'}); t.run('pkgCheckPerson()');
  assert.equal(t.run('pkgState.plans.length'), 2);
  assert.match(t.toasts.at(-1), /กลับมาเป็นชุดของ ชาย 41 ปี แล้ว \(2 แผน\)/);
  // กำลังแก้แผนในชุด: เปลี่ยนปีเกิดไม่ถือว่าเปลี่ยนคน
  t.set({birthYear: '2540'}); t.run('pkgEdit = {index: 0}; pkgCheckPerson(); pkgEdit = null;');
  assert.equal(t.run('pkgState.plans.length'), 2);
});

test('กดเพิ่มแผนของอีกคน: ไม่เอาไปปนกับชุดของคนเดิม', () => {
  const t = ownerSandbox();
  t.run('pkgSeenId = pkgCalcIdentity(); pkgState = {profile: pkgProfileFromCalc(), plans: [], owner: null}; pkgAddCurrent();');
  // หน้าคำนวณกลายเป็นอีกคนโดยไม่มีเหตุการณ์ (เช่น ฟอร์มค่าเริ่มต้นตอนเปิดเว็บไม่ตรงกับชุดที่เก็บไว้)
  t.run('pkgSeenId = null;');
  t.set({birthYear: '2540'});
  t.run('pkgAddCurrent()');
  assert.equal(t.run('pkgState.plans.length'), 1);
  assert.equal(t.run('pkgState.profile.birthYear'), '2540');
  assert.equal(JSON.parse(t.store.dg_pkg_compare_prev_v1).plans.length, 1);
});

test('เปิดแผนที่บันทึกไว้: หน้าเปรียบเทียบเป็นชุดของคนนั้น แก้ชุดแล้วซิงก์ขึ้นแผนที่บันทึก และออกจากระบบไม่ค้างในเครื่อง', async () => {
  const t = ownerSandbox();
  const sent = [];
  t.box.SP = {signedIn: true, plans: []};
  t.box.spFetch = async (url, opts) => { sent.push(JSON.parse(opts.body)); return {ok: true}; };
  t.run('pkgSeenId = pkgCalcIdentity(); pkgState = {profile: pkgProfileFromCalc(), plans: [], owner: null}; pkgAddCurrent();');
  // เปิดแผนของคุณบี (หญิง 2535) ที่มีชุดเปรียบเทียบ 2 แผน
  t.set({birthYear: '2535', gender: 'f'});
  const cloud = {id: 'abcdef123456', name: 'คุณบี', pkg: {profile: {gender: 'f', birthYear: '2535', occupationClass: '1', paymentFrequency: 'annual'},
    plans: [{id: 'p1', name: '', state: {radios: {}, checks: {}, values: {}}}, {id: 'p2', name: 'B2', state: {radios: {}, checks: {}, values: {}}}], updatedAt: '2026-12-31T00:00:00.000Z'}};
  t.box.SP.plans = [cloud];
  t.box.__cloud = cloud;
  t.run('pkgAdoptSaved(__cloud)');
  assert.equal(t.run('pkgState.owner.id'), 'abcdef123456');
  assert.equal(t.run('pkgState.plans.length'), 2);
  assert.equal(JSON.parse(t.store.dg_pkg_compare_prev_v1).plans.length, 1, 'ชุดเดิมที่ยังไม่ผูกแผนเก็บไว้กู้คืน');
  assert.match(t.run('pkgOwnerHtml()'), /ชุดของ<\/span> “<span data-noi18n>คุณบี<\/span>”/);
  // แก้ชุด (ลบแผน) แล้วส่งขึ้นแผนที่บันทึก
  t.run('pkgRemove(1)');
  await t.box.__pending();
  assert.equal(sent.at(-1).id, 'abcdef123456');
  assert.equal(sent.at(-1).pkg.plans.length, 1);
  // บันทึกทับแผนของคนอื่นด้วยชุดนี้ไม่ได้ ส่วนบันทึกแผนนี้เองแนบชุดไปด้วย
  assert.equal(t.run("pkgPayloadForSave('zzzzzzzz9999')"), undefined);
  assert.equal(t.run("pkgPayloadForSave('abcdef123456')").plans.length, 1);
  // เปลี่ยนเป็นอีกคน: ชุดของคุณบียังอยู่ในแผนที่บันทึก ไม่ต้องเก็บไว้กู้คืนในเครื่อง
  t.set({birthYear: '2500'}); t.run('pkgCheckPerson()');
  assert.equal(t.run('pkgState.owner'), null);
  assert.match(t.toasts.at(-1), /ชุดของลูกค้าคนก่อนยังเก็บอยู่กับแผนที่บันทึก/);
  // กลับไปเปิดคุณบีอีกครั้ง แล้วออกจากระบบ
  t.set({birthYear: '2535'}); t.run('pkgAdoptSaved(__cloud)');
  t.run('pkgOnLogout()');
  assert.equal(t.run('pkgState.plans.length'), 0);
  assert.equal(t.run('pkgState.owner'), null);
});

test('เชื่อมกับแผนที่บันทึก: เปิด/บันทึก/ลบ/ล็อกอิน/ออก เรียกฟังก์ชันของหน้าเปรียบเทียบ', () => {
  const sp = html.slice(html.indexOf('async function spInit(){'), html.indexOf('spInit();\n'));
  assert.match(sp, /calcRestoreState\(p\.state\);\s*SP\.activeId = id;\s*if\(typeof pkgAdoptSaved === 'function'\) pkgAdoptSaved\(p\);/);
  assert.match(sp, /pkgPayloadForSave\(id\)/);
  assert.match(sp, /if\(pkg !== undefined\) body\.pkg = pkg;/);
  assert.match(sp, /pkgOnLogout\(\)/);
  assert.match(sp, /pkgOnSavedDeleted\(id\)/);
  assert.equal((sp.match(/pkgReconcileOwner\(\)/g) || []).length, 3);
  assert.match(html, /if\(\(name === 'calc' \|\| name === 'pkgcompare'\) && typeof pkgCheckPerson === 'function'\) pkgCheckPerson\(\);/);
});

test('ล็อกอินเสร็จหลังเปิดหน้าเปรียบเทียบ: บรรทัดชุดของใครวาดใหม่', () => {
  const fn = cut('function pkgReconcileOwner(){', '\n}\n');
  assert.match(fn, /getElementById\('pkgOwner'\)[^;]*;\s*if\(el\) el\.innerHTML = pkgOwnerHtml\(\)/);
  assert.ok(fn.indexOf("getElementById('pkgOwner')") < fn.indexOf('if(!o || !pkgSpReady()) return;'));
});
