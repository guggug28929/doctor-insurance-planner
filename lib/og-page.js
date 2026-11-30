// หน้า HTML สั้น ๆ สำหรับตัวดึงพรีวิวลิงก์ (LINE / Facebook / X ฯลฯ) ซึ่งไม่รัน JavaScript
// เว็บเป็น single-page app ทุกหน้าใช้ index.html ไฟล์เดียว พรีวิวจึงขึ้นหัวข้อหน้าแรกเสมอ
// vercel.json ส่งเฉพาะ User-Agent ของตัวดึงพรีวิวมาที่นี่ คนจริงยังได้ index.html ตามปกติ
import PAGES, { DEFAULT_OG } from './og-pages.js';

export const SITE_ORIGIN = 'https://www.doctor-insurance.com';
export const DEFAULT_IMAGE = '/public/icons/icon-512.png';

const esc = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function normalizeOgPath(p){
  let s = String(p || '/').split(/[?#]/)[0];
  try { s = decodeURIComponent(s); } catch (e) { /* ใช้ค่าเดิม */ }
  if(!s.startsWith('/')) s = '/' + s;
  s = s.replace(/\/+$/, '') || '/';
  return /^\/[a-z0-9\-/]{0,120}$/i.test(s) ? s.toLowerCase() : '/';
}

export function ogFor(path){
  const p = normalizeOgPath(path);
  return Object.assign({path: p}, DEFAULT_OG, PAGES[p] || {});
}

export function renderOgHtml(path){
  const m = ogFor(path);
  const url = SITE_ORIGIN + (m.path === '/' ? '/' : m.path);
  const img = SITE_ORIGIN + (m.image || DEFAULT_IMAGE);
  return `<!doctype html>
<html lang="th"><head>
<meta charset="utf-8">
<title>${esc(m.title)}</title>
<meta name="description" content="${esc(m.description)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:site_name" content="หมอกึ๊ก DoctorGugInsurance">
<meta property="og:type" content="website">
<meta property="og:locale" content="th_TH">
<meta property="og:title" content="${esc(m.title)}">
<meta property="og:description" content="${esc(m.description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(img)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(m.title)}">
<meta name="twitter:description" content="${esc(m.description)}">
<meta name="twitter:image" content="${esc(img)}">
</head><body>
<h1>${esc(m.title)}</h1>
<p>${esc(m.description)}</p>
<p><a href="${esc(url)}">${esc(url)}</a></p>
</body></html>`;
}
