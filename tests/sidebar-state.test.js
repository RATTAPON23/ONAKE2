import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../frontend/sidebar-state.js', import.meta.url), 'utf8');

function createSidebarController({ savedState = null, storageOverrides = {} } = {}) {
  const values = new Map();
  if (savedState !== null) values.set('rx_sidebar_collapsed', savedState);
  const documentRef = { documentElement: { dataset: {} } };
  const sandbox = {
    document: documentRef,
    localStorage: {
      getItem(key) {
        if (storageOverrides.getItem) return storageOverrides.getItem(key);
        return values.get(key) ?? null;
      },
      setItem(key, value) {
        if (storageOverrides.setItem) return storageOverrides.setItem(key, value);
        values.set(key, value);
      },
    },
    console: { warn() {} },
  };
  runInNewContext(source, sandbox);
  return {
    controller: sandbox.StaffSidebar.controller,
    documentRef,
    values,
  };
}

test('คืนสถานะพับเก็บที่บันทึกไว้ และเริ่มต้นแบบเปิดเมื่อไม่มีหรือค่าไม่ถูกต้อง', () => {
  const collapsed = createSidebarController({ savedState: 'true' });
  assert.equal(collapsed.controller.isCollapsed(), true);
  assert.equal(collapsed.documentRef.documentElement.dataset.sidebarCollapsed, 'true');

  for (const savedState of [null, 'invalid']) {
    const expanded = createSidebarController({ savedState });
    assert.equal(expanded.controller.isCollapsed(), false);
    assert.equal(expanded.documentRef.documentElement.dataset.sidebarCollapsed, 'false');
  }
});

test('สลับสถานะและบันทึกค่าลง localStorage', () => {
  const { controller, documentRef, values } = createSidebarController();

  assert.equal(controller.toggle(), true);
  assert.equal(controller.isCollapsed(), true);
  assert.equal(documentRef.documentElement.dataset.sidebarCollapsed, 'true');
  assert.equal(values.get('rx_sidebar_collapsed'), 'true');

  assert.equal(controller.toggle(), false);
  assert.equal(controller.isCollapsed(), false);
  assert.equal(documentRef.documentElement.dataset.sidebarCollapsed, 'false');
  assert.equal(values.get('rx_sidebar_collapsed'), 'false');
});

test('ยังสลับสถานะได้เมื่อ localStorage อ่านหรือเขียนไม่ได้', () => {
  const { controller, documentRef } = createSidebarController({
    storageOverrides: {
      getItem() {
        throw new Error('storage unavailable');
      },
      setItem() {
        throw new Error('storage unavailable');
      },
    },
  });

  assert.equal(controller.toggle(), true);
  assert.equal(documentRef.documentElement.dataset.sidebarCollapsed, 'true');
});
