// ชุดหน้าตากลางของหน้าแบบประกัน (dg-ui) ต้องอยู่ท้ายสุดของ <head> เพื่อทับสไตล์เดิมที่ทำแยกกันคนละรอบ
// และหน้าแบบประกันทุกแบบต้องมีหัวหน้า + แถบลัดไปหัวข้อแบบเดียวกัน
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("ชุดหน้าตากลางวางเป็นสไตล์สุดท้ายก่อนปิด head", () => {
  const i = html.indexOf('<style id="dg-ui">');
  assert.ok(i > 0, "ไม่มี style#dg-ui");
  assert.ok(html.indexOf("</style>", i) < html.indexOf("</head>"), "dg-ui ต้องอยู่ใน head");
  assert.ok(!html.slice(html.indexOf("</style>", i), html.indexOf("</head>")).includes("<style"), "dg-ui ต้องเป็นสไตล์สุดท้าย");
});

test("หัวหน้าแบบประกันทั่วไป บันทึกสลักหลัง และอุบัติเหตุ ใช้หัวหน้าชุดเดียวกัน", () => {
  const css = html.slice(html.indexOf('<style id="dg-ui">'), html.indexOf("</head>"));
  for (const sel of [".plan-hero", ".pa-hero-panel", ".endorsement-hero", ".plan-jumpnav", ".endorsement-nav"]) {
    assert.ok(css.includes(sel), `dg-ui ไม่ได้กำหนด ${sel}`);
  }
  assert.match(html, /<div class="content-card plan-hero">/);
  assert.match(html, /<h2 class="plan-hero-title"/);
});

test("แถบลัดไปหัวข้อแสดงเฉพาะหัวข้อที่หน้านั้นมีจริง และทุกปลายทางมี id", () => {
  assert.match(html, /function planJumpNavHtml\(p\)\{/);
  for (const id of ["pd-coverage", "pd-benefits", "pd-calc", "pd-conditions", "pd-exclusions", "pd-rates", "pd-faq"]) {
    assert.ok(html.includes(`'${id}'`), `แถบลัดไม่มี ${id}`);
    assert.ok(html.includes(`id="${id}"`) || html.includes(`'${id}'}"`), `ไม่มีปลายทาง ${id}`);
  }
  assert.match(html, /id="\$\{p\.endorsement \? 'endorsement-conditions' : 'pd-conditions'\}"/);
  assert.match(html, /id="\$\{p\.endorsement \? 'endorsement-rates' : 'pd-rates'\}"/);
});

test("ทุกหมวดในหน้ารวมแบบประกันที่มีหน้าเปรียบเทียบ ต้องมีปุ่มเทียบที่หัวหมวดแบบเดียวกัน", () => {
  assert.match(html, /id="grp-ci" class="group-break group-break-with-action"/);
  assert.match(html, /onclick="showPage\('ci-compare'\)">เทียบโรคร้ายแรงทุกแบบ<\/button>/);
  assert.match(html, /id="grp-pa" class="group-break group-break-with-action"/);
  assert.match(html, /id="grp-pension" class="group-break group-break-with-action"/);
});
