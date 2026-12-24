import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const data = html.slice(html.indexOf('const GCG_OCPA ='), html.indexOf('function gcgOcpaRows'));
const pin = html.slice(html.indexOf('function gcgOcpaPinHtml'), html.indexOf('function renderGoldGapPage(){'));

test('หน้าสิทธิบัตรทองปักหมุดยามะเร็ง OCPA สิทธิข้าราชการต่อจากกล่องบัตรทอง', () => {
  assert.match(html, /\$\{gcgTargetedPinHtml\(\)\}\n\s*\$\{gcgOcpaPinHtml\(\)\}/);
  assert.ok(pin.includes('id="gcg-ocpa"'));
  assert.ok(pin.includes('ระบบ OCPA ก่อนใช้ยา'));
});

test('เงื่อนไขยาตรงตามแนวทางกำกับของกรมบัญชีกลาง', () => {
  assert.ok(data.includes("'ว 777/2568'"), 'erlotinib/gefitinib ต้องอ้างหนังสือฉบับล่าสุด ว 777/2568');
  assert.ok(data.includes('RAS wild type') && !data.includes('RAS/BRAF'), 'panitumumab ใช้เกณฑ์ RAS wild type ไม่มีเงื่อนไข BRAF');
  assert.ok(data.includes('ร่วมกับ irinotecan'));
  assert.ok(data.includes('PD-L1 ตั้งแต่ 50%') && data.includes('PD-L1 ตั้งแต่ 1%'));
  assert.ok(data.includes('250 มก. พร้อมอาหาร'));
  assert.ok(data.includes('9 ครั้ง (6 เดือน)') && data.includes('17 ถึง 18 ครั้งภายใน 14 เดือน'));
  assert.equal((data.match(/'ว 915\/2569'/g) || []).length, 2, 'olaparib ทั้งเต้านมและรังไข่');
  assert.ok(data.includes('มะเร็งผิวหนัง DFSP'));
});

test('หมายเหตุแหล่งอ้างอิงครบทุกหนังสือที่ใช้ในตาราง', () => {
  const refs = [...new Set((data.match(/'ว \d+\/\d{4}'/g) || []).map(s => s.slice(1, -1)))];
  for(const r of refs) assert.ok(pin.includes(r), `หมายเหตุต้องอ้าง ${r}`);
});
