import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/* กล่องบทความแนะนำ ถ้าการ์ดชี้ไปหัวข้อที่ไม่มีจริง ลูกค้ากดแล้วค้างที่หน้าเปล่า จึงตรวจทุกปลายทาง */

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function sliceArray(name){
  const start = html.indexOf(`const ${name} = [`);
  assert.ok(start >= 0, `ไม่พบ ${name}`);
  let i = html.indexOf('[', start), depth = 0;
  for(; i < html.length; i++){
    if(html[i] === '[') depth++;
    else if(html[i] === ']'){ depth--; if(depth === 0) break; }
  }
  return Function(`return (${html.slice(html.indexOf('[', start), i + 1)});`)();
}

test('ทุกการ์ดชี้ไปหัวข้อหรือหมวดที่มีอยู่จริง', () => {
  const cards = sliceArray('ARTICLE_SHORTCUTS');
  assert.ok(cards.length >= 20, `มีการ์ดแค่ ${cards.length}`);
  const keys = new Set([...html.matchAll(/\{g:'\w+', k:'([\w-]+)'/g)].map(m => m[1]));
  const groups = new Set([...html.matchAll(/\{id:'(\w+)',\s*t:'\w+',\s*icon:/g)].map(m => m[1]));
  for(const c of cards){
    assert.ok(c.t && c.d && c.tag, 'การ์ดต้องมีหัวข้อ ข้อความสั้น และป้ายหมวด');
    assert.ok(c.d.length <= 90, `ข้อความสั้นยาวเกินไป: ${c.t}`);
    const d = c.dest;
    if(d.page === 'faq'){
      assert.ok(groups.has(d.group), `ไม่มีหมวด ${d.group}`);
      if(d.key) assert.ok(keys.has(d.key), `ไม่มีหัวข้อ ${d.key}`);
    } else if(d.page === 'goldgap'){
      assert.match(html, /goldgap: '\/gold-card-gaps'/, 'ไม่มีหน้าบัตรทอง');
    } else if(d.page === 'knowledge'){
      assert.match(html, new RegExp(`id:'${d.anchor}', num:`), `ไม่มีหัวข้อคู่มือ ${d.anchor}`);
    } else assert.fail(`ปลายทางไม่รู้จัก ${d.page}`);
  }
  // ต้องมีทั้งเรื่องสุขภาพและประกันชีวิต
  assert.ok(cards.some(c => c.topic === 'life') && cards.some(c => c.topic === 'health'));
});

test('รายชื่อแบบประกันสุขภาพต้องมีอยู่จริงทุกตัว', () => {
  const ids = Function(`return ${html.match(/const ART_HEALTH_PLAN_IDS = (\[[\s\S]*?\]);/)[1]}`)();
  const start = html.indexOf('const PLAN_DETAILS = {');
  const block = html.slice(start, html.indexOf('\n};\n', start));
  for(const id of ids) assert.match(block, new RegExp(`\n  ${id}: \\{\n`), `ไม่มีแบบ ${id}`);
});

test('อยู่ที่หน้าแรกและท้ายหน้าแบบประกันทุกหน้า และสุ่มลำดับ', () => {
  assert.match(html, /<div id="homeArticles"><\/div>/);
  assert.match(html, /\$\{articleStripHtml\(planArticleTopic\(id\)\)\}\n  `;\n  showPage\('plan-detail'/);
  assert.match(html, /function artShuffle\(list\)/);
  // เลื่อนซ้ายขวาได้ ทั้งปัดนิ้วและปุ่มลูกศร
  assert.match(html, /\.art-track\{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;/);
  assert.match(html, /function artScroll\(btn, dir\)/);
  // ลิงก์จริงสำหรับคนที่กดเปิดแท็บใหม่ และสำหรับเครื่องมือค้นหา
  assert.match(html, /<a class="art-card art-\$\{a\.topic\}" href="\$\{artHref\(a\.dest\)\}"/);
});
