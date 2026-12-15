/* วางข้อมูลลงใบคำขอเอาประกันชีวิตจริงของเมืองไทยประกันชีวิต (แบบที่ 1, 9 หน้า)
   พิกัดเป็น pt วัดจากมุมซ้ายบนของหน้า A4 (595.28 x 841.89) */
async function buildAppPdf(R, tplBytes, fontBytes, PDFLib, fontkit) {
  const {PDFDocument, rgb, pushGraphicsState, popGraphicsState, rectangle, clip: clipOp, endPath} = PDFLib;
  const src = await PDFDocument.load(tplBytes);
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontBytes, {subset: true});
  const H = 841.89, PW = 595.28, INK = rgb(0.05, 0.15, 0.55);
  /* ทุกอย่างที่วาดบนใบคำขอเก็บเป็นคำสั่งไว้ก่อน แล้วค่อยจัดหน้า (ตารางยืดได้ / ข้อที่ล้นย้ายขึ้นหน้าใหม่ทั้งข้อ) */
  const ops = []; let curB = null;
  const op = (p, y, draw) => ops.push({p, b: curB, y, draw});
  /* ข้อที่มีตาราง: ช่วงของข้อ (y0-y1), แถวเดิมในกระดาษ, แถวต้นแบบที่ใช้ปั๊มเพิ่ม (band) */
  const BLOCKS = {
    2: [{id: null, y0: 0, y1: 476}, {id: 'ben', y0: 476, y1: 590, rows: [[531, 546.5], [546.5, 564], [564, 580.5]], band: [546.5, 564]},
        {id: 'q6', y0: 590, y1: 712, rows: [[656, 670], [670, 687.5], [687.5, 704]], band: [670, 687.5]},
        {id: 'q7', y0: 712, y1: 820, rows: [[778.5, 795], [795, 812.5]], band: [795, 812.5]}],
    3: [{id: null, y0: 0, y1: 380}, {id: 'q13', y0: 380, y1: 722, rows: [[654, 673], [673, 692.5], [692.5, 710.5]], band: [673, 692.5]}],
    4: [{id: 'q14', y0: 8, y1: 350, rows: [[298, 321.5], [321.5, 342]], band: [321.5, 342]},
        {id: 'q15', y0: 350, y1: 512, rows: [[461.5, 483], [483, 504]], band: [483, 504]},
        {id: 'q16', y0: 512, y1: 812, rows: [[750, 778.5], [778.5, 800]], band: [778.5, 800]}]};
  const BI = {}; Object.keys(BLOCKS).forEach(p => BLOCKS[p].forEach(b => { if (b.id) { b.p = +p; b.extra = 0; BI[b.id] = b; } }));
  const LIMIT = 815, TOP = 22, FOOT = [820, H];
  /* แถวที่ i ของตาราง: แถวเดิมก่อน แล้วต่อแถวใหม่ลงไป; คืน null ถ้ายาวเกินหนึ่งหน้า */
  function rowAt(id, i) {
    const b = BI[id]; if (i < b.rows.length) return b.rows[i];
    const rh = b.band[1] - b.band[0], k = i - b.rows.length, ext = b.rows[b.rows.length - 1][1];
    if ((b.y1 - b.y0) + (k + 1) * rh > LIMIT - TOP) return null;
    b.extra = Math.max(b.extra, k + 1); return [ext + k * rh, ext + (k + 1) * rh];
  }
  const V = R.v, notes = [];
  const val = k => (V[k] == null ? '' : String(V[k]).trim());
  const MON = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
  const dParts = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? {d: +m[3], m: +m[2], y: +m[1] + 543} : null; };
  const thDate = s => { const p = dParts(s); return p ? `${String(p.d).padStart(2,'0')}/${String(p.m).padStart(2,'0')}/${p.y}` : ''; };
  const ageOf = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m) return ''; const n = new Date(); let a = n.getFullYear() - m[1]; if (n.getMonth() + 1 < +m[2] || (n.getMonth() + 1 == +m[2] && n.getDate() < +m[3])) a--; return String(a); };
  const tel = t => { const d = String(t || '').replace(/\D/g, ''); if (!d) return t || ''; if (/^02/.test(d) && d.length === 9) return d.slice(0, 2) + '-' + d.slice(2, 5) + '-' + d.slice(5); if (d.length === 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6); if (d.length === 9) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6); return t; };
  const W = (t, sz) => font.widthOfTextAtSize(t, sz);

  /* ข้อความบรรทัดเดียวในช่องกว้าง x0..x1 ย่อฟอนต์ได้ถึง 6pt ถ้ายังไม่พอให้ตัดและไปแสดงเต็มในเอกสารแนบ */
  function T(p, x0, x1, y, text, o = {}) {
    text = String(text == null ? '' : text).replace(/\s+/g, ' ').trim(); if (!text) return;
    let sz = o.size || 9.5; const w = x1 - x0 - 2;
    while (W(text, sz) > w && sz > 6) sz -= 0.25;
    let t = text;
    if (W(t, sz) > w) { while (t.length && W(t + '…', sz) > w) t = t.slice(0, -1); t += '…'; if (o.label) notes.push([o.label, text]); }
    let x = x0 + 1; if (o.center) x = (x0 + x1 - W(t, sz)) / 2;
    const yy = y + (o.box ? 0 : 2); op(p, yy, (pg, Y) => pg.drawText(t, {x, y: H - Y, size: sz, font, color: INK}));
  }
  /* ข้อความหลายบรรทัดในเซลล์ตาราง */
  function C(p, x0, x1, yTop, yBot, text, label) {
    text = String(text || '').replace(/\s+/g, ' ').trim(); if (!text) return;
    const w = x1 - x0 - 4, h = yBot - yTop - 2;
    for (let sz = 8; sz >= 5.5; sz -= 0.25) {
      const lh = sz * 1.15, max = Math.max(1, Math.floor(h / lh)); const lines = wrap(text, sz, w);
      if (lines.length <= max || sz <= 5.5) {
        let ls = lines.slice(0, max); if (lines.length > max) { ls[max - 1] = clip(ls[max - 1] + '…', sz, w); notes.push([label, text]); }
        const total = ls.length * lh; let y = yTop + (h - total) / 2 + sz * 0.95 + 1;
        ls.forEach(l => { op(p, y, (pg, Y) => pg.drawText(l, {x: x0 + 2, y: H - Y, size: sz, font, color: INK})); y += lh; });
        return;
      }
    }
  }
  function clip(t, sz, w) { while (t.length > 1 && W(t, sz) > w) t = t.slice(0, -2) + '…'; return t; }
  function wrap(text, sz, w) {
    const words = text.split(' '), out = []; let cur = '';
    const push = s => { while (W(s, sz) > w) { let i = s.length; while (i > 1 && W(s.slice(0, i), sz) > w) i--; out.push(s.slice(0, i)); s = s.slice(i); } return s; };
    words.forEach(wd => { const t = cur ? cur + ' ' + wd : wd; if (W(t, sz) <= w) cur = t; else { if (cur) out.push(cur); cur = push(wd); } });
    if (cur) out.push(cur); return out;
  }
  function X(p, x, y) { const o = {thickness: 1.4, color: INK}; op(p, y, (pg, Y) => {
    pg.drawLine({start: {x: x - 3.6, y: H - Y + 0.2}, end: {x: x - 1, y: H - Y - 3}, ...o});
    pg.drawLine({start: {x: x - 1.2, y: H - Y - 3}, end: {x: x + 4.2, y: H - Y + 4.2}, ...o}); }); }
  const tick = (p, x, y, on) => { if (on) X(p, x, y); };
  /* ตัวอักษรทีละช่อง */
  function boxes(p, xs, y, s) { [...s].forEach((c, i) => { if (xs[i] != null) T(p, xs[i] - 6, xs[i] + 6, y, c, {center: true, size: 10, box: true}); }); }

  const title = (t, o) => t === 'อื่นๆ (ยศ/ตำแหน่ง)' ? o : t;
  const fullName = `${title(val('title'), val('titleOther'))}${val('fname')} ${val('lname')}`.trim();
  const addrObj = pre => ({house: val(pre + '_house'), moo: val(pre + '_moo'), village: val(pre + '_village'), soi: val(pre + '_soi'), road: val(pre + '_road'), tam: val(pre + '_tam'), amp: val(pre + '_amp'), prov: val(pre + '_prov'), zip: val(pre + '_zip'), tel: tel(val(pre + '_tel'))});
  const addrLine = a => [a.house, a.moo && 'หมู่ ' + a.moo, a.village, a.soi && 'ซ.' + a.soi, a.road && 'ถ.' + a.road, a.tam && 'ต./แขวง ' + a.tam, a.amp && 'อ./เขต ' + a.amp, a.prov && 'จ.' + a.prov, a.zip].filter(Boolean).join(' ');
  const reg = addrObj('reg');
  const cur = val('curAddr') === 'ที่อยู่อื่นๆ' ? addrObj('cur') : reg;
  const work = val('workAddr') === 'ที่อยู่อื่นๆ' ? addrObj('work') : Object.assign({}, val('workAddr') === 'เหมือนที่อยู่ปัจจุบัน' ? cur : reg, {tel: ''});

  /* ===== หน้า 1 ===== */
  T(1, 248, 578, 221.0, fullName, {label: 'ชื่อ-นามสกุล'});
  T(1, 258, 578, 239.5, `${val('fnameEn')} ${val('lnameEn')}`, {label: 'ชื่อภาษาอังกฤษ'});
  tick(1, 71.5, 270.5, val('sex') === 'ชาย'); tick(1, 113, 270.5, val('sex') === 'หญิง');
  T(1, 189, 292, 276.0, val('nation') === 'ไทย' ? 'ไทย' : val('nationOther'));
  T(1, 312, 333, 276.0, ageOf(val('dob')), {center: true});
  const db = dParts(val('dob'));
  if (db) { T(1, 383, 401, 276.0, db.d, {center: true}); T(1, 428, 507, 276.0, MON[db.m - 1], {center: true}); T(1, 527, 578, 276.0, db.y, {center: true}); }
  const expTxt = V.idLifetime ? 'ตลอดชีพ' : thDate(val('idExp'));
  if (val('nation') === 'ไทย') {
    X(1, 138.5, 287);
    const id = val('idno').replace(/\D/g, ''); boxes(1, Array.from({length: 13}, (_, i) => 268.5 + i * 13.08), 291, id);
    T(1, 486, 578, 293.0, expTxt);
  } else {
    X(1, 138.5, 304.5); T(1, 238, 432, 312.0, val('passport')); T(1, 486, 578, 312.0, expTxt);
  }
  const MS = {'โสด': 114.5, 'สมรส': 156, 'หม้าย': 209, 'หย่า': 264}; if (MS[val('marital')]) X(1, MS[val('marital')], 341.5);
  // ทะเบียนบ้าน
  T(1, 98, 184, 396.5, reg.house); T(1, 244, 472, 396.5, reg.village); T(1, 496, 568, 396.5, reg.moo);
  T(1, 99, 217, 414.5, reg.soi); T(1, 240, 352, 414.5, reg.road); T(1, 396, 568, 414.5, reg.tam);
  T(1, 99, 217, 432.5, reg.amp); T(1, 244, 352, 432.5, reg.prov); T(1, 404, 462, 432.5, reg.zip); T(1, 509, 568, 432.5, reg.tel);
  if (val('nation') !== 'ไทย') T(1, 255, 568, 455.5, val('nationOther'));
  // ที่ทำงาน
  T(1, 115, 296, 477.0, V.noWorkName ? '-' : val('workName'), {label: 'สถานที่ทำงาน'});
  T(1, 86, 184, 494.0, work.village); T(1, 206, 251, 494.0, work.house); T(1, 270, 296, 494.0, work.moo);
  T(1, 98, 162, 511.0, work.soi); T(1, 203, 296, 511.0, work.road);
  T(1, 106, 184, 528.0, work.tam); T(1, 229, 296, 528.0, work.amp);
  T(1, 87, 184, 544.5, work.prov); T(1, 236, 296, 544.5, work.zip);
  T(1, 124, 296, 562.0, work.tel);
  // ที่อยู่ปัจจุบัน
  if (val('curAddr') === 'ที่อยู่อื่นๆ') {
    X(1, 509.5, 477.5);
    T(1, 367, 420, 495.0, cur.house); T(1, 475, 572, 495.0, cur.village);
    T(1, 351, 374, 512.0, cur.moo); T(1, 414, 487, 512.0, cur.soi); T(1, 506, 572, 512.0, cur.road);
    T(1, 377, 457, 529.0, cur.tam); T(1, 499, 572, 529.0, cur.amp);
    T(1, 359, 457, 545.5, cur.prov); T(1, 509, 572, 545.5, cur.zip); T(1, 382, 572, 563.0, cur.tel);
  } else X(1, 386.5, 477.5);
  // จัดส่งเอกสาร
  ({'เหมือนที่อยู่ตามทะเบียนบ้าน': () => X(1, 65, 594.5), 'เหมือนที่อยู่ที่ทำงาน': () => X(1, 65, 609.5), 'เหมือนที่อยู่ปัจจุบัน': () => X(1, 65, 624.5)}[val('mailAddr')] || (() => {}))();
  // มือถือ อีเมล
  const mob = val('phone').replace(/\D/g, '');
  boxes(1, [405, 419.5, 434, 459.5, 474, 488.5, 512, 526.5, 541, 555.5], 611.5, mob);
  T(1, 356, 572, 626.5, val('email'));
  // รูปแบบกรมธรรม์ / เอกสารการรับเงิน
  if (val('policyForm')) X(1, val('policyForm') === 'แบบกระดาษ' ? 68 : 173, 661.5);
  if (val('receiptForm')) X(1, val('receiptForm') === 'แบบกระดาษ' ? 68 : 173, 704.5);
  // อาชีพ
  T(1, 94, 292, 754.5, val('occupation'), {label: 'อาชีพประจำ'});
  T(1, 224, 292, 769.5, val('jobDesc'), {label: 'ลักษณะงานที่ทำ'});
  T(1, 89, 272, 799.5, val('income'));
  if (V.hasOtherJob) { T(1, 380, 560, 755.0, val('occupation2'), {label: 'อาชีพอื่น'}); T(1, 369, 527, 800.0, val('income2')); }

  /* ===== หน้า 2 : ส่วนแบบประกัน/การชำระเบี้ย เว้นว่าง ===== */
  if (val('selfPay') === 'ใช่') X(2, 45, 433.5);
  else if (val('selfPay') === 'ไม่ใช่') {
    X(2, 45, 451.5);
    T(2, 207, 362, 468.5, `${title(val('pTitle'), val('pTitleOther'))}${val('pFname')} ${val('pLname')}`, {label: 'ผู้ชำระเบี้ย'});
    T(2, 373, 394, 468.5, ageOf(val('pDob')), {center: true});
    T(2, 433, 486, 468.5, val('pOcc'), {label: 'อาชีพผู้ชำระเบี้ย'});
    T(2, 539, 578, 468.5, val('pRel'), {label: 'ความสัมพันธ์ผู้ชำระเบี้ย'});
  }
  // ข้อ 5 ผู้รับประโยชน์ (ตารางยืดได้)
  curB = 'ben';
  const ben = val('benWant') === 'ต้องการระบุ' ? (R.rep.ben || []) : [];
  const eq = !!V.benEqual;
  ben.forEach((b, i) => {
    const nm = b.type === 'องค์กร' ? b.org : `${b.fname || ''} ${b.lname || ''}`.trim();
    const ad = b.hasAddr ? addrLine({house: b.a_house, moo: b.a_moo, village: b.a_village, soi: b.a_soi, road: b.a_road, tam: b.a_tam, amp: b.a_amp, prov: b.a_prov, zip: b.a_zip}) : '';
    const pct = eq ? 'เท่ากัน' : (b.pct ? b.pct + '%' : '');
    const r = rowAt('ben', i);
    if (r) { const [a, z] = r;
      C(2, 38, 162, a, z, nm, 'ผู้รับประโยชน์ ' + (i + 1)); C(2, 190, 251, a, z, b.type === 'องค์กร' ? '' : b.rel, 'ความสัมพันธ์');
      C(2, 357, 524, a, z, ad, 'ที่อยู่ผู้รับประโยชน์ ' + (i + 1)); C(2, 524, 576, a, z, pct, '%');
    } else notes.push(['ผู้รับประโยชน์ลำดับ ' + (i + 1), [nm, b.type, b.rel, pct, ad].filter(Boolean).join(' | ')]);
  });
  if (val('benWant') === 'ไม่ต้องการระบุ') C(2, 38, 524, 531, 546.5, 'ไม่ประสงค์ระบุผู้รับประโยชน์ (เป็นไปตามเงื่อนไขกรมธรรม์)');
  // ข้อ 6 ประกันอื่น
  curB = 'q6';
  if (val('q8') === 'ไม่มี') X(2, 47, 612.5);
  if (val('q8') === 'มี') { X(2, 103, 612.5);
    (R.rep.q8 || []).forEach((q, i) => {
      const r = rowAt('q6', i);
      if (r) { const [a, z] = r;
        C(2, 38, 170, a, z, q.company + (q.note ? ` (${q.note})` : ''), 'ประกันอื่น ' + (i + 1));
        C(2, 170, 245, a, z, q.life); C(2, 245, 330, a, z, q.ci); C(2, 330, 406, a, z, q.pa); C(2, 406, 488, a, z, q.hb); C(2, 488, 576, a, z, q.status);
      } else notes.push(['ประกันอื่นลำดับ ' + (i + 1), [q.company, q.life && 'ชีวิต ' + q.life, q.ci && 'โรคร้ายแรง ' + q.ci, q.pa && 'อุบัติเหตุ ' + q.pa, q.hb && 'ชดเชยรายวัน ' + q.hb, q.status, q.note].filter(Boolean).join(' | ')]);
    });
  }
  // ข้อ 7 ถูกปฏิเสธ
  curB = 'q7';
  if (val('q9') === 'ไม่เคย') X(2, 46.5, 748.5);
  if (val('q9') === 'เคย') { X(2, 103.5, 748.5);
    (R.rep.q9 || []).forEach((q, i) => {
      const r = rowAt('q7', i);
      if (r) { const [a, z] = r; C(2, 38, 213, a, z, q.company); C(2, 213, 429, a, z, [q.reason, q.note].filter(Boolean).join(' - '), 'สาเหตุถูกปฏิเสธ'); C(2, 429, 576, a, z, thDate(q.date)); }
      else notes.push(['ประวัติถูกปฏิเสธลำดับ ' + (i + 1), [q.company, q.reason, q.note, thDate(q.date)].filter(Boolean).join(' | ')]);
    });
  }
  curB = null;
  /* ===== หน้า 3 : พฤติกรรม ส่วนสูง น้ำหนัก ครอบครัว อาการ ===== */
  // ข้อ 8 สารเสพติด (q4)
  if (val('q4') === 'ไม่เสพ/ไม่เคยเสพ') X(3, 48, 43.5);
  if (val('q4') === 'เสพ/เคยเสพ') { X(3, 48, 60.5);
    T(3, 169, 296, 60.5, val('q4type')); T(3, 181, 296, 76.0, [val('q4qty'), val('q4unit')].filter(Boolean).join(' '));
    T(3, 180, 248, 91.0, val('q4freq'), {center: true}); T(3, 194, 286, 106.0, val('q4yrs'), {center: true});
    if (V.q4quit) { X(3, 156, 120.5); T(3, 217, 294, 121.0, thDate(val('q4quitDate'))); }
  }
  // ข้อ 9 แอลกอฮอล์ (q2)
  if (val('q2') === 'ไม่ดื่ม/ไม่เคยดื่ม') X(3, 329, 43.5);
  if (val('q2') === 'ดื่ม/เคยดื่ม') { X(3, 329, 60.5);
    T(3, 444, 576, 61.0, val('q2type')); T(3, 481, 541, 76.0, val('q2qty'), {center: true});
    T(3, 474, 528, 91.0, val('q2freq'), {center: true}); T(3, 484, 566, 106.0, val('q2yrs'), {center: true});
    if (V.q2quit) { X(3, 425, 120.5); T(3, 479, 576, 121.0, thDate(val('q2quitDate'))); }
  }
  // ข้อ 10 บุหรี่ (q3)
  if (val('q3') === 'ไม่สูบ/ไม่เคยสูบ') X(3, 48, 156.5);
  if (val('q3') === 'สูบ/เคยสูบ') { X(3, 48, 174);
    T(3, 181, 263, 173.5, val('q3qty'), {center: true}); T(3, 191, 286, 189.5, val('q3yrs'), {center: true});
    if (V.q3quit) { X(3, 156, 204); T(3, 217, 294, 205.5, thDate(val('q3quitDate'))); }
  }
  // ข้อ 11 ส่วนสูง น้ำหนัก
  T(3, 334, 417, 141.0, val('height'), {center: true}); T(3, 486, 556, 141.0, val('weight'), {center: true});
  if (val('q1') === 'ไม่เปลี่ยน') X(3, 329, 173.5);
  if (val('q1') === 'เปลี่ยน') { X(3, 329, 189);
    if (val('q1dir') === 'เพิ่มขึ้น') { X(3, 449, 189.5); T(3, 487, 556, 189.5, val('q1kg'), {center: true}); }
    if (val('q1dir') === 'ลดลง') { X(3, 449, 204.5); T(3, 487, 556, 205.5, val('q1kg'), {center: true}); }
    T(3, 449, 576, 222.0, val('q1cause') === 'อื่นๆ' || /อื่น/.test(val('q1cause')) ? (val('q1causeOther') || val('q1cause')) : val('q1cause'), {label: 'สาเหตุน้ำหนักเปลี่ยน'});
  }
  // ข้อ 12 ครอบครัว
  if (val('q10') === 'ไม่เป็น') X(3, 48, 330.5);
  if (val('q10') === 'เป็น') { X(3, 48, 348);
    const fam = (R.lists.q10d || []).join(', ');
    T(3, 389, 576, 348.5, fam, {size: 8.5, label: 'โรคในครอบครัว'}); T(3, 38, 576, 369.5, val('q10who'), {size: 8.5, label: 'บุคคลในครอบครัวที่เป็น'});
  }
  // ข้อ 13 อาการ (q5)
  curB = 'q13';
  const Q13 = {'การมองเห็นผิดปกติ': [56, 476.5], 'กล้ามเนื้ออ่อนแรง': [56, 492.5], 'มีพัฒนาการช้า': [56, 508.5], 'ปวดศีรษะรุนแรงเรื้อรัง': [56, 524.5], 'ร่างกายสูญเสียประสาทรับความรู้สึก': [56, 540.5], 'ไอเรื้อรัง': [56, 556.5], 'ไอเป็นเลือด': [56, 572.5], 'เหนื่อยง่ายผิดปกติ': [56, 588.5], 'เจ็บหรือแน่นหน้าอก': [56, 604.5], 'ใจสั่น': [56, 620.5],
    'ปวดท้องเรื้อรัง': [225, 476.5], 'อาเจียนหรือถ่ายเป็นเลือด': [225, 492.5], 'ท้องมาน': [225, 508.5], 'ท้องเสียเรื้อรัง': [225, 524.5], 'มีเลือดปนในปัสสาวะ': [225, 540.5], 'ปวดข้อเรื้อรัง': [225, 556.5], 'เคยพยายามทำร้ายร่างกายตนเอง': [225, 572.5], 'จ้ำเลือด': [225, 588.5], 'คลำพบก้อนเนื้อ': [225, 604.5],
    'อาการอ่อนเพลีย': [382, 505], 'ไข้เรื้อรัง': [382, 521], 'โรคผิวหนังเรื้อรัง': [382, 537], 'กำลังตั้งครรภ์': [470, 505], 'โรคแทรกซ้อน หรือภาวะแทรกซ้อนในการตั้งครรภ์และคลอดบุตร': [470, 522.5], 'เลือดออกผิดปกติทางช่องคลอด': [470, 569]};
  if (val('q5') === 'ไม่เคย/ไม่มี') X(3, 48, 452.5);
  if (val('q5') === 'เคย/มี') { X(3, 125, 452.5);
    (R.lists.q5 || []).forEach((it, i) => {
      const pos = Q13[it.name]; if (pos) X(3, pos[0], pos[1]);
      if (it.name === 'กำลังตั้งครรภ์') T(3, 508, 534, 504, it.ga, {center: true, size: 8.5});
      const st = [it.status, it.note].filter(Boolean).join(' - ');
      const r = rowAt('q13', i);
      if (r) { const [a, z] = r; C(3, 42, 245, a, z, it.name); C(3, 245, 354, a, z, thDate(it.date)); C(3, 354, 573, a, z, st, 'อาการปัจจุบัน: ' + it.name); }
      else notes.push(['ข้อ 13 ' + it.name, [thDate(it.date), st].filter(Boolean).join(' | ')]);
    });
  }

  /* ===== หน้า 4 : ข้อ 14 15 16 ===== */
  const colA = [58, 211, 340, 456], rowA = i => 76.5 + i * 19.1;
  const Q14 = [['โรคหลอดเลือดในสมอง', 'โรคอัมพฤกษ์/โรคอัมพาต', 'โรคพาร์กินสัน', 'โรคชัก'], ['โรคความจำเสื่อม', 'โรคความดันโลหิตสูง', 'โรคหัวใจ', 'โรคหลอดเลือด'], ['โรคปอดหรือปอดอักเสบ', 'โรคหอบหืด', 'โรควัณโรค', 'โรคแผลในทางเดินอาหาร'], ['โรคตับหรือทางเดินน้ำดี', 'โรคพิษสุราเรื้อรัง', 'ดีซ่าน', 'ม้ามโต'], ['โรคตับอ่อนอักเสบ', 'โรคไต', 'โรคข้ออักเสบ', 'โรคเก๊าท์'], ['โรคเบาหวาน', 'โรคไทรอยด์', 'โรคต่อมน้ำเหลืองโต', 'โรคเอสแอลอี'], ['เนื้องอก ก้อนหรือถุงน้ำ', 'โรคมะเร็ง', 'โรคจิตเวช', 'โรคซึมเศร้า'], ['โรคเอดส์ หรือ ภูมิคุ้มกันบกพร่อง', 'โรคกามโรค (ภายใน 2 ปี)', 'พิการทางร่างกาย', 'โรคเลือด'], ['โรคหนังแข็ง', 'โรคนิ่ว']];
  const pos14 = {}; Q14.forEach((r, i) => r.forEach((n, j) => pos14[n] = [colA[j], rowA(i)]));
  const diseaseRows = (p, id, items, qlabel) => items.forEach((it, i) => {
    const res = [it.status, it.note].filter(Boolean).join(' - '), hosp = [it.hospital, it.doctor && 'แพทย์ ' + it.doctor].filter(Boolean).join(' / ');
    const r = rowAt(id, i);
    if (r) { const [a, z] = r; C(p, 38, 155, a, z, it.name); C(p, 155, 305, a, z, thDate(it.date)); C(p, 305, 458, a, z, res, qlabel + ' ' + it.name + ' (ผล)'); C(p, 458, 577, a, z, hosp, qlabel + ' ' + it.name + ' (สถานพยาบาล)'); }
    else notes.push([qlabel + ' ' + it.name, [thDate(it.date), res, hosp].filter(Boolean).join(' | ')]);
  });
  curB = 'q14';
  if (val('q6') === 'ไม่เคย') X(4, 49, 38.5);
  if (val('q6') === 'เคย') { X(4, 125.5, 38.5);
    (R.lists.q6 || []).forEach(it => { const p = pos14[it.name]; if (p) X(4, p[0], p[1]); });
    diseaseRows(4, 'q14', R.lists.q6 || [], 'ข้อ 14');
  }
  curB = 'q15';
  if (val('q7') === 'ไม่เคย') X(4, 49, 420.5);
  if (val('q7') === 'เคย') { X(4, 131, 420.5);
    (R.rep.q7 || []).forEach((q, i) => {
      const nm = [q.type, q.detail].filter(Boolean).join(' '), res = [q.result, q.note].filter(Boolean).join(' - '), hosp = [q.hospital, q.doctor && 'แพทย์ ' + q.doctor].filter(Boolean).join(' / ');
      const r = rowAt('q15', i);
      if (r) { const [a, z] = r; C(4, 40, 182, a, z, nm, 'ข้อ 15 รายการ ' + (i + 1)); C(4, 182, 293, a, z, thDate(q.date)); C(4, 293, 458, a, z, res, 'ข้อ 15 ' + nm + ' (ผล)'); C(4, 458, 577, a, z, hosp, 'ข้อ 15 ' + nm + ' (สถานพยาบาล)'); }
      else notes.push(['ข้อ 15 ' + nm, [thDate(q.date), res, hosp].filter(Boolean).join(' | ')]);
    });
  }
  curB = 'q16';
  const colB = [58, 194, 310, 434], rowB = i => 602 + i * 18.5;
  const Q16 = [['ปวดศีรษะไมเกรน', 'ภูมิแพ้', 'ติดเชื้อในหูชั้นกลาง', 'ต่อมทอนซิลอักเสบเรื้อรัง'], ['ไซนัสอักเสบ', 'หลอดลมอักเสบเรื้อรัง', 'กรดไหลย้อน', 'ถุงน้ำดีอักเสบ'], ['ไส้เลื่อน', 'ริดสีดวงทวาร', 'ฝีคัณฑสูตร', 'กระดูกสันหลังเคลื่อน/คด/เสื่อม'], ['หมอนรองกระดูกเคลื่อนหรือทับเส้นประสาท', null, 'ข้อเสื่อม', 'เส้นเอ็นอักเสบเรื้อรัง'], ['เยื่อบุโพรงมดลูกเจริญผิดที่', 'ออทิสติก', 'สมาธิสั้น']];
  const pos16 = {}; Q16.forEach((r, i) => r.forEach((n, j) => { if (n) pos16[n] = [colB[j], rowB(i)]; })); pos16['สมาธิสั้น'] = [310, rowB(4)];
  if (val('q61') === 'ไม่เคย/ไม่มี') X(4, 49, 562.5);
  if (val('q61') === 'เคย/มี') { X(4, 131, 562.5);
    (R.lists.q61 || []).forEach(it => { const p = pos16[it.name]; if (p) X(4, p[0], p[1]); });
    diseaseRows(4, 'q16', R.lists.q61 || [], 'ข้อ 16');
  }
  curB = null;

  /* ===== หน้า 5 : ข้อ 17, FATCA, ภาษี ===== */
  T(5, 309, 572, 33.0, val('q11'), {size: 8.5, label: 'ข้อ 17 ข้อมูลเพิ่มเติม'});
  const us = val('fatca') === 'ใช่';
  if (val('fatca')) {
    const f1 = us ? val('f1') : 'ไม่มี', f2 = us ? val('f2') : 'ไม่เป็น', f3 = us ? val('f3') : 'ไม่มี', f4 = us ? val('f4') : 'ไม่มี';
    if (f1 === 'ไม่มี') X(5, 238.5, 126.5);
    if (f1 === 'มี') { X(5, 290, 126.5); const y = {'ถือสัญชาติอเมริกัน': 141.5, 'เกิดในประเทศสหรัฐอเมริกา': 155.5, 'ถือสัญชาติอเมริกันและเกิดในประเทศสหรัฐอเมริกา': 168.5}[val('f1t')]; if (y) X(5, 305, y); }
    const y2 = {'ไม่เป็น': 199.5, 'เป็น': 214.5, 'เคยเป็นและสิ้นผลบังคับ': 229}[f2]; if (y2) X(5, 68, y2);
    if (f2 !== 'ไม่เป็น') { T(5, 228, 412, 244.5, val('gcNo')); T(5, 484, 568, 244.5, thDate(val('gcExp')) || val('gcExp')); }
    X(5, f3 === 'มี' ? 509.5 : 456.5, 260.5); X(5, f4 === 'มี' ? 509.5 : 456.5, 278.5);
  }
  if (val('tax') === 'ประสงค์') X(5, 61, 471.5); if (val('tax') === 'ไม่ประสงค์') X(5, 61, 510.5);

  /* ===== หน้า 6 : ชื่อใต้ลายมือชื่อ ===== */
  T(6, 356, 532, 358.5, fullName, {center: true}); T(6, 356, 532, 706, fullName, {center: true});

  /* ===== หน้า 7-8 : ใบสมัครเมืองไทยสไมล์คลับ ===== */
  if (val('smile') === 'สนใจ') {
    T(7, 154, 347, 172.5, fullName); T(7, 409, 502, 172.5, thDate(val('dob')), {center: true}); T(7, 516, 562, 172.5, ageOf(val('dob')), {center: true});
    T(7, 261, 567, 194.5, val('nation') === 'ไทย' ? val('idno') : val('passport'));
    X(7, 45, 236.5);
    T(7, 104, 307, 348.5, val('phone')); T(7, 371, 567, 348.5, cur.tel || reg.tel); T(7, 114, 307, 370.5, work.tel); T(7, 339, 567, 370.5, val('email'));
    const m = val('marital'); if (m === 'โสด') X(7, 106.5, 391.5); else if (m === 'สมรส') X(7, 172.5, 391.5); else if (m) { X(7, 237, 391.5); T(7, 309, 567, 392.5, m); }
    T(7, 86, 124, 414.5, val('kids'), {center: true});
    const HB = [['ฟังเพลง/ชมคอนเสิร์ต', 'ชมการแสดง/ละครเวที', 'เล่นกีฬา/ฟิตเนส', 'ท่องเที่ยวในประเทศ'], ['ท่องเที่ยวต่างประเทศ', 'อ่านหนังสือ', 'สังสรรค์นอกบ้าน', 'ดูหนัง/ชมภาพยนตร์'], ['ช้อปปิ้ง', 'เลี้ยงสัตว์', 'แรลลี่/ผจญภัย', 'เล่นเกม/อินเตอร์เน็ต'], ['ดูดวง/ฮวงจุ้ย', 'ตกแต่งบ้านและสวน', 'ทำงานฝีมือ/ศิลปะ/ถ่ายภาพ', 'ไหว้พระ/ทำบุญ'], ['สปา/ดูแลสุขภาพ', 'แต่งหน้า/เสริมความงาม', 'ทำอาหาร/ทำขนม', 'เต้น/ลีลาศ'], ['ทำกิจกรรมร่วมกับครอบครัว', 'อื่นๆ (โปรดระบุ)']];
    const hx = [45, 187.5, 327.5, 470.5], hy = [455.5, 474.5, 493.5, 511.5, 531.5, 550.5];
    (R.lists.hobby || []).forEach(h => HB.forEach((r, i) => r.forEach((n, j) => { if (n === h) X(7, hx[j], hy[i]); })));
    if ((R.lists.hobby || []).includes('อื่นๆ (โปรดระบุ)')) T(7, 302, 567, 552.0, val('hobbyOther'));
    T(8, 300, 540, 496.5, fullName, {center: true});
  }
  [['mk1', 139.8], ['mk2', 190], ['mk3', 240.2]].forEach(([k, y]) => { if (val(k) === 'ยินยอม') X(8, 36.2, y); });

  /* ===== จัดหน้า: หน้าที่ไม่มีตารางล้นใช้หน้าเดิม / หน้าที่ล้นประกอบใหม่จากแถบของหน้าเดิม ===== */
  const embedded = {};
  const emb = async p => embedded[p] || (embedded[p] = await doc.embedPage(src.getPage(p - 1)));
  async function band(pg, p, y0, y1, outY) {           // วางแถบ y0-y1 ของหน้า p ลงที่ outY
    const e = await emb(p), h = y1 - y0;
    pg.pushOperators(pushGraphicsState(), rectangle(0, H - outY - h, PW, h), clipOp(), endPath());
    pg.drawPage(e, {x: 0, y: y0 - outY});
    pg.pushOperators(popGraphicsState());
  }
  const place = {};                                      // block id -> {pg, dy}
  const firstPage = {};
  const nSrc = src.getPageCount();
  for (let p = 1; p <= nSrc; p++) {
    const bl = BLOCKS[p], grow = bl && bl.some(b => b.id && b.extra > 0);
    if (!grow) { const [cp] = await doc.copyPages(src, [p - 1]); doc.addPage(cp); firstPage[p] = cp; continue; }
    let pg = doc.addPage([PW, H]); firstPage[p] = pg;
    await band(pg, p, FOOT[0], FOOT[1], FOOT[0]);       // ท้ายหน้า (เลขหน้า) อยู่ที่หน้าแรกของชุด
    let y = bl[0].y0;
    for (const b of bl) {
      const rh = b.band ? b.band[1] - b.band[0] : 0, E = (b.extra || 0) * rh, h = b.y1 - b.y0 + E;
      if (b.id && y + h > LIMIT) { pg = doc.addPage([PW, H]); y = TOP; }   // ข้อที่ล้น ขึ้นหน้าใหม่ทั้งข้อ
      if (!E) await band(pg, p, b.y0, b.y1, y);
      else {
        const ext = b.rows[b.rows.length - 1][1];
        await band(pg, p, b.y0, ext, y);
        for (let k = 0; k < b.extra; k++) await band(pg, p, b.band[0], b.band[1], y + (ext - b.y0) + k * rh);
        await band(pg, p, ext, b.y1, y + (ext - b.y0) + E);
      }
      if (b.id) place[b.id] = {pg, dy: y - b.y0};
      y += h;
    }
  }
  ops.forEach(o => {
    if (o.b && place[o.b]) o.draw(place[o.b].pg, o.y + place[o.b].dy);
    else o.draw(firstPage[o.p], o.y);
  });

  /* ===== เอกสารแนบ: ข้อมูลที่ไม่มีช่องในใบคำขอกระดาษ หรือยาวเกินช่อง ===== */
  const extra = [];
  extra.push(['การศึกษา', val('edu')], ['เคยมีกรมธรรม์/เคยชำระเบี้ย', val('hadPolicy') + ((R.lists.polStat || []).length ? ': ' + R.lists.polStat.join(', ') : '')], ['ข้อจำกัดในการสื่อสาร/ตัดสินใจ', val('commLimit')], ['วัตถุประสงค์การทำประกัน', (R.lists.purpose || []).join(', ')], ['แบบที่สนใจ/งบประมาณ', val('interest')], ['ภาษาของเอกสาร', val('docLang')]);
  if (val('crs')) { extra.push(['CRS (ถิ่นที่อยู่ทางภาษีประเทศอื่นนอกจากไทย/สหรัฐฯ)', val('crs')]);
    if (val('crs') === 'ใช่') { extra.push(['สถานที่เกิด', [val('birthCity'), val('birthCountry')].filter(Boolean).join(', ')]); (R.rep.crs || []).forEach((c, i) => extra.push(['CRS ประเทศ ' + (i + 1), c.country + ' · ' + (c.noTin ? 'ไม่มี TIN: ' + c.reason : 'TIN ' + c.tin)])); } }
  if (val('selfPay') === 'ไม่ใช่') extra.push(['วันเกิดผู้ชำระเบี้ย', thDate(val('pDob'))]);
  const all = extra.filter(r => r[1]).concat(notes.length ? [['— ข้อความเต็มของช่องที่ยาวเกินช่องในใบคำขอ —', '']] : [], notes);
  {
    let pg = doc.addPage([595.28, 841.89]), y = 60;
    const head = () => { pg.drawText('เอกสารแนบใบคำขอเอาประกันภัย (ข้อมูลเพิ่มเติมจากผู้ขอเอาประกันภัย)', {x: 40, y: H - 40, size: 13, font, color: rgb(0.8, 0, 0.45)}); pg.drawText('ผู้ขอเอาประกันภัย: ' + fullName, {x: 40, y: H - 56, size: 10, font, color: INK}); y = 80; };
    head();
    all.forEach(([k, v]) => {
      const lines = wrap(String(v || ''), 9.5, 330);
      const kl = wrap(k, 9.5, v ? 170 : 510), n = Math.max(lines.length, kl.length, 1);
      if (y + n * 12 > 800) { pg = doc.addPage([595.28, 841.89]); head(); }
      kl.forEach((l, i) => pg.drawText(l, {x: 40, y: H - y - i * 12, size: 9.5, font, color: rgb(0.25, 0.25, 0.3)}));
      lines.forEach((l, i) => pg.drawText(l, {x: 220, y: H - y - i * 12, size: 9.5, font, color: INK}));
      y += n * 12 + 5;
    });
  }
  return await doc.save();
}
if (typeof module !== 'undefined') module.exports = {buildAppPdf};
