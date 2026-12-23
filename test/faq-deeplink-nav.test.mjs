// ลิงก์จากหน้าอื่นไปข้อ FAQ: ชื่อหัวข้อต้องอยู่บนสุดของจอ และปุ่มย้อนกลับต้องพากลับหน้าเดิม ตำแหน่งเดิม
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const fnBody = name => { const i = html.indexOf('function ' + name + '('); assert.ok(i > 0, name); return html.slice(i, html.indexOf('\n}\n', i)); };

test('เลื่อนไปข้อ FAQ ไม่ใช้ block:center (กล่องยาวกว่าจอทำให้ชื่อหัวข้อหลุดขึ้นไป)', () => {
  const b = fnBody('openLegacyDest');
  assert.ok(!/block:\s*'center'/.test(b));
  assert.match(b, /dgScrollToTopOf\(el\)/);
  assert.match(fnBody('dgScrollToTopOf'), /getBoundingClientRect\(\)\.top \+ window\.scrollY - DG_JUMP_OFFSET/);
});

test('กดจากในเว็บต้องเพิ่มประวัติ /faq#key ส่วนการเปิดจาก URL/ย้อนกลับห้ามเพิ่มซ้ำ', () => {
  const b = fnBody('openLegacyDest');
  assert.match(b, /if\(!opts\.fromRoute\)/);
  assert.match(b, /'\/faq#' \+ dest\.key/);
  assert.match(b, /history\.pushState\(/);
  assert.match(fnBody('openLegacyAnchor'), /fromRoute:true/);
  assert.match(fnBody('openLegacyPath'), /fromRoute:true/);
});

test('จดตำแหน่งเลื่อนก่อนเพิ่มประวัติ และคืนตำแหน่งตอนกดย้อนกลับ', () => {
  assert.match(fnBody('replaceOrPushPath'), /if\(!replace\) dgRememberScroll\(\)/);
  assert.match(fnBody('openLegacyDest'), /dgRememberScroll\(\);\s*\n\s*history\.pushState/);
  const pr = html.indexOf("window.addEventListener('popstate', routeFromLocation);");
  const rs = html.indexOf("window.addEventListener('popstate', dgRestoreScroll);");
  assert.ok(pr > 0 && rs > pr, 'คืนตำแหน่งหลัง routeFromLocation วาดหน้าเสร็จ');
});

test('/faq#key เปิดได้ทุกข้อ ไม่จำกัดแค่ตารางลิงก์เก่า', () => {
  assert.match(fnBody('openLegacyAnchor'), /faqDestFromKey\(key\)/);
  assert.match(fnBody('faqDestFromKey'), /FAQ_ITEMS\.find\(x => x\.k === key\)/);
});

test('หน้าข้อควรทราบยังลิงก์ไปข้อระยะรอคอยผ่าน openLegacyDest', () => {
  const s = html.indexOf('id="page-mustknow"');
  const e = html.indexOf('id="page-faq"');
  assert.match(html.slice(s, e), /openLegacyDest\(\{page:'faq', group:'exclude', key:'waiting-period'\}\)/);
});
