// Vercel Serverless Function: /api/agent-plans
// แผนที่ตัวแทนบันทึกไว้จากหน้าคำนวณเบี้ย (เปิดจากเครื่อง/เบราว์เซอร์ไหนก็ได้ที่ล็อกอินอีเมลเดียวกัน)
//   GET              -> รายการแผนของตัวแทนที่ล็อกอิน
//   POST {name, state, summary, pkg?, id?} -> บันทึกใหม่ หรือบันทึกทับเมื่อส่ง id ของแผนเดิม
//        pkg = ชุดเปรียบเทียบแผนของลูกค้าคนนี้ (ไม่ส่งมา = คงชุดเดิมไว้, ส่ง null = ลบชุด)
//   PATCH {id, name?, pkg?} -> เปลี่ยนชื่อ และ/หรือ อัปเดตชุดเปรียบเทียบ (หน้าเปรียบเทียบซิงก์อัตโนมัติ)
//   DELETE ?id=...   -> ลบ
// ต้องล็อกอินผ่าน /api/agent-auth ก่อน และต้องมี Upstash (KV_REST_API_*)

import {
  readSession,
  getUser,
  storageAvailable,
  PLAN_LIMIT,
  sanitizePlanName,
  sanitizePlanState,
  sanitizePlanSummary,
  sanitizePlanPkg,
  validPlanId,
  newPlanId,
  listPlans,
  getPlan,
  countPlans,
  savePlan,
  deletePlan,
} from '../lib/agent-store.js';

function json(res, status, data) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(status).json(data);
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(204).end();

  const session = readSession(req);
  if (!session) return json(res, 401, { error: 'ยังไม่ได้เข้าสู่ระบบ' });
  if (!storageAvailable()) return json(res, 503, { error: 'ยังไม่ได้ตั้งค่าที่เก็บข้อมูลบนเซิร์ฟเวอร์' });

  const user = await getUser(session.email).catch(() => null);
  if (user && user.blocked) return json(res, 403, { error: 'บัญชีนี้ถูกปิดสิทธิ์การใช้งาน' });

  const email = session.email;
  try {
    if (req.method === 'GET') {
      const plans = await listPlans(email);
      return json(res, 200, { plans, limit: PLAN_LIMIT });
    }

    if (req.method === 'POST') {
      const body = req.body || {};
      const name = sanitizePlanName(body.name);
      if (!name) return json(res, 400, { error: 'กรุณาตั้งชื่อแผน' });
      const state = sanitizePlanState(body.state);
      if (!state) return json(res, 400, { error: 'ข้อมูลแผนไม่ถูกต้องหรือใหญ่เกินไป' });
      const summary = sanitizePlanSummary(body.summary);
      const hasPkg = Object.prototype.hasOwnProperty.call(body, 'pkg');
      const pkg = hasPkg ? sanitizePlanPkg(body.pkg) : undefined;
      if (hasPkg && pkg === undefined) return json(res, 400, { error: 'ข้อมูลชุดเปรียบเทียบไม่ถูกต้องหรือใหญ่เกินไป' });
      const now = new Date().toISOString();

      if (body.id !== undefined && body.id !== null && body.id !== '') {
        if (!validPlanId(body.id)) return json(res, 400, { error: 'รหัสแผนไม่ถูกต้อง' });
        const existing = await getPlan(email, body.id);
        if (!existing) return json(res, 404, { error: 'ไม่พบแผนเดิม อาจถูกลบไปแล้ว' });
        const plan = { ...existing, name, state, summary, updatedAt: now };
        if (hasPkg) plan.pkg = pkg;
        await savePlan(email, plan);
        return json(res, 200, { ok: true, plan });
      }

      if ((await countPlans(email)) >= PLAN_LIMIT) {
        return json(res, 409, { error: `บันทึกได้สูงสุด ${PLAN_LIMIT} แผน กรุณาลบแผนเก่าก่อน` });
      }
      const plan = { id: newPlanId(), name, state, summary, createdAt: now, updatedAt: now };
      if (hasPkg && pkg) plan.pkg = pkg;
      await savePlan(email, plan);
      return json(res, 200, { ok: true, plan });
    }

    if (req.method === 'PATCH') {
      const body = req.body || {};
      if (!validPlanId(body.id)) return json(res, 400, { error: 'รหัสแผนไม่ถูกต้อง' });
      const hasName = body.name !== undefined;
      const hasPkg = Object.prototype.hasOwnProperty.call(body, 'pkg');
      if (!hasName && !hasPkg) return json(res, 400, { error: 'ไม่มีข้อมูลที่จะแก้' });
      const name = hasName ? sanitizePlanName(body.name) : '';
      if (hasName && !name) return json(res, 400, { error: 'กรุณาตั้งชื่อแผน' });
      const pkg = hasPkg ? sanitizePlanPkg(body.pkg) : undefined;
      if (hasPkg && pkg === undefined) return json(res, 400, { error: 'ข้อมูลชุดเปรียบเทียบไม่ถูกต้องหรือใหญ่เกินไป' });
      const existing = await getPlan(email, body.id);
      if (!existing) return json(res, 404, { error: 'ไม่พบแผนนี้' });
      const plan = { ...existing };
      // เปลี่ยนชื่อนับเป็นการแก้แผน แต่ซิงก์ชุดเปรียบเทียบไม่ดันแผนขึ้นบนสุดของรายการ
      if (hasName) { plan.name = name; plan.updatedAt = new Date().toISOString(); }
      if (hasPkg) plan.pkg = pkg;
      await savePlan(email, plan);
      return json(res, 200, { ok: true, plan });
    }

    if (req.method === 'DELETE') {
      const id = (req.query && req.query.id) || (req.body && req.body.id);
      if (!validPlanId(id)) return json(res, 400, { error: 'รหัสแผนไม่ถูกต้อง' });
      const removed = await deletePlan(email, id);
      return json(res, removed ? 200 : 404, removed ? { ok: true } : { error: 'ไม่พบแผนนี้' });
    }

    return json(res, 405, { error: 'Method not allowed' });
  } catch (error) {
    console.error('agent-plans failed', error);
    const offline = /ENOTFOUND|fetch failed|ECONNREFUSED|getaddrinfo/i.test(String(error && (error.message + ' ' + (error.cause && error.cause.message))));
    return json(res, offline ? 503 : 500, {
      error: offline ? 'ที่เก็บข้อมูลบนเซิร์ฟเวอร์ติดต่อไม่ได้ (ฐานข้อมูล Upstash ใช้งานไม่ได้) กรุณาแจ้งผู้ดูแล' : 'ติดต่อที่เก็บข้อมูลไม่สำเร็จ กรุณาลองใหม่',
    });
  }
}
