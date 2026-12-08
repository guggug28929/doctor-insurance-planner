import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

/* สิทธิพิเศษ MTL Smile Hospital Network: แผงหน้าค้นหา รพ. กลุ่ม FAQ กล่องในหน้าแบบประกัน และการ์ดหน้าแรก
   ตัวเลขทุกตัวคัดจากหน้าโครงการและบันทึกสลักหลังของบริษัท (ตรวจ 8 ธ.ค. 2569) */

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function load(){
  const s = html.indexOf('const SMN_CHECKED');
  const e = html.indexOf('let scRendered = false;');
  assert.ok(s > 0 && e > s, 'ไม่พบโค้ดแผน Smile Network');
  const host = {innerHTML: '', dataset: {}};
  const ctx = {document: {getElementById: id => (id === 'hnSmn' ? host : null)}};
  vm.createContext(ctx);
  vm.runInContext(html.slice(s, e) + '\nthis.smnPanelHtml = smnPanelHtml; this.smnPlanBoxHtml = smnPlanBoxHtml; this.renderSmnPanel = renderSmnPanel; this.SMN_GROUPS = SMN_GROUPS;', ctx);
  return {ctx, host};
}
const faqItems = () => [...html.matchAll(/\{g:'smn', k:'([\w-]+)', cat:'(\w+)', q:'([^']+)',\s*\n\s*lead:'([^']+)',\s*\n\s*body:`([^`]+)`(?:,\s*\n\s*doc:'([^']+)')?/g)]
  .map(m => ({k: m[1], cat: m[2], q: m[3], lead: m[4], body: m[5], doc: m[6]}));

test('ต่อสายครบ: ที่ว่างในหน้าค้นหา การเรียก render กล่องในหน้าแบบประกัน', () => {
  assert.match(html, /<section class="hn-smn" id="hnSmn"[^>]*><\/section>\s*<section class="hn-finder" id="hnFinder">/);
  assert.match(html, /if\(name === 'hospitals' && typeof renderSmnPanel === 'function'\) renderSmnPanel\(\);/);
  assert.match(html, /smnPlanBoxHtml\(id\) : ''/);
});

test('แผงหน้าค้นหาเรนเดอร์ได้ ไม่มี undefined/NaN และมีครบ 5 สิทธิ์', () => {
  const {ctx, host} = load();
  ctx.renderSmnPanel();
  const out = host.innerHTML;
  assert.ok(out.length > 2000);
  assert.ok(!/undefined|NaN|\[object/.test(out), 'มีค่าหลุดเข้าหน้า');
  assert.equal([...out.matchAll(/class="smn-card"/g)].length, 5);
  for(const s of ['Extra Coverage', 'Worry-free Room', 'Faster Pre-Authorization', 'Special Package Surgery', 'ปี 2569', 'ปี 2570', '2 วันทำการ', '0 2290 2424 กด 3', '45,000'])
    assert.ok(out.includes(s), `ขาด ${s}`);
  // กดซ้ำไม่ต้องเรนเดอร์ใหม่
  host.innerHTML = 'x'; ctx.renderSmnPanel(); assert.equal(host.innerHTML, 'x');
});

test('ตารางรายกลุ่ม 7 กลุ่ม ตรงกับบันทึกสลักหลัง', () => {
  const {ctx} = load();
  const g = Object.fromEntries(ctx.SMN_GROUPS.map(x => [x.id, x]));
  assert.deepEqual([...Object.keys(g)], ['elite', 'dhealth', 'smart', 'extracare', 'maochai', 'split', 'good']);
  assert.equal(g.elite.yr, 'เพิ่มเป็น 1.2 เท่า');
  assert.equal(g.elite.days, '-');
  for(const id of ['dhealth', 'smart', 'extracare', 'maochai', 'split', 'good']) assert.equal(g[id].days, '365 วัน', id);
  // ส่วนลด copay/deductible ตามหน้าส่วนลดของบริษัท: เฉพาะ ดี เฮลท์ กับ เอ็กซ์ตร้า แคร์
  assert.deepEqual([...ctx.SMN_GROUPS.filter(x => x.cd).map(x => x.id)], ['dhealth', 'extracare']);
});

test('กล่องในหน้าแบบประกัน: ขึ้นเฉพาะแบบที่อยู่ในกลุ่ม', () => {
  const {ctx} = load();
  for(const id of ['ehp', 'dhl', 'ec', 'ecp', 'maochai', 'hsn']){
    const out = ctx.smnPlanBoxHtml(id);
    assert.ok(out.includes('MTL Smile Hospital Network'), `${id} ไม่มีกล่อง`);
    assert.ok(!/undefined|NaN|\[object/.test(out), `${id} มีค่าหลุด`);
  }
  assert.equal(ctx.smnPlanBoxHtml('opd'), '');
  assert.equal(ctx.smnPlanBoxHtml('ไม่มีแบบนี้'), '');
  // ตัวอย่างที่คำนวณเองต้องระบุว่าคำนวณเอง
  assert.match(ctx.smnPlanBoxHtml('ehp'), /คำนวณเอง/);
  assert.match(ctx.smnPlanBoxHtml('dhl'), /คำนวณเอง/);
});

test('รหัสแบบใน SMN_GROUPS มีอยู่จริงใน PLAN_DETAILS', () => {
  const {ctx} = load();
  const start = html.indexOf('const PLAN_DETAILS = {');
  const block = html.slice(start, html.indexOf('\n};\n', start));
  for(const g of ctx.SMN_GROUPS) for(const id of g.ids) assert.match(block, new RegExp(`\n  ${id}: \\{\n`), `ไม่มีแบบ ${id}`);
});

test('กลุ่ม FAQ smn: 12 ข้อ ครบ 5 หมวดสี และเรียงตามหมวด', () => {
  const items = faqItems();
  assert.equal(items.length, 12);
  assert.deepEqual([...new Set(items.map(i => i.cat))], ['rights', 'money', 'rules', 'find', 'decide']);
  // ต้องอยู่ติดกันตามหมวด ไม่สลับกลับ
  const order = items.map(i => i.cat);
  for(const c of new Set(order)) assert.equal(order.lastIndexOf(c) - order.indexOf(c) + 1, order.filter(x => x === c).length, `หมวด ${c} ไม่อยู่ติดกัน`);
  for(const c of ['rights', 'money', 'rules', 'find', 'decide']) assert.match(html, new RegExp(`\\n  ${c}:\\{c:'#[0-9a-f]{6}', l:'[^']+'\\}`));
  assert.match(html, /\{id:'smn', t:'health',/);
  assert.match(html, /อ่านถามตอบ 12 ข้อ/);
});

test('ทุกข้อ FAQ smn มีที่มา ลิงก์เฉพาะเว็บบริษัท และปุ่มลัดชี้ปลายทางจริง', () => {
  for(const it of faqItems()){
    assert.match(it.body, /\n\^ที่มา|\^ที่มา|<button/, it.k);
    for(const m of it.body.matchAll(/href="(https?:[^"]+)"/g)) assert.match(m[1], /^https:\/\/www\.muangthai\.co\.th\//, `${it.k}: ${m[1]}`);
    assert.ok(!/muangthai-agent\.com/.test(it.body + it.lead));
    assert.ok(!/target="_blank"(?![^>]*rel="noopener")/.test(it.body), `${it.k}: _blank ไม่มี noopener`);
    assert.ok(!/undefined|NaN/.test(it.body));
  }
  const all = faqItems().map(i => i.body).join('\n');
  assert.match(all, /faqSetGroup\('copay'\)/);
  assert.match(html, /\{id:'copay', t:'health'/);
  assert.match(all, /showPage\('smileclub'\)/);
  assert.match(all, /showPage\('compare'\)/);
  assert.match(html, /<div id="page-compare" class="page/);
  assert.match(all, /smnShowNetwork\(\)/);
});

test('ตัวเลขสำคัญใน FAQ ห้ามเพี้ยน และข้อที่คำนวณเองต้องกำกับ', () => {
  const all = faqItems().map(i => i.lead + i.body).join('\n');
  for(const s of ['1.2 เท่า', '365 วัน', '2 วันทำการ', '1,200,000', '45,000', '8 เม.ย. ถึง 7 มิ.ย. 2569', '31 ธ.ค. 2569', '31 ธ.ค. 2570', 'สพฉ.', 'ระดับ 1', 'ระดับ 2', '0 2290 2424 กด 3', '1766'])
    assert.ok(all.includes(s), `ขาด ${s}`);
  const copay = faqItems().find(i => i.k === 'smn-copay').body;
  assert.match(copay, /27,000 บาท\|หมอคำนวณเอง/);
  assert.match(faqItems().find(i => i.k === 'smn-extra').body, /หมอคำนวณเอง/);
  // ช่องว่างข้อมูลระหว่างหน้าเว็บกับ FAQ ของบริษัทต้องบอกตรง ๆ
  assert.match(faqItems().find(i => i.k === 'smn-who').body, /ถามบริษัทก่อน/);
  assert.match(faqItems().find(i => i.k === 'smn-year').body, /ยังไม่ตรงกัน/);
});

test('ตัวแสดงผล FAQ: หัวหมวดสีและแถบสีซ้าย ใช้เฉพาะข้อที่มี cat', () => {
  assert.match(html, /\.faq-item\[data-cat\]\{border-left:5px solid var\(--cc\);\}/);
  assert.match(html, /\.faq-cat-h\{/);
  assert.match(html, /data-cat="\$\{it\.cat\}" style="--cc:\$\{ct\.c\}"/);
  // ตอนค้นหาไม่แทรกหัวหมวด (ผลค้นหาไม่ได้เรียงตามหมวด)
  assert.match(html, /ct && !q && \(ix === 0/);
});

test('การ์ดบทความหน้าแรกชี้ไปข้อ FAQ smn ที่มีจริง', () => {
  const cards = [...html.matchAll(/\{topic:'health', tag:'รพ\.เครือข่าย', t:'([^']+)', d:'([^']+)', dest:\{page:'faq', group:'smn', key:'([\w-]+)'\}\}/g)];
  assert.equal(cards.length, 2);
  const keys = new Set(faqItems().map(i => i.k));
  for(const [, , d, key] of cards){ assert.ok(keys.has(key), key); assert.ok(d.length <= 90); }
});

test('แถบสีของแผงหน้าค้นหา: การ์ด 5 ใบ ตารางรายกลุ่ม', () => {
  assert.match(html, /\.smn-card\{border-top:5px solid var\(--sc,#c2185b\);\}/);
  assert.match(html, /\.smn-table td\.smn-g\{border-left:5px solid var\(--gc,#c2185b\);\}/);
  for(let n = 1; n <= 7; n++) assert.match(html, new RegExp(`\\.smn-table tr:nth-child\\(${n}\\) td\\.smn-g\\{--gc:#[0-9a-f]{6};\\}`));
});
