// หน้าวางแผนเกษียณ: สูตร Expense Method ต้องให้ตัวเลขตรงกับเครื่องคำนวณอ้างอิง
// ตัวเลขเทียบคือเคสตั้งต้นของเครื่องคำนวณเกษียณที่หมอส่งมาให้ดู (อายุ 35 เกษียณ 60 ถึง 85 ค่าใช้จ่าย 30,000 เงินเฟ้อ 3% ผลตอบแทนหลังเกษียณ 4%)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
function grab(sig){
  const i = html.indexOf(sig); assert.notEqual(i, -1, sig);
  let d = 0, st = false;
  for(let j = i; j < html.length; j++){
    if(html[j] === '{'){ d++; st = true; } else if(html[j] === '}'){ d--; if(st && d === 0) return html.slice(i, j + 1); }
  }
}
const sb = vm.createContext({});
vm.runInContext(grab('const RETIRE_DEFAULT = {') + ';\n' + grab('function retireCompute('), sb);
const C = (s) => vm.runInContext('retireCompute', sb)(s);
const D = () => JSON.parse(JSON.stringify(vm.runInContext('RETIRE_DEFAULT', sb)));
const near = (a, b, tol = 2) => assert.ok(Math.abs(a - b) <= tol, `${Math.round(a)} ≠ ${b}`);

test('เคสตั้งต้นตรงกับเครื่องคำนวณอ้างอิงทุกบรรทัด', () => {
  const r = C(D());
  assert.equal(r.nPre, 25); assert.equal(r.nPost, 25);
  near(r.expenseYearAtRetire, 753760);
  near(r.need, 16821834);
  near(r.assets[0].fv, 290189); near(r.assets[1].fv, 1015906);
  near(r.pvdBalanceFV, 1015906);
  near(r.pvdFV, 4893638, 150);        // สูตรเดียวกัน ต่างกันแค่การปัดเศษระหว่างทาง
  near(r.have, 6199733, 150);
  near(r.gap, 10622101, 150);
  near(r.saveYear, 222559, 5);
  near(r.saveMonth, 17837, 2);
});

test('ค่ารักษาพยาบาลแยกเงินเฟ้อของตัวเอง และเพิ่มเงินที่ต้องมี', () => {
  const s = D(); s.medicalYear = 30000; s.medicalInflation = 6;
  const r = C(s);
  near(r.medicalYearAtRetire, 30000 * Math.pow(1.06, 25));
  assert.ok(r.needMedical > 0 && r.need > C(D()).need);
});

test('รายได้หลังเกษียณคิดลดกลับ ณ วันเกษียณ และไม่เกินอายุที่วางแผนไว้', () => {
  const s = D(); s.incomes = [{name:'บำนาญ', amount:120000, start:60, end:99, growth:0, ret:0}];
  const r = C(s);
  // รับต้นปีอายุ 60 ถึง 84 รวม 25 งวด คิดลด 4%
  const f = (1 - Math.pow(1.04, -25)) / 0.04 * 1.04;
  near(r.incomes[0].pvPost, 120000 * f);
  assert.equal(r.incomes[0].fvPre, 0);
});

test('ทรัพยากรพอแล้ว ไม่ต้องออมเพิ่ม และส่วนที่ขาดเทียบเป็นบำนาญคงที่ได้', () => {
  const s = D(); s.assets[0].pv = 50000000;
  const r = C(s);
  assert.equal(r.gap, 0); assert.equal(r.saveMonth, 0); assert.ok(r.surplus > 0);
  const g = C(D());
  const lvl = (1 - Math.pow(1.04, -25)) / 0.04 * 1.04;
  near(g.pensionYear * lvl, g.gap, 1);
});

test('หน้าใหม่มีเส้นทาง เมนู ลิงก์จากผู้ช่วยประกันบำนาญ และส่งต่อไปผู้ช่วยได้', () => {
  assert.match(html, /retire: '\/retirement-planner',/);
  assert.match(html, /<button data-page="retire">วางแผนเกษียณ<\/button>/);
  assert.ok(vercel.rewrites.some(r => r.source === '/retirement-planner' && r.destination === '/index.html'));
  assert.ok(html.includes(`onclick="showPage('retire')">วางแผนเกษียณก่อน`));
  assert.ok(html.includes('function openPensionAdvisorWith('));
  assert.ok(html.includes('function retireToPensionAdvisor('));
  for (const id of ['pa_gender','pa_startAge','pa_mode','pa_want','pa_wantUnit','pa_budget'])
    assert.ok(html.includes(`id="${id}"`), id);
  assert.ok(html.includes('body:has(#page-retire.active) .foot-note'));
});
