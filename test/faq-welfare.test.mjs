import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/* หมวด "ใช้คู่สิทธิรัฐ" เป็นเรื่องที่ลูกค้าเอาไปทำจริงที่โรงพยาบาลและต้นสังกัด
   ถ้าตัวเลข ลำดับ หรือกำหนดเวลาผิด ลูกค้าเสียเงินจริง จึงล็อกสาระสำคัญไว้ */

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function evalConst(name){
  const start = html.indexOf(`const ${name} = {`);
  assert.ok(start >= 0, `ไม่พบ ${name}`);
  let i = html.indexOf('{', start), depth = 0;
  for(; i < html.length; i++){
    if(html[i] === '{') depth++;
    else if(html[i] === '}'){ depth--; if(depth === 0) break; }
  }
  return Function(`return (${html.slice(html.indexOf('{', start), i + 1)});`)();
}

test('มีครบ 12 คำถาม และทุกแผนภาพที่อ้างถึงมีอยู่จริง', () => {
  const keys = [...html.matchAll(/\{g:'welfare', k:'([\w-]+)'/g)].map(m => m[1]);
  assert.deepEqual(keys, ['wf-overview','wf-cs-4ways','wf-cs-case1','wf-cs-case2','wf-cs-case3','wf-cs-case4',
    'wf-cs-private','wf-cs-family','wf-soe','wf-sso','wf-docs','wf-ucgap']);
  const flows = evalConst('FAQ_FLOWS');
  const splits = evalConst('FAQ_SPLITS');
  for(const [, kind, key] of html.matchAll(/^%(flow|split):([\w-]+)$/gm)){
    assert.ok((kind === 'flow' ? flows : splits)[key], `อ้าง %${kind}:${key} แต่ไม่มีข้อมูล`);
  }
  for(const f of Object.values(flows))
    for(const s of f.steps) assert.ok(['pt','hosp','ins','gov','soe','sso'].includes(s.who), `ผู้ทำ ${s.who} ไม่รู้จัก`);
});

test('ตัวเลขในแถบแบ่งยอดต้องรวมกันได้เท่ากันทุกแถบในตัวอย่างเดียวกัน', () => {
  const splits = evalConst('FAQ_SPLITS');
  const sum = b => b.parts.reduce((a, p) => a + p.amt, 0);
  assert.equal(sum(splits['wf-c1'].bars[0]), 54000);
  // กรณีที่ 2 ใช้ตัวอย่างเดียวกับกรณีที่ 1 ยอดรวมต้องเท่ากัน และผลสุดท้ายต้องเท่ากันทุกช่อง
  for(const b of splits['wf-c2'].bars) assert.equal(sum(b), 54000);
  const fin = Object.fromEntries(splits['wf-c2'].bars[1].parts.map(p => [p.who, p.amt]));
  const one = Object.fromEntries(splits['wf-c1'].bars[0].parts.map(p => [p.who, p.amt]));
  assert.deepEqual(fin, one);
  // ตัวอย่าง ว 45: 8,700 = 5,000 + 3,700
  for(const b of splits['wf-c4'].bars) assert.equal(sum(b), 8700);
});

test('กติกาที่ลูกค้าพลาดแล้วเสียสิทธิ ต้องเขียนไว้ชัด', () => {
  // ผู้ป่วยใน รพ.รัฐ ต้องให้โรงพยาบาลเบิกตรง ใบเสร็จ DRG เบิกต้นสังกัดไม่ได้
  assert.match(html, /ใบเสร็จผู้ป่วยในที่คิดตามกลุ่มโรค \(DRG\) นำไปเบิกต้นสังกัดเองไม่ได้/);
  // ลำดับตาม ว 380 / ว 45 ประกันก่อน ต้นสังกัดทีหลัง
  assert.match(html, /ห้ามยื่นต้นสังกัดก่อนบริษัทประกัน/);
  assert.match(html, /ที่ กค 0422\.2\/ว 380 ลว\. 30 ก\.ย\. 2553/);
  assert.match(html, /ที่ กค 0422\.2\/ว 45 ลว\. 7 ก\.พ\. 2554/);
  // สูตร ว 45 คิดแบบค่าที่น้อยกว่า ไม่ใช่เอาสิทธิลบยอดประกัน
  assert.match(html, /\|ค่ารักษาผู้ป่วยนอก \(ตัวอย่างใน ว 45\)\|8,700\|5,000\|3,700\|7,200\|3,700/);
  // กำหนดเวลา
  assert.match(html, /1 ปีนับถัดจากวันที่ในใบเสร็จ/);
  assert.match(html, /2 ปีนับจากวันที่เข้ารับการรักษา/);
  assert.match(html, /90 วันนับจากวันออกจากโรงพยาบาล/);
  // รัฐวิสาหกิจไม่อยู่ในประกันสังคม อ้างตัวบทได้
  assert.match(html, /พ\.ศ\. 2560 มาตรา 3 \(5\)/);
  // ส่วนต่าง DRG ที่เป็นค่ารักษา ไม่ใช่หนี้ผู้ป่วย
  assert.match(html, /ถ้าเป็นค่ารักษาพยาบาลไม่ต้องจ่าย/);
});

test('หน้าแบบประกันสุขภาพและแบบเงินก้อน ต้องมีทางเข้าหมวดนี้', () => {
  const n = [...html.matchAll(/group:\\'welfare\\'/g)].length;
  assert.ok(n >= 18, `มีลิงก์จากหน้าแบบประกันแค่ ${n} จุด`);
  // คู่มือหัวข้อเคลมต้องลิงก์มาด้วย
  assert.match(html, /\{h:'มีสิทธิข้าราชการ รัฐวิสาหกิจ หรือประกันสังคม เคลมคู่กันยังไง'/);
});

test('แผนภาพต้องค้นหาเจอ ไม่ใช่ข้อความที่ซ่อนจากช่องค้นหา', () => {
  assert.match(html, /function faqExpandForSearch\(body\)/);
  assert.match(html, /faqExpandForSearch\(item\.body\)/);
});

test('หัวข้อย่อยทุกหัวข้อเป็นแถบสี ทั้งใน FAQ และในคู่มือ', () => {
  // บรรทัดตัวหนาทั้งบรรทัดในคำตอบ FAQ ต้องกลายเป็นแถบหัวข้อ
  assert.match(html, /const hm = t\.match\(\/\^<b>\(\[\^<\]\+\)<\\\/b>\$\/\);/);
  assert.match(html, /<h4 class="faq-sub faq-c\$\{sub\+\+ % 5\}">/);
  // หัวข้อในคู่มือสลับสีตามลำดับ
  assert.match(html, /hg-block hg-c\$\{bi % 5\}/);
  for(let i = 0; i < 5; i++) assert.match(html, new RegExp(`\\.hg-c${i},\\.faq-c${i}\\{--bar:`));
  // ตารางคำตอบต้องชิดซ้าย อ่านง่ายกว่าจัดกึ่งกลาง
  assert.match(html, /\.faq-table th,\.faq-table td\{text-align:left !important;\}/);
});
