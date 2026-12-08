(function initializeStaffSidebar(root) {
  const storageKey = 'rx_sidebar_collapsed';

  function createController({ documentRef, storage } = {}) {
    let collapsed = false;
    let storageRef = storage;
    const rootElement = documentRef.documentElement;

    try {
      storageRef = storageRef || root.localStorage;
      collapsed = storageRef?.getItem(storageKey) === 'true';
    } catch (error) {
      console.warn('อ่านสถานะแถบเมนูที่บันทึกไว้ไม่สำเร็จ', error);
    }

    rootElement.dataset.sidebarCollapsed = String(collapsed);

    return {
      isCollapsed() {
        return collapsed;
      },
      setCollapsed(nextState) {
        collapsed = Boolean(nextState);
        rootElement.dataset.sidebarCollapsed = String(collapsed);
        try {
          storageRef = storageRef || root.localStorage;
          storageRef?.setItem(storageKey, String(collapsed));
        } catch (error) {
          console.warn('บันทึกสถานะแถบเมนูไม่สำเร็จ', error);
        }
        return collapsed;
      },
      toggle() {
        return this.setCollapsed(!collapsed);
      },
    };
  }

  root.StaffSidebar = { createController };
  if (root.document) {
    root.StaffSidebar.controller = createController({ documentRef: root.document });
  }
})(globalThis);
