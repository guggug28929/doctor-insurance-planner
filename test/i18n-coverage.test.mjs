// ความครบของโหมด EN: ทุกข้อความไทยที่หน้าจอเหล่านี้แสดง ต้องมีคำแปลในพจนานุกรม (data/i18n-en.json)
// ครอบคลุม: หน้าวางแผนภาษี แท็บ Smile Club, แผงสิทธิ์ MTL Smile Hospital Network + กล่องในหน้าแผน, ทุกกลุ่มของ FAQ
// เทสต์นี้จำลองตัวแปลใน index.html (window.I18N) แบบออฟไลน์ ถ้าเพิ่มข้อความไทยใหม่โดยไม่เพิ่มคำแปล เทสต์จะบอกข้อความที่ขาด
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const j = JSON.parse(readFileSync(new URL('../data/i18n-en.json', import.meta.url), 'utf8'));
const dict = j.dict;
const rules = j.rules.map(([s, r]) => [new RegExp(s, 'g'), r]);
const TH = /[฀-๿]/;
const norm = s => s.replace(/\s+/g, ' ').trim();
function ce(s){ return s == null ? s : s.replace(/\s*\((?:BE|B\.E\.)\s?2[45]\d\d\)/g, '').replace(/\b(?:BE|B\.E\.)\s?(2[45]\d\d)\b/g, (m, y) => String(y - 543)).replace(/\b(\d{1,2}\/\d{1,2}\/)(2[45]\d\d)\b/g, (m, a, y) => a + (y - 543)); }
function trOne0(k){
  if(Object.prototype.hasOwnProperty.call(dict, k)) return dict[k];
  let out = k;
  for(const [re, rep] of rules){ if(re.test(out)){ re.lastIndex = 0; out = out.replace(re, rep); } re.lastIndex = 0; }
  out = out.replace(/\s{2,}/g,' ').replace(/\s+([,.):;])/g,'$1').replace(/\(\s+/g,'(').replace(/\s+\/(?=[A-Za-z])/g,'/').replace(/,(?=\s*[•·|])/g,'').trim();
  if(TH.test(out)) return null;
  if(/^[a-z]/.test(out) && !/^[a-z]/.test(k)) out = out[0].toUpperCase() + out.slice(1);
  return out;
}
const trOne = k => ce(trOne0(k));
function tr(s){
  const k = norm(s);
  if(!k || !TH.test(k)) return null;
  const whole = trOne(k);
  if(whole != null) return whole;
  for(const sep of [' • ', ' · ', ' | ', '; ']){
    if(k.indexOf(sep) < 0) continue;
    const parts = k.split(sep).map(p => TH.test(p) ? trOne(p.trim()) : p);
    if(parts.every(p => p != null)) return parts.join(sep);
  }
  return null;
}
const ent = s => s.replace(/&rarr;/g,'→').replace(/&larr;/g,'←').replace(/&middot;/g,'·').replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&');
const VOID = new Set(['br','hr','img','input','meta','link','wbr']);
const SKIPTAG = new Set(['script','style','noscript','textarea','code','pre']);
/* คืนรายการข้อความไทยทั้งหมด (ตามลำดับเอกสาร) ที่บนหน้าจอจะถูกแปล ไม่รวมส่วน data-noi18n */
function thaiNodes(h){
  h = h.replace(/<script\b[\s\S]*?<\/script>/gi, '').replace(/<style\b[\s\S]*?<\/style>/gi, '');   // JS/CSS เป็นข้อความดิบ ตัวแยกแท็กอย่างง่ายอ่านผิดถ้าไม่ตัดออกก่อน
  const out = [];
  const stack = [];   // {tag, skip}
  const re = /<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*>|[^<]+|</g;
  let m;
  while((m = re.exec(h))){
    const t = m[0];
    if(t.startsWith('<!--')) continue;
    if(t[0] === '<' && t.length > 1){
      const close = t[1] === '/';
      const name = (t.match(/^<\/?([a-zA-Z0-9]+)/) || [])[1].toLowerCase();
      if(close){ while(stack.length){ const x = stack.pop(); if(x.tag === name) break; } continue; }
      const selfc = VOID.has(name) || /\/>$/.test(t);
      const skip = SKIPTAG.has(name) || /\sdata-noi18n(\s|=|>|\/)/.test(t);
      const parentSkip = stack.some(x => x.skip);
      if(!(skip || parentSkip)){
        for(const a of ['placeholder','title','aria-label','alt']){
          const am = t.match(new RegExp('\\s' + a + '="([^"]*)"'));
          if(am && TH.test(am[1])) out.push('[' + a + '] ' + norm(ent(am[1])));
        }
      }
      if(!selfc) stack.push({tag: name, skip});
      continue;
    }
    if(stack.some(x => x.skip)) continue;
    const v = ent(t);
    if(TH.test(v)) out.push(norm(v));
  }
  return out;
}
function untranslated(h){
  const seen = new Set(), res = [];
  for(const s of thaiNodes(h)){
    if(seen.has(s)) continue; seen.add(s);
    const k = s.startsWith('[') ? s.replace(/^\[[a-z-]+\]\s*/, '') : s;
    if(tr(k) == null) res.push(s);
  }
  return res;
}
function sliceVm(from, to, extra = '', ctx = {}){
  const s = html.indexOf(from), e = html.indexOf(to, s);
  if(s < 0 || e < 0) throw new Error('slice ' + from);
  const c = Object.assign({document: {getElementById: () => null}, console}, ctx);
  vm.createContext(c);
  vm.runInContext(html.slice(s, e) + '\n' + extra, c);
  return c;
}

const sets = {};
{
  const box = {innerHTML: ''};
  sliceVm('let scRendered = false;', 'function showPage(name, options = {}){', 'renderSmileClubPage();', {document: {getElementById: id => id === 'scContent' ? box : null}});
  sets.smileclub = untranslated(box.innerHTML);
}
{
  // หน้าบัตรทองไม่ครอบคลุมอะไรบ้าง (/gold-card-gaps)
  const box = {innerHTML: ''};
  sliceVm('const GCG_CHECKED', 'function showPage(name, options = {}){', 'renderGoldGapPage();', {document: {getElementById: id => id === 'gcgContent' ? box : null, querySelectorAll: () => []}});
  sets.gold_card_gaps = untranslated(box.innerHTML);
}
{
  const c = sliceVm('const SMN_CHECKED', 'let scRendered = false;', 'this.P = smnPanelHtml(); this.B = ["ehp","dhl","ec","ecp","maochai","hsn"].map(smnPlanBoxHtml).join("");');
  sets.smn_panel_and_plan_boxes = untranslated(c.P + c.B);
}
{
  const s2 = html.indexOf('const FAQ_FLOWS = {'), e2 = html.indexOf('function faqExpandForSearch');
  const s3 = html.indexOf('function faqExclNote(){'), e3 = html.indexOf('function renderFaq(){');
  const c2 = sliceVm('const FAQ_GROUPS = [', 'let FAQ_HAY = null;', '', {});
  vm.runInContext(html.slice(s2, e2) + '\n' + html.slice(s3, e3) + `
this.__faq = function(){
  const parts = [];
  for(const t of FAQ_TOPICS) parts.push('<h1>'+t.label+'</h1><p>'+t.sub+'</p><p>'+t.title+'</p><p>'+t.lead+'</p><input placeholder="'+t.ph+'">');
  for(const g of FAQ_GROUPS) parts.push('<div>'+g.label+'</div><div>'+g.desc+'</div>');
  const items = FAQ_ITEMS.concat(typeof FAQ_ITEMS_LIFE !== 'undefined' ? FAQ_ITEMS_LIFE : []);
  const bySet = {};
  for(const it of items){
    const h = '<div class="q">'+it.q+'</div><p>'+it.lead+'</p>'+faqBodyHtml(it.body)+((it.g === 'exclmean' || it.note) ? faqExclNote() : '')+(it.doc ? '<div><div>มุมของหมอ</div><p>'+it.doc+'</p></div>' : '');
    (bySet[it.g] = bySet[it.g] || []).push(h);
  }
  return {head: parts.join(''), bySet};
};`, c2);
  const r = c2.__faq();
  sets.faq_headings = untranslated(r.head);
  for(const [g, arr] of Object.entries(r.bySet)) sets['faq_' + g] = untranslated(arr.join('\n'));
}

{
  // การ์ดบทความแนะนำ (หน้าแรกและท้ายหน้าแบบประกัน) + ข้อความถาวรทั้งหมดใน HTML ที่ไม่ใช่โค้ด
  const c = sliceVm('const ARTICLE_SHORTCUTS = [', 'function artHref(d){', 'this.A = ARTICLE_SHORTCUTS;');
  const parts = c.A.map(a => '<i>' + a.tag + '</i><b>' + a.t + '</b><u>' + a.d + '</u>').join('');
  sets.article_cards = untranslated(parts + '<h2>บทความที่น่าอ่าน</h2><p>เรื่องที่ลูกค้าถามบ่อย เขียนจากเงื่อนไขสัญญาจริงและมุมมองแพทย์ เลื่อนดูได้เลย</p><span>อ่านต่อ →</span>');
  sets.static_html = untranslated(html);
}

{
  // หน้าวางแผนภาษี วาดด้วย JS ทั้งหน้า จึงจำลองหลายสถานะ: ว่าง ข้อมูลตัวอย่าง ปุ่มลองวางแผน ภาษีวิธีที่ 2 และเงินปันผล
  const rulesTxt = readFileSync(new URL('../data/tax-rules.json', import.meta.url), 'utf8');
  const els = {};
  const mk = id => (els[id] = els[id] || {id, innerHTML:'', hidden:false, scrollIntoView(){}, contains(){ return false; }});
  class XHR { open(){} send(){ this.status = 200; this.responseText = rulesTxt; } }
  const c = { document:{ getElementById: mk, activeElement:null, querySelectorAll: () => [] }, XMLHttpRequest: XHR,
    plannerEscapeHtml: x => String(x), DATA_VERSION:'t', setTimeout: () => 0, clearTimeout(){} };
  vm.createContext(c);
  const cut = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i); return html.slice(i, j); };
  vm.runInContext(cut('function fmt(n){', '\n}\n') + '\n}\n' + cut('function hintIcon(', '\n}\n') + '\n}\n'
    + cut('let TAX_RULES = null;', '/* ---------- หน้าค้นหาโรงพยาบาลคู่สัญญา'), c);
  const snap = [];
  const run = code => { vm.runInContext(code, c); snap.push(['taxContent','taxResult','taxTry','taxTryOut'].map(k => mk(k).innerHTML).join('')); };
  run('renderTaxPage()');
  run('taxFillSample()');
  run("taxTryFill('next')");
  run("taxTryFill('full')");
  run("taxClear(); taxState.mode='full'; taxState.income.s40_6={amount:2000000,option:'medical',wht:60000}; Object.assign(taxState.deductions,{life:100000,pensionInsurance:200000,rmf:300000,thaiEsg:300000}); renderTaxPage();");
  run("taxClear(); taxState.mode='full'; taxState.dividend={amount:50000,rateId:'r30',mode:'exclude'}; taxState.income.s40_1={amount:500000,wht:30000}; renderTaxPage();");
  sets.tax_page = untranslated(snap.join('\n'));
}

{
  // หน้าวางแผนเกษียณ: เคสตั้งต้น มีรายได้หลังเกษียณ และเคสที่เงินพอแล้ว
  const els = {};
  const mk = id => (els[id] = els[id] || {id, innerHTML:'', textContent:''});
  const c = { document:{ getElementById: mk, querySelector: () => null }, plannerEscapeHtml: x => String(x),
    setTimeout: () => 0, clearTimeout(){}, currentBEYear: () => 2569 };
  vm.createContext(c);
  const cut = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i); return html.slice(i, j); };
  vm.runInContext(cut('function fmt(n){', '\n}\n') + '\n}\n' + cut('function hintIcon(', '\n}\n') + '\n}\n'
    + cut('/* ---------- หน้าวางแผนเกษียณ', '/* ---------- หน้าค้นหาโรงพยาบาลคู่สัญญา'), c);
  const snap = [];
  const run = code => { vm.runInContext(code, c); snap.push(['retireContent','rtYears','rtNeed','rtAssets','rtPvd','rtIncome','rtSummary'].map(k => mk(k).innerHTML).join('')); };
  run('renderRetirePage()');
  run("retireState.medicalYear=30000; retireAddIncome('sso'); retireAddIncome('gov'); retireAddIncome('annuity'); retireAddIncome('rent'); retireAddRow('incomes'); renderRetirePage();");
  run("retireState.assets[0].pv=90000000; renderRetirePage();");
  run("retireState.age=70; retireState.assets[0].pv=0; renderRetirePage();");
  sets.retire_page = untranslated(snap.join('\n'));
}

{
  // หน้ารีวิวกรมธรรม์: เช็กเอง (ว่าง ตัวอย่าง ทุกแบบประกันสุขภาพ) และกรอกจากเล่ม (ทุกประเภทสัญญาหลักและสัญญาเพิ่มเติม)
  const rulesTxt = readFileSync(new URL('../data/review-rules.json', import.meta.url), 'utf8');
  const els = {};
  const mk = id => (els[id] = els[id] || {id, innerHTML:'', textContent:''});
  class XHR { open(){} send(){ this.status = 200; this.responseText = rulesTxt; } }
  const c = { document:{ getElementById: mk, querySelector: () => null }, XMLHttpRequest: XHR, DATA_VERSION:'t',
    plannerEscapeHtml: x => String(x), setTimeout: () => 0, clearTimeout(){}, currentBEYear: () => 2569 };
  vm.createContext(c);
  const cut = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i); return html.slice(i, j); };
  vm.runInContext(cut('function fmt(n){', '\n}\n') + '\n}\n' + cut('function hintIcon(', '\n}\n') + '\n}\n'
    + cut('/* ---------- หน้าวางแผนเกษียณ', '/* ---------- หน้าค้นหาโรงพยาบาลคู่สัญญา'), c);
  const snap = [];
  const run = code => { vm.runInContext(code, c); snap.push(mk('reviewContent').innerHTML + mk('reviewReport').innerHTML); };
  run('renderReviewPage()');
  run('reviewFillSample()');
  for(const t of ['none', 'lump', 'unknown']) run(`reviewState.q.healthType='${t}'; reviewState.q.healthLimit=5000000; reviewState.q.lifeSum=90000000; reviewState.q.ciSum=9000000; reviewState.q.paSum=1000; reviewState.q.premiumYear=900000; renderReviewPage();`);
  run("reviewReset(); reviewState.age=30; reviewState.monthlyIncome=20000; reviewState.q.healthType='lump'; reviewState.q.healthLimit=400000; reviewState.q.lifeSum=0; reviewState.q.paSum=0; reviewState.q.premiumYear=40000; reviewState.retireSaved=99000000; renderReviewPage();");
  run('reviewFillSampleDetail()');
  run("reviewState.name='x'; reviewState.policies[0].type='ul'; reviewState.policies[1].type='annuity'; reviewState.policies[1].pensionYear=50000; reviewAddPolicy(); reviewState.policies[2].type='standalone'; reviewState.policies[2].riders=Object.keys(REVIEW_RIDER_TYPES).map(t=>({type:t,amount:1000,room:0,endAge:null,premium:10})); reviewState.groupIpd=100; reviewState.groupLife=100; renderReviewPage();");
  run("for(const t of Object.keys(REVIEW_POLICY_TYPES)){ reviewAddPolicy(); reviewState.policies[reviewState.policies.length-1].type=t; } renderReviewPage();");
  sets.review_page = untranslated(snap.join('\n'));
}

{
  // หน้าเปรียบเทียบแผน: ตารางความคุ้มครอง สรุปเบี้ย ตารางเบี้ย รายการสัญญา และแถบในหน้าคำนวณ
  const RATES = JSON.parse(readFileSync(new URL('../data/premium-rates.json', import.meta.url), 'utf8'));
  const cut = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i); return html.slice(i, j); };
  const els = {};
  const mk = id => (els[id] = els[id] || {id, innerHTML:'', remove(){}});
  const c = { RATES, DATA_VERSION:'t', localStorage:{getItem:()=>null,setItem(){}}, plannerEscapeHtml: x => String(x), i18nT: x => x, i18nEN: () => false,
    mainPlanDisplayName: () => 'คุ้มครองตลอดชีพ 99/99', renderBenefitTable: () => '', currentBEYear: () => 2569,
    PAYMENT_FREQUENCIES:{annual:{label:'รายปี',periods:1},monthly:{label:'รายเดือน',periods:12}},
    paymentFrequencyInfo: v => v === 'monthly' ? {label:'รายเดือน',periods:12} : {label:'รายปี',periods:1},
    document:{getElementById: mk}, RIDER_PREMIUM_ADJUST_NOTE:'' };
  vm.createContext(c);
  vm.runInContext([cut('function fmt(n){', '\nfunction currentBEYear'), cut('const DHL_DEDUCT_LABELS = {', 'function rebuildDhlOptions'),
    cut('const EHP_REGIONS = {', 'function healthRiderPremium'), cut('const CAREPLUS_PLAN_NAMES', '\nconst CAREPLUS_SUM_LABEL'), cut('const CAREPLUS_SUM_LABEL', '\n'),
    cut('function carePlusLinkText(){', 'const PLAN_COVER_IMAGES'), cut('function benefitRowKey(label){', 'const DHL_COMPARE_TIERS'),
    cut('const DHL_COMPARE_TIERS', 'const COMPARE_SELECTABLE_IDS'), cut('const COMPARE_ROW_DEFS = [', '/* หัวข้อด้านซ้ายของตารางเปรียบเทียบ'),
    cut('/* ---------- หน้าเปรียบเทียบแผน (แพ็กเกจ)', '/* ---------- หน้าวางแผนเกษียณ (Expense Method)')].join('\n'), c);
  const base = o => Object.assign({mainPlan:'99_99', mainCapital:50000, healthList:[], opdList:[], useCareplus:false, careplusPlans:[], careplusSum:'5m', dcareSelections:[], paPlan:'none'}, o);
  const rows = [44, 45].map((age, i) => ({age, policyYear:i+1, values:{main:890}, installmentTotal:890, annualPayable:890, cumulative:890*(i+1)}));
  const T = (periods) => ({entryAge:44, endAge:45, rows, cols:[{key:'main', label:'คุ้มครองตลอดชีพ 99/99'}], paymentInfo: periods === 1 ? {label:'รายปี',periods:1} : {label:'รายเดือน',periods:12}});
  const res = [
    {plan:{name:''}, issues:[], T:T(1), inp: base({healthList:[{type:'ehp',plan:'20m',region:'asia'}], opdList:[{type:'krang',plan:'2000'}], useCipc:true, cipcCapital:1000000, paPlan:'1', useHb:true, hbAmount:1000})},
    {plan:{name:''}, issues:[], T:T(12), inp: base({healthList:[{type:'dhl',sum:'5m',mode:'deduct',deduct:'d30k'}], useCareplus:true, careplusPlans:['ca','ckd'], opdList:[{type:'mao',plan:'20000'}], useMci:true, mciCapital:500000, useTpd:true, tpdCapital:500000})},
    {plan:{name:''}, issues:['x'], T:null, inp: base({healthList:[{type:'ehp',plan:'100m',region:'thailand'}], useCareplus:true, careplusPlans:['cackd'], useCancer:true, cancerPlan:'1m', useDiabetes:true, diabetesCapital:100000})},
    {plan:{name:''}, issues:[], T:T(1), inp: base({})},
  ];
  const parts = [c.pkgCoverageTable(res), c.pkgSummaryTable(res), c.pkgPremiumTable(res[0]), c.pkgPremiumTable(res[1]),
    res.map(r => c.pkgContractList(r.inp).map(x => '<li>' + x + '</li>').join('')).join('')];
  vm.runInContext("pkgState.profile = {gender:'f', birthYear:2530, occupationClass:'2', paymentFrequency:'monthly'};", c);
  parts.push('<p>' + c.pkgProfileText() + '</p>');
  c.pkgRenderCalcBar(); parts.push(mk('pkgCalcBar').innerHTML);
  vm.runInContext('pkgEdit = {index:0}; pkgRenderCalcBar();', c); parts.push(mk('pkgCalcBar').innerHTML);
  vm.runInContext('pkgEdit = {index:-1}; pkgRenderCalcBar();', c); parts.push(mk('pkgCalcBar').innerHTML);
  // ชุดเปรียบเทียบของใคร: ผูกกับแผนที่บันทึก / ยังไม่ผูก / ชุดก่อนหน้าให้กู้คืน
  c.SP = {signedIn: true, plans: []}; c.spFetch = async () => ({});
  c.localStorage = {getItem: k => k === 'dg_pkg_compare_prev_v1' ? JSON.stringify({profile: {gender:'m', birthYear:2528}, plans:[{state:{}}]}) : null, setItem(){}, removeItem(){}};
  vm.runInContext("pkgEdit = null; pkgState.plans = [{id:'p1', name:'', state:{}}]; pkgState.owner = {id:'abcdefgh', name:'x'}; pkgSyncFail = true; pkgRenderCalcBar();", c);
  parts.push(mk('pkgCalcBar').innerHTML, c.pkgOwnerHtml());
  vm.runInContext("pkgState.owner = null; pkgSyncFail = false;", c);
  parts.push(c.pkgOwnerHtml());
  sets.pkg_compare = untranslated(parts.join('\n'));
}

// ตัวแยกแท็กแบบง่ายสะดุดที่ "=>" ในแอตทริบิวต์ onclick ของลิงก์คู่มือ (ข้อความจริงมีคำแปลแล้ว) จึงข้ามบรรทัดที่เป็นโค้ด
for (const [name, all] of Object.entries(sets)) {
  const missing = all.filter(s => !/scrollIntoView/.test(s));
  test(`EN ครบทุกข้อความ: ${name}`, () => {
    assert.ok(Object.keys(sets).length >= 10, "ดึงชุดข้อความได้ไม่ครบ");
    assert.deepEqual(missing.slice(0, 5), [], `${name} ยังไม่มีคำแปล ${missing.length} ข้อความ เช่น: ${missing.slice(0, 3).join(" | ")}`);
  });
}
