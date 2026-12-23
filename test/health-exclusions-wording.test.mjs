// ข้อยกเว้นทั่วไป 21 ข้อ ต้องเป็นถ้อยคำตามเล่มสัญญาเพิ่มเติมสุขภาพของเมืองไทยประกันชีวิต ไม่ใช่ฉบับย่อ
// ต้นทาง: เล่มสัญญาเพิ่มเติมการประกันภัยสุขภาพ แบบ เอ็กซ์ตร้า แคร์ (N) หมวดข้อยกเว้นทั่วไป (ตรวจ ธ.ค. 2569)
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const i = html.indexOf("k:'health-exclusions'");
const item = html.slice(i, html.indexOf('`},', i));

test('ลงครบ 21 ข้อ เรียงเลข 1-21', () => {
  for(let n = 1; n <= 21; n++) assert.match(item, new RegExp('\\n' + n + '\\. '), 'ขาดข้อ ' + n);
  assert.ok(!/\n22\. /.test(item));
});

test('ข้อ 1 มีเงื่อนไข 1 ปี และอายุครบ 16 ปี ตามถ้อยคำสัญญา', () => {
  assert.ok(item.includes('เว้นแต่ สัญญาเพิ่มเติมนี้มีผลคุ้มครองมาไม่น้อยกว่าหนึ่งปี (1 ปี) และปรากฏอาการหลังผู้เอาประกันภัยมีอายุครบ 16 ปี'));
  assert.ok(!item.includes('แสดงอาการก่อนอายุ 16 ปี'), 'ยังเป็นถ้อยคำย่อแบบเดิม');
});

test('ข้ออื่นใช้ถ้อยคำเต็ม เช่น ข้อ 15 สารพิษ ข้อ 16 แอลกอฮอล์ ข้อ 18 กีฬา', () => {
  assert.ok(item.includes('ทั้งนี้รวมถึงอุบัติเหตุจากการที่ผู้เอาประกันภัย กิน ดื่ม หรือฉีดยาหรือสารมีพิษเข้าร่างกาย การใช้ยาเกินกว่าที่แพทย์สั่ง'));
  assert.ok(item.includes('150 มิลลิกรัมเปอร์เซ็นต์ขึ้นไป'));
  assert.ok(item.includes('โดดร่ม (เว้นแต่การโดดร่มเพื่อรักษาชีวิต)'));
  assert.ok(item.includes('มะเร็งครรภ์ไข่ปลาอุก (Choriocarcinoma)'));
});

test('ไม่มีข้อความที่ขัดกับเล่มสัญญาว่าชุด 21 เขียนข้อ 15 สั้นกว่า', () => {
  assert.ok(!html.includes('เขียนข้อ 15 สั้นกว่า'));
  assert.ok(!html.includes('ชุด 21 เขียนแค่การใช้ยาเกินกว่าที่แพทย์สั่ง'));
  assert.ok(!html.includes('ตรวจเจอตอนอายุ 16 ปีขึ้นไป'));
});
