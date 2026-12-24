// ยามุ่งเป้าที่บัตรทองเบิกได้ ปักหมุดบนหน้าส่วนต่าง และแสดงซ้ำในหน้า Care Plus จากข้อมูลชุดเดียว
// ต้นทาง: บัญชียาหลักแห่งชาติ พ.ศ. 2569 หมวด 8.1.5 รายการ 16-24 (R2) + โครงการ ribociclib + บอร์ด สปสช. 6 พ.ค. 2569
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = html.indexOf('const GCG_UC_TARGETED = [');
const data = html.slice(a, html.indexOf('\n];', a));

test('ตารางครบยา R2 ทั้ง 9 ตัวในหมวด 8.1.5 + ribociclib + lenalidomide', () => {
  for (const d of ['Trastuzumab', 'Ribociclib', 'Erlotinib', 'Imatinib', 'Bevacizumab', 'Nilotinib', 'Dasatinib', 'Rituximab', 'Bortezomib', 'Thalidomide', 'Lenalidomide']) {
    assert.ok(data.includes(d), 'ขาด ' + d);
  }
  assert.ok(data.includes('ระยะเริ่มต้นที่ HER2 บวก'), 'trastuzumab ต้องระบุว่าเฉพาะระยะเริ่มต้น');
  assert.ok(data.includes('EGFR'), 'erlotinib ต้องระบุ EGFR');
  assert.ok(data.includes('ปลูกถ่ายไขกระดูก'), 'มัยอีโลมาต้องระบุเฉพาะผู้ที่จะปลูกถ่าย');
});

test('ปักหมุดไว้บนสุดของหน้าส่วนต่าง ก่อนกล่องตัวเลขสรุป', () => {
  const r = html.indexOf('function renderGoldGapPage(){');
  const body = html.slice(r, html.indexOf('\n}\n', r));
  const pin = body.indexOf('${gcgTargetedPinHtml()}');
  const kpi = body.indexOf('<div class="sc-kpis">');
  assert.ok(pin > 0 && kpi > pin);
});

test('มีเหตุผลว่าทำไมควรมี Care Plus และข้อจำกัดที่ต้องรู้', () => {
  const f = html.slice(html.indexOf('function gcgTargetedPinHtml(){'), html.indexOf('function renderGoldGapPage(){'));
  assert.ok(f.includes('ทำไมคนที่มีบัตรทองควรมี Care Plus'));
  assert.ok(f.includes("showPlanDetail('careplus')"));
  assert.ok(f.includes('ระยะรอคอย 90 วัน'));
  assert.ok(html.includes("'ยาภูมิคุ้มกันบำบัดทุกตัว"), 'ต้องบอกว่ายาภูมิคุ้มกันบำบัดยังเบิกไม่ได้');
});

test('หน้า Care Plus แสดงตารางเดียวกัน และลิงก์กลับไปหน้าส่วนต่าง', () => {
  const f = html.slice(html.indexOf('function careplusUcSection(){'), html.indexOf('function gcgOpenTargeted(){'));
  assert.ok(f.includes('gcgUcTargetedRows()'));
  assert.ok(f.includes('gcgOpenTargeted()'));
  assert.match(html, /return careplusScopeWarning\(\) \+ careplusUcSection\(\) \+/);
});
