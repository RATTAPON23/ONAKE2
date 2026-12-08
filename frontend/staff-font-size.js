(function initializeStaffFontSize(root) {
  const storageKey = 'staff_font_size';
  const supportedSizes = new Set(['small', 'medium', 'large']);

  function createController({ documentRef, storage } = {}) {
    let activeSize = 'medium';
    let storageRef = storage;
    const rootElement = documentRef.documentElement;

    try {
      storageRef = storageRef || root.localStorage;
      const savedSize = storageRef?.getItem(storageKey);
      if (supportedSizes.has(savedSize)) activeSize = savedSize;
    } catch (error) {
      console.warn('อ่านค่าขนาดตัวอักษรที่บันทึกไว้ไม่สำเร็จ', error);
    }

    rootElement.dataset.staffFontSize = activeSize;

    return {
      getSize() {
        return activeSize;
      },
      setSize(size) {
        if (!supportedSizes.has(size)) return false;
        activeSize = size;
        rootElement.dataset.staffFontSize = activeSize;
        try {
          storageRef = storageRef || root.localStorage;
          storageRef?.setItem(storageKey, activeSize);
        } catch (error) {
          console.warn('บันทึกขนาดตัวอักษรไม่สำเร็จ', error);
        }
        return true;
      },
    };
  }

  root.StaffFontSize = { createController };
  if (root.document) {
    root.StaffFontSize.controller = createController({ documentRef: root.document });
  }
})(globalThis);
