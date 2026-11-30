import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

/* D Health Lite Convertible Option + Extra Care (ไม่ใช่ Extra Care Plus)
   แหล่ง Extra Care: muangthai-agent.com/product/300162/extra-care (ดึง 30 พ.ย. 2569, SmartWeb ใช้ไม่ได้)
   ตารางบนหน้าเดียวกันของ Extra Care Plus ตรงกับ SmartWeb กลุ่มอาชีพ 1&2 รายปีทุกจุด */
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const RATES = JSON.parse(readFileSync(new URL('../data/premium-rates.json', import.meta.url), 'utf8'));

function grab(marker){
  const start = html.indexOf(marker);
  assert.notEqual(start, -1, `ไม่พบ ${marker}`);
  let depth = 0;
  for(let i = html.indexOf('{', start); i < html.length; i++){
    if(html[i] === '{') depth++;
    else if(html[i] === '}'){ depth--; if(depth === 0) return html.slice(start, i + 1); }
  }
  throw new Error(marker);
}
const line = re => { const m = html.match(re); assert.ok(m, String(re)); return m[0]; };
const src = [
  line(/const DHL_CONV_WINDOWS = .*;/), line(/const DHL_CONV_MIN_YEARS = .*;/),
  grab('const DHL_CONV_STEPS = {') + ';',
  line(/const DHL_DEDUCT_TXT_CONV = .*;/), line(/const EHP_REGION_DEFAULT = .*;/),
  grab('const EHP_REGIONS = {') + ';',
  grab('function occKeyFor('), grab('function rateAtStart('), grab('function bandRateAt('), grab('function ehpRegionKey('),
  grab('function healthRiderPremium('), grab('function dhlDeductLabel('), grab('function dhlConvAgesInWindow('), grab('function dhlConvAges('),
  grab('function dhlConvTargets('), grab('function dhlConversionsValid('), grab('function dhlConvText('), grab('function healthCfgAtAge('),
].join('\n');
const ctx = { RATES, console };
vm.createContext(ctx);
vm.runInContext(src + '\nthis.api={healthRiderPremium,dhlConvAges,dhlConvAgesInWindow,dhlConvTargets,dhlConversionsValid,healthCfgAtAge,dhlConvText};', ctx);
const A = ctx.api;
const prem = (cfg, g, age, occ = '1', freq = 'annual') => A.healthRiderPremium(cfg, g, age, occ, freq).premium;

test('Convertible: ช่วงอายุ 11–15 และ 55–65 ต้องถือครบ 5 ปี', () => {
  assert.deepEqual([...A.dhlConvAges(35)], [55,56,57,58,59,60,61,62,63,64,65]);
  assert.deepEqual([...A.dhlConvAges(5)], [11,12,13,14,15,55,56,57,58,59,60,61,62,63,64,65]);
  assert.deepEqual([...A.dhlConvAges(8)], [13,14,15,55,56,57,58,59,60,61,62,63,64,65]);
  assert.deepEqual([...A.dhlConvAges(58)], [63,64,65]);
  assert.deepEqual([...A.dhlConvAges(61)], []);
});

test('Convertible: ลดทีละขั้นตามตารางบริษัท', () => {
  assert.deepEqual([...A.dhlConvTargets('1m','d20k')], ['d0']);
  assert.deepEqual([...A.dhlConvTargets('5m','d30k')], ['d0']);
  assert.deepEqual([...A.dhlConvTargets('5m','d50k')], ['d30k']);
  assert.deepEqual([...A.dhlConvTargets('1m','d50k')], ['d20k']);
  assert.deepEqual([...A.dhlConvTargets('5m','d100k')], ['d50k','d30k']);
  assert.deepEqual([...A.dhlConvTargets('5m','d0')], []);
  assert.deepEqual([...A.dhlConvTargets('1m','d0')], []);
});

test('Convertible: เด็กก่อน 11 ปีใช้สิทธิได้ 2 ครั้ง ผู้ใหญ่ได้ครั้งเดียว', () => {
  const kid = {type:'dhl', sum:'5m', mode:'deduct', deduct:'d100k', conversions:[{age:12, to:'d50k'}, {age:60, to:'d30k'}]};
  assert.equal(A.dhlConversionsValid(kid, 5), true);
  // ครั้งที่ 2 ต้องลดจาก Deductible หลังครั้งแรก (50,000 → 30,000) ห้ามกระโดดข้ามขั้น
  assert.equal(A.dhlConversionsValid({...kid, conversions:[{age:12, to:'d50k'}, {age:60, to:'d0'}]}, 5), false);
  // ช่วงเดียวกันใช้ 2 ครั้งไม่ได้
  assert.equal(A.dhlConversionsValid({...kid, conversions:[{age:12, to:'d50k'}, {age:14, to:'d30k'}]}, 5), false);
  // ถือไม่ครบ 5 ปี
  assert.equal(A.dhlConversionsValid({...kid, conversions:[{age:11, to:'d50k'}]}, 8), false);
  const adult = {type:'dhl', sum:'5m', mode:'deduct', deduct:'d30k', conversions:[{age:60, to:'d0'}]};
  assert.equal(A.dhlConversionsValid(adult, 35), true);
  assert.equal(A.dhlConversionsValid({...adult, conversions:[{age:60, to:'d50k'}]}, 35), false);
  assert.deepEqual([...A.dhlConvAgesInWindow(35, 0)], []);
  // เบี้ยตามช่วง: 100k → 50k ตั้งแต่ 12 → 30k ตั้งแต่ 60
  const d = (ded, age) => prem({type:'dhl', sum:'5m', mode:'deduct', deduct:ded}, 'f', age);
  assert.equal(prem(A.healthCfgAtAge(kid, 11), 'f', 11), d('d100k', 11));
  assert.equal(prem(A.healthCfgAtAge(kid, 12), 'f', 12), d('d50k', 12));
  assert.equal(prem(A.healthCfgAtAge(kid, 59), 'f', 59), d('d50k', 59));
  assert.equal(prem(A.healthCfgAtAge(kid, 60), 'f', 60), d('d30k', 60));
  assert.equal(A.dhlConvText(kid), 'ใช้สิทธิ Convertible ที่อายุ 12 ปี → Deductible 50,000, ที่อายุ 60 ปี → Deductible 30,000');
});

test('Convertible: ก่อนอายุที่ปรับใช้เบี้ยแบบเดิม ตั้งแต่อายุที่ปรับใช้เบี้ยของ Deductible ใหม่ตามอายุจริง', () => {
  const cfg = {type:'dhl', sum:'5m', mode:'deduct', deduct:'d30k', conversions:[{age:60, to:'d0'}]};
  for(const g of ['m','f']){
    for(const age of [35, 59]) assert.equal(prem(A.healthCfgAtAge(cfg, age), g, age), prem({type:'dhl', sum:'5m', mode:'deduct', deduct:'d30k'}, g, age));
    for(const age of [60, 61, 75]) assert.equal(prem(A.healthCfgAtAge(cfg, age), g, age), prem({type:'dhl', sum:'5m', mode:'deduct', deduct:'d0'}, g, age));
  }
  assert.equal(A.dhlConvText(cfg), 'ใช้สิทธิ Convertible ที่อายุ 60 ปี → ไม่มี Deductible');
  const cp = {type:'dhl', sum:'5m', mode:'copay', copay:'8020', conversions:[{age:60, to:'d0'}]};
  assert.equal(A.healthCfgAtAge(cp, 70), cp);
});

test('Convertible: ตารางเบี้ยในเครื่องคำนวณใช้ healthCfgAtAge และ UI มีตัวเลือกครบ', () => {
  assert.match(html, /healthRiderPremium\(healthCfgAtAge\(cfg, age\), gender, age, occupationClass, freq\)\.premium/);
  for(const id of ['dhl_conv1_use','dhl_conv1_age','dhl_conv1_to','dhl_conv2_use','dhl_conv2_age','dhl_conv2_to']) assert.match(html, new RegExp(`id="${id}"`));
  assert.match(html, /if\(conversions\.length\) cfg\.conversions = conversions;/);
});

const EC_PAGE = { // ตารางจากหน้าแหล่งข้อมูล ช่วงอายุ: [ชาย p1..p4], [หญิง p1..p4]
  11:[[2036,2146,2358,3974],[1975,2095,2332,4052]], 25:[[2432,2577,2795,4443],[3083,3169,3381,5441]],
  33:[[2718,2881,3095,4717],[3083,3169,3381,5441]], 58:[[6509,7088,7619,10743],[5260,5438,5781,9037]],
  68:[[11114,12202,13118,18004],[8847,9309,10033,15857]], 90:[[47537,52188,56109,77009],[37840,39816,42913,67823]],
};
test('Extra Care: เบี้ยตรงหน้าแหล่งข้อมูล (รายปี กลุ่มอาชีพ 1–2)', () => {
  for(const [age, [m, f]] of Object.entries(EC_PAGE)){
    ['p1','p2','p3','p4'].forEach((pl, i) => {
      assert.equal(prem({type:'ec', plan:pl}, 'm', +age), m[i], `ชาย ${pl} อายุ ${age}`);
      assert.equal(prem({type:'ec', plan:pl}, 'f', +age), f[i], `หญิง ${pl} อายุ ${age}`);
    });
  }
});

test('Extra Care: นอกข้อมูลที่มี ต้องว่าง ไม่เดาเบี้ย', () => {
  assert.equal(prem({type:'ec', plan:'p1'}, 'm', 10), null);
  assert.equal(prem({type:'ec', plan:'p1'}, 'm', 91), null);
  assert.equal(prem({type:'ec', plan:'p1'}, 'm', 40, '3'), null);
  assert.equal(prem({type:'ec', plan:'p1'}, 'm', 40, '1', 'monthly'), null);
});

test('Extra Care: แผน 4 แผน ค่าห้องจ่ายตั้งแต่บาทแรก Deductible เฉพาะหมวด 2–5 และ 12', () => {
  const P = RATES.extra_care.plans;
  assert.deepEqual(Object.keys(P), ['p1','p2','p3','p4']);
  assert.deepEqual(Object.values(P).map(p => p.room), [1000,1500,2000,4000]);
  assert.deepEqual(Object.values(P).map(p => p.deductible), [20000,30000,40000,40000]);
  assert.deepEqual(Object.values(P).map(p => p.max_per_admission), [200000,300000,400000,400000]);
  assert.ok(Object.values(P).every(p => p.copay === '80:20'));
  assert.match(RATES.extra_care.source_url, /muangthai-agent\.com\/product\/300162/);
  const blk = grab("  ec: {\n    title: 'Extra Care'");
  assert.match(blk, /ค่าห้องจ่ายตั้งแต่บาทแรก/);
  assert.match(blk, /freqSupported: false/);
  assert.match(html, /ec: '\/plans\/extra-care'/);
  assert.match(html, /<input type="checkbox" id="use_ec">/);
  assert.match(html, /healthList\.push\(\{type:'ec', plan: document\.getElementById\('ec_plan'\)\.value\}\)/);
  // ลิงก์ลูกค้าห้ามชี้ไป muangthai-agent
  assert.doesNotMatch(blk, /muangthai-agent/);
});

test('Extra Care Plus: เน้นว่าค่าห้องไม่ติด Deductible', () => {
  const blk = grab("  ecp: {\n    title: 'Extra Care Plus'");
  assert.match(blk, /ค่าห้องจ่ายตั้งแต่บาทแรก/);
  assert.match(blk, /ไม่ติด Deductible/);
  assert.doesNotMatch(blk, /ค่าห้อง ค่าแพทย์ ค่าผ่าตัด ผู้ป่วยใน ส่วนที่เกินจาก Deductible/);
});
