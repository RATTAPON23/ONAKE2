import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../frontend/staff-font-size.js', import.meta.url), 'utf8');

function createFontSizeController(savedSize = null) {
  const values = new Map();
  if (savedSize !== null) values.set('staff_font_size', savedSize);
  const documentRef = { documentElement: { dataset: {} } };
  const sandbox = {
    document: documentRef,
    localStorage: {
      getItem(key) {
        return values.get(key) ?? null;
      },
      setItem(key, value) {
        values.set(key, value);
      },
    },
    console: { warn() {} },
  };
  runInNewContext(source, sandbox);
  return {
    controller: sandbox.StaffFontSize.controller,
    documentRef,
    values,
  };
}

test('ใช้ขนาดกลางเมื่อยังไม่มีค่าที่บันทึกไว้หรือค่าไม่ถูกต้อง', () => {
  for (const savedSize of [null, 'extra-large']) {
    const { controller, documentRef } = createFontSizeController(savedSize);
    assert.equal(controller.getSize(), 'medium');
    assert.equal(documentRef.documentElement.dataset.staffFontSize, 'medium');
  }
});

test('อ่านและบันทึกขนาดตัวอักษรที่เลือกได้', () => {
  const { controller, documentRef, values } = createFontSizeController('small');
  assert.equal(controller.getSize(), 'small');
  assert.equal(documentRef.documentElement.dataset.staffFontSize, 'small');

  assert.equal(controller.setSize('large'), true);
  assert.equal(controller.getSize(), 'large');
  assert.equal(documentRef.documentElement.dataset.staffFontSize, 'large');
  assert.equal(values.get('staff_font_size'), 'large');
});

test('ไม่ยอมรับขนาดที่ไม่รองรับ', () => {
  const { controller, documentRef, values } = createFontSizeController();
  assert.equal(controller.setSize('extra-large'), false);
  assert.equal(controller.getSize(), 'medium');
  assert.equal(documentRef.documentElement.dataset.staffFontSize, 'medium');
  assert.equal(values.has('staff_font_size'), false);
});
