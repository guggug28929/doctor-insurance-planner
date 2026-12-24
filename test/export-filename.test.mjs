import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const start = html.indexOf('const EXPORT_NAME_MAX_RIDERS');
const end = html.indexOf('// Export the exact table currently shown as a standards-compliant .xlsx workbook.');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(html.slice(start, end).replace(/^const /gm, 'var ') + '\nthis.fn = premiumExportFileName;', ctx);
const name = (inp, label) => ctx.fn(Object.assign({healthList: [], opdList: [], dcareSelections: [], paPlan: 'none'}, inp), label);

test('ชื่อไฟล์ขึ้นต้นด้วยเลขแบบประกัน ตามด้วยอายุและเพศ', () => {
  assert.equal(name({mainPlan: '99_20', entryAge: 39, gender: 'f'}, 'สัญญาหลัก 99/20'), '9920_39F');
  assert.equal(name({mainPlan: '99_99', entryAge: 69, gender: 'm'}, 'คุ้มครองตลอดชีพ 99/99'), '9999_69M');
  assert.equal(name({mainPlan: 'flexi_99_5', entryAge: 45, gender: 'm'}, 'เมืองไทย เฟล็กซี่ โพรเทคชั่น 99/5'), 'F995_45M');
  assert.equal(name({mainPlan: '15_6_pro', entryAge: 30, gender: 'f'}, 'เมืองไทย สมาร์ท อินเด็กซ์ 15/6 โปร (Global)'), '156P_30F');
  assert.equal(name({mainPlan: 'pension', entryAge: 40, gender: 'f'}, 'เฟล็กซี่ รีไทร์ 9060'), '9060_40F');
});

test('สัญญาเพิ่มเติมใช้รหัสย่อ สุขภาพก่อน โรคร้ายแรงตามมา แสดง 2 ตัวแรก ที่เหลือเป็น +N', () => {
  const inp = {mainPlan: '99_20', entryAge: 39, gender: 'f',
    healthList: [{type: 'dhl', sum: '1m', mode: 'deduct', deduct: 'd30k'}],
    useCareplus: true, careplusSum: '5m', useCipc: true, cipcCapital: 1000000, paPlan: '3'};
  assert.equal(name(inp, 'สัญญาหลัก 99/20'), '9920_39F_DHL1M-D30k_CP5M+2');
  assert.equal(name({mainPlan: '99_99', entryAge: 69, gender: 'm', healthList: [{type: 'ecp', plan: 'p2'}], useCipc: true, cipcCapital: 1500000}, 'คุ้มครองตลอดชีพ 99/99'),
    '9999_69M_ECP2_CIPC1.5M');
  assert.equal(name({mainPlan: '99_20', entryAge: 5, gender: 'm', healthList: [{type: 'ec', plan: 'p3'}, {type: 'maochai', plan: 'p1'}]}, '99/20'), '9920_5M_EC3_MC1');
  assert.equal(name({mainPlan: '99_20', entryAge: 50, gender: 'f', healthList: [{type: 'dhl', sum: '5m', mode: 'copay', copay: '8020'}]}, '99/20'), '9920_50F_DHL5M-C20');
  assert.equal(name({mainPlan: '99_20', entryAge: 50, gender: 'f', paPlan: '2'}, '99/20'), '9920_50F_PA2');
});

test('ปุ่ม Excel PDF และรูป ในหน้าคำนวณเบี้ยใช้ชื่อไฟล์แบบเดียวกัน', () => {
  assert.equal((html.match(/(?<!function )premiumExportFileName\(inp, mainLabel\)/g) || []).length, 3);
  assert.ok(!html.includes('`ตารางเบี้ย-${mainLabel}'), 'ต้องไม่เหลือชื่อไฟล์แบบเก่า');
});
