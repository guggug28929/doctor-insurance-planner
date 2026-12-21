// สร้าง lib/og-pages.js จาก index.html + data/pa-plans.json
// ใช้ทำหัวข้อ/คำอธิบาย/ภาพ ตอนแชร์ลิงก์ใน LINE / Facebook (ตัวดึงพรีวิวไม่รัน JavaScript)
// รัน: node scripts/build-og-pages.mjs   (เทสต์ตรวจว่าไฟล์ที่ commit ตรงกับผลรันล่าสุด)
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8');
const pa = JSON.parse(readFileSync(new URL('data/pa-plans.json', root), 'utf8'));

function grabObj(marker){
  const s = html.indexOf(marker);
  if(s < 0) throw new Error('not found ' + marker);
  let d = 0;
  for(let i = html.indexOf('{', s); i < html.length; i++){
    if(html[i] === '{') d++;
    else if(html[i] === '}'){ d--; if(!d) return html.slice(html.indexOf('{', s), i + 1); }
  }
  throw new Error('unbalanced ' + marker);
}
const clean = s => String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const cut = (s, n = 155) => { s = clean(s); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };
const unq = s => s.replace(/\\'/g, "'");

const PAGE_ROUTES = Function('return ' + grabObj('const PAGE_ROUTES = {'))();
const PLAN_ROUTES = Function('return ' + grabObj('const PLAN_ROUTES = {'))();

// รูปปกแผน: PLAN_COVER_IMAGES.key -> src
const coverSrc = {};
for(const m of grabObj('const PLAN_COVER_IMAGES = {').matchAll(/\n\s+([a-z0-9_]+): \{src:'([^']+)'/gi)) coverSrc[m[1]] = m[2];

// ชื่อเมนูจาก navbar
const navLabel = {};
for(const m of html.matchAll(/<button[^>]*\sdata-page="([a-z-]+)"[^>]*>([^<]+)</g)) if(!navLabel[m[1]]) navLabel[m[1]] = clean(m[2]);

const SITE = 'หมอกึ๊ก';
const DEFAULT_DESC = 'คำนวณเบี้ยจากตารางจริงของบริษัท เทียบทุกแผนพร้อมข้อจำกัด และช่วยดูประวัติสุขภาพก่อนสมัคร โดยหมอกึ๊ก แพทย์และตัวแทนประกันชีวิต';
const PAGE_DESC = {
  home: DEFAULT_DESC,
  ai: 'ตอบไม่กี่คำถาม ระบบจัดชุดแผนสุขภาพ โรคร้ายแรง และประกันชีวิตให้เหมาะกับงบและความเสี่ยง พร้อมเบี้ยจากตารางจริง',
  calc: 'คำนวณเบี้ยประกันชีวิตและสัญญาเพิ่มเติมทุกตัวจากตารางจริง ดูเบี้ยรายปีตามอายุ ยอดสะสม และส่งออกเป็น PDF / Excel',
  plans: 'รวมแบบประกันชีวิต สุขภาพ โรคร้ายแรง อุบัติเหตุ บำนาญ และควบการลงทุน พร้อมเงื่อนไข ข้อจำกัด และตารางเบี้ย',
  compare: 'เปรียบเทียบแผนประกันสุขภาพและประกันชีวิตแบบคอลัมน์ต่อคอลัมน์ เห็นความต่างของวงเงิน ค่าห้อง ส่วนร่วมจ่าย และเบี้ย',
  'pension-compare': 'เปรียบเทียบแบบประกันบำนาญ เงินบำนาญที่ได้ ระยะชำระ และสิทธิลดหย่อนภาษี',
  'ci-compare': 'เปรียบเทียบประกันโรคร้ายแรง นิยามโรค ระยะที่จ่าย และจำนวนครั้งที่เคลมได้',
  accident: 'ประกันอุบัติเหตุแบบซื้อเดี่ยวและสัญญาเพิ่มเติม PA เทียบความคุ้มครองและเบี้ยตามขั้นอาชีพ',
  knowledge: 'ความรู้ประกันสุขภาพ 13 หมวดความคุ้มครอง ระยะรอคอย ข้อยกเว้น และเรื่องที่คนเข้าใจผิดบ่อย',
  faq: 'คำถามที่พบบ่อยเรื่องประกันสุขภาพ ประกันชีวิต การเคลม และการแถลงสุขภาพ ตอบโดยหมอกึ๊ก',
  tax: 'วางแผนลดหย่อนภาษีด้วยประกันชีวิต ประกันสุขภาพ และประกันบำนาญ คำนวณสิทธิที่เหลือได้',
  retire: 'วางแผนเกษียณแบบ Expense Method ต้องมีเงินก้อนเท่าไร ณ วันเกษียณ มีอยู่เท่าไร ขาดอีกเท่าไร และต้องออมเพิ่มเดือนละเท่าไร รวมค่ารักษาพยาบาลหลังเกษียณ',
  review: 'รีวิวประกันที่มีอยู่ เช็กว่าค่ารักษา ประกันชีวิต โรคร้ายแรง อุบัติเหตุ และเงินเกษียณ พอหรือยัง ผลออกเป็นไฟเขียว เหลือง แดง พร้อมวิธีอ่านมูลค่าเวนคืนจากตารางกรมธรรม์',
  pkgcompare: 'เปรียบเทียบแผนประกันได้สูงสุด 5 แผน เลือกสัญญาหลักและสัญญาเพิ่มเติมเองทุกแผน เทียบความคุ้มครองทุกหมวดและเบี้ยตลอดสัญญา ดาวน์โหลดเป็น PDF ได้',
  unitlinked: 'ประกันควบการลงทุน (Unit Linked) เงื่อนไข ค่าธรรมเนียม และเครื่องจำลองผลตอบแทน',
  smileclub: 'เมืองไทยสไมล์คลับและ Fit Point สะสมแต้มจากก้าวเดิน การออกกำลังกาย และผลตรวจสุขภาพ เพื่อลดเบี้ยปีต่ออายุสูงสุด 15% พร้อมสิทธิตามระดับและของขวัญวันเกิด',
  mustknow: 'ระยะรอคอย แถลงสุขภาพ ข้อยกเว้น แฟกซ์เคลม Copayment และขั้นตอนใช้สิทธิ์เคลม ทั้งโรงพยาบาลเอกชนและรัฐ เอกสารที่ต้องใช้ตอนสำรองจ่าย และสิ่งที่ต้องทำเมื่อต้องนอนโรงพยาบาล',
  goldgap: 'ยา อุปกรณ์ และหัตถการที่มักต้องจ่ายส่วนต่าง เทียบสิทธิบัตรทอง ข้าราชการ และประกันสังคมทีละรายการ พร้อมข้อบ่งชี้ ทางเลือก และสิ่งที่ควรถามก่อนเซ็นยอมรับค่าใช้จ่าย',
  hospitals: 'ค้นหาโรงพยาบาลคู่สัญญาของบริษัทประกันชีวิต 15 บริษัทในที่เดียว เช็กสิทธิประกันเดี่ยวและกลุ่ม',
  contact: 'ติดต่อหมอกึ๊ก ปรึกษาเรื่องประกันสุขภาพ ประกันชีวิต และการเคลม ผ่าน LINE',
  hnw: 'แผนประกันสำหรับลูกค้าที่ต้องการทุนประกันสูงและวางแผนมรดก',
};
const PAGE_TITLE_EXTRA = {compare:'เปรียบเทียบแผน', 'pension-compare':'เปรียบเทียบประกันบำนาญ', 'ci-compare':'เปรียบเทียบประกันโรคร้ายแรง', goldgap:'บัตรทอง ข้าราชการ ประกันสังคม: อะไรต้องจ่ายส่วนต่าง', mustknow:'ข้อควรทราบ ก่อนและตอนใช้ประกันสุขภาพ', home:'วางแผนความคุ้มครอง ด้วยมุมมองแพทย์'};

const out = {};
for(const [page, path] of Object.entries(PAGE_ROUTES)){
  if(page === 'stats') continue;           // หน้าสถิติเฉพาะผู้ดูแล ไม่ต้องมีพรีวิว
  const name = PAGE_TITLE_EXTRA[page] || navLabel[page] || page;
  out[path] = {title: `${name} | ${SITE}`, description: PAGE_DESC[page] || DEFAULT_DESC};
}
for(const [id, path] of Object.entries(PLAN_ROUTES)){
  const i = html.search(new RegExp(`\\n  ${id}: \\{\\n    title: ?'`));
  if(i < 0) continue;
  const end = html.indexOf('\n  },\n', i);
  const blk = html.slice(i, end > 0 ? end : i + 20000);
  const t = blk.match(/title: ?'((?:[^'\\]|\\.)*)'/);
  const ov = blk.match(/overview: ?'((?:[^'\\]|\\.)*)'/);
  const cat = blk.match(/category: ?'((?:[^'\\]|\\.)*)'/);
  const img = blk.match(/images: ?\[PLAN_COVER_IMAGES\.([a-z0-9_]+)/i);
  const title = clean(unq(t[1]));
  const desc = ov ? unq(ov[1]) : (cat ? unq(cat[1]) : DEFAULT_DESC);
  const row = {title: `${title} | ${SITE}`, description: cut(desc)};
  if(img && coverSrc[img[1]]) row.image = coverSrc[img[1]];
  out[path] = row;
}
for(const [key, p] of Object.entries(pa)){
  if(key.startsWith('_') || !p || !p.name) continue;
  out['/accident/' + key.replace(/_/g, '-')] = {
    title: `${p.nameTh ? p.nameTh + ' (' + p.name + ')' : p.name} | ${SITE}`,
    description: cut(p.tagline || PAGE_DESC.accident),
  };
}
const sorted = Object.fromEntries(Object.keys(out).sort().map(k => [k, out[k]]));
const src = `// ไฟล์นี้สร้างอัตโนมัติจาก scripts/build-og-pages.mjs ห้ามแก้ด้วยมือ\n// หัวข้อ/คำอธิบาย/ภาพ สำหรับพรีวิวลิงก์ใน LINE / Facebook ของแต่ละหน้า\nexport const DEFAULT_OG = ${JSON.stringify({title: `วางแผนความคุ้มครอง ด้วยมุมมองแพทย์ | ${SITE}`, description: DEFAULT_DESC})};\nexport default ${JSON.stringify(sorted, null, 1)};\n`;
if(process.argv.includes('--print')) process.stdout.write(src);
else { writeFileSync(new URL('lib/og-pages.js', root), src); console.log(Object.keys(sorted).length + ' pages'); }
