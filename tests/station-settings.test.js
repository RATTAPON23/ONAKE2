import assert from 'node:assert/strict';
import test from 'node:test';
import { loadStationSettings, saveStationSettings } from '../home/home_admin/settings/settings.js';

test('โหลดและบันทึกการตั้งค่าจุดบริการได้โดยไม่มีช่องเครื่องพิมพ์ในฟอร์ม', async () => {
  const form = {
    elements: {
      workstation: { value: '' },
      channel: { value: '' },
      displayscreen: { checked: false },
    },
  };
  const message = { textContent: '' };
  const state = { user: { channel: '2' } };
  const requests = [];
  const settings = {
    workstation: {
      pcname: 'PHARMACY-01',
      chanel: '3',
      displayscreen: '1',
      print_server: 'LEGACY-PRINTER',
    },
    printServers: [{ server_name: 'LEGACY-PRINTER' }],
  };

  await loadStationSettings({
    $: selector => selector === '#settingsForm' ? form : message,
    request: async path => {
      requests.push({ path });
      return settings;
    },
    state,
  });

  test('เปิดหน้าจอแสดงผลเป็นค่าเริ่มต้นเมื่อข้อมูลจุดบริการไม่มีค่า displayscreen', async () => {
    const form = {
      elements: {
        workstation: { value: '' },
        channel: { value: '' },
        displayscreen: { checked: false },
      },
    };

    await loadStationSettings({
      $: selector => selector === '#settingsForm' ? form : { textContent: '' },
      request: async () => ({ workstation: { pcname: 'PHARMACY-02', displayscreen: null } }),
      state: { user: { channel: '1' } },
    });

    assert.equal(form.elements.displayscreen.checked, true);
  });

  assert.equal(form.elements.workstation.value, 'PHARMACY-01');
  assert.equal(form.elements.channel.value, '3');
  assert.equal(form.elements.displayscreen.checked, true);
  assert.equal(state.settings, settings);
  assert.equal(message.textContent, '');

  await saveStationSettings({
    form,
    request: async (path, options) => {
      requests.push({ path, options });
      return { ok: true };
    },
  });

  assert.equal(requests[0].path, '/api/settings');
  assert.equal(requests[1].path, '/api/settings');
  assert.equal(requests[1].options.method, 'PUT');
  assert.deepEqual(JSON.parse(requests[1].options.body), {
    channel: '3',
    displayscreen: true,
  });
});
