// Care Plus: ยาฉีดกดรังไข่และยาต้านฮอร์โมนนับเป็นฮอร์โมนบำบัด (วิธีที่ 6) จ่ายทั้งผู้ป่วยนอกและผู้ป่วยใน
// ถ้อยคำนิยามอ้างจากโบรชัวร์สัญญา MTL_2-02-04-0485_30/08/2567
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const f0 = html.indexOf('function careplusHormoneSection(){');
const f1 = html.indexOf('function careplusPathoSection(){');
const out = (() => { const c = {}; vm.createContext(c); vm.runInContext(html.slice(f0, f1) + '\nthis.r = careplusHormoneSection();', c); return c.r; })();

test('หน้า Care Plus แสดงหัวข้อฮอร์โมนบำบัดต่อจากคำเตือนขอบเขต', () => {
  assert.ok(f0 > 0 && f1 > f0);
  assert.match(html, /return careplusScopeWarning\(\) \+ careplusUcSection\(\) \+ careplusHormoneSection\(\) \+/);
});

test('อ้างนิยามฮอร์โมนบำบัดตามกรมธรรม์ และระบุว่าจ่ายผู้ป่วยนอก', () => {
  assert.ok(out.includes('เพื่อลดความเสี่ยงของการเกิดมะเร็งซ้ำ'));
  assert.ok(out.includes('สำหรับ ผู้ป่วยใน และ ผู้ป่วยนอก'));
  assert.ok(out.includes('วิธีรักษาที่ 6 ใน 10 วิธี'));
});

test('เน้นว่ายาฉีดกดรังไข่และยาต้านฮอร์โมนเป็นฮอร์โมนบำบัด', () => {
  assert.ok(out.includes('ยาฉีดกดรังไข่ (GnRH agonist)'));
  assert.ok(out.includes('จึงเป็นยาฮอร์โมนบำบัดโดยตรง'));
  assert.ok(out.includes('L02AE'));
  for (const d of ['goserelin', 'leuprorelin', 'tamoxifen', 'letrozole']) assert.ok(out.includes(d), d);
  assert.ok(out.includes('ยาต้านฮอร์โมนเป็นฮอร์โมนบำบัดตามหลักการแพทย์'));
  assert.ok(!/น่าจะ/.test(out), 'ไม่ใช้คำว่าน่าจะกับสถานะยาต้านฮอร์โมน');
});

test('เงื่อนไขสำคัญ: รับยาที่โรงพยาบาล และข้อบ่งชี้ถนอมรังไข่อาจไม่เข้านิยาม', () => {
  assert.ok(out.includes('ไม่รวมคลินิกและร้านยา'));
  assert.ok(out.includes('ถนอมรังไข่'));
  assert.ok(out.includes('ฮอร์โมนทดแทน'));
});

test('มี coverage bullet และ FAQ เรื่องยาฉีดกดรังไข่ในข้อมูลแผน', () => {
  const s = html.indexOf('  careplus: {\n    title:');
  const e = html.indexOf('\n  cipc: {', s);
  const block = html.slice(s, e);
  assert.ok(block.includes("'ฮอร์โมนบำบัดรวมถึงยาฉีดกดรังไข่"));
  assert.ok(block.includes("q:'ยาฉีดกดรังไข่ และยาต้านฮอร์โมนที่กินต่อเนื่องแบบผู้ป่วยนอก เบิกได้ไหม'"));
});

test('ไม่มีลิงก์ muangthai-agent ในส่วนที่เพิ่ม', () => {
  assert.ok(!out.includes('muangthai-agent'));
});
