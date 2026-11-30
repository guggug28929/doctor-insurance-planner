// Files larger than Vercel's static-asset limit are kept in the public GitHub
// repository.  The customer still receives the approved doctor-insurance.com
// URL; this endpoint redirects only the known oversized brochures.
const FALLBACK_BROCHURE_URLS = Object.freeze({
  "d-health-lite.pdf":
    "https://raw.githubusercontent.com/guggug28929/doctor-insurance-planner/main/public/brochures/d-health-lite.pdf",
  "cancer.pdf":
    "https://raw.githubusercontent.com/guggug28929/doctor-insurance-planner/main/public/brochures/cancer.pdf",
  "smart-index-10-1.pdf":
    "https://raw.githubusercontent.com/guggug28929/doctor-insurance-planner/main/public/brochures/smart-index-10-1.pdf",
  "smart-index-15-6.pdf":
    "https://raw.githubusercontent.com/guggug28929/doctor-insurance-planner/main/public/brochures/smart-index-15-6.pdf",
});

import { renderOgHtml } from "../lib/og-page.js";

export function fallbackBrochureUrl(file) {
  return FALLBACK_BROCHURE_URLS[String(file || "")] || null;
}

export default function handler(req, res) {
  const requestUrl = new URL(req.url || "/api/brochure", "https://doctor-insurance.com");

  /* พรีวิวลิงก์: vercel.json ส่งเฉพาะ User-Agent ของตัวดึงพรีวิว (LINE / Facebook / X ฯลฯ) มาที่ ?og=<path>
     รวมไว้ในไฟล์นี้เพราะแพ็กเกจ Vercel Hobby จำกัด 12 functions และตอนนี้ใช้ครบแล้ว */
  if (requestUrl.searchParams.has("og")) {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=600, s-maxage=3600");
    res.status(200).send(renderOgHtml(requestUrl.searchParams.get("og")));
    return;
  }
  const target = fallbackBrochureUrl(requestUrl.searchParams.get("file"));
  if (!target) {
    res.status(404).json({ error: "Brochure not found" });
    return;
  }

  res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=86400");
  res.writeHead(302, { Location: target });
  res.end();
}

export { FALLBACK_BROCHURE_URLS };
