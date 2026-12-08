export async function loadStationSettings({ $, request, state }) {
  try {
    const data = await request('/api/settings');
    state.settings = data;
    const form = $('#settingsForm');
    form.elements.workstation.value = data.workstation.pcname || '';
    form.elements.channel.value = data.workstation.chanel || state.user.channel || '';
    form.elements.displayscreen.checked = data.workstation.displayscreen !== '0';
  } catch (error) {
    $('#settingsMessage').textContent = error.message;
  }
}

export async function saveStationSettings({ form, request }) {
  return request('/api/settings', {
    method: 'PUT',
    body: JSON.stringify({
      channel: form.elements.channel.value,
      displayscreen: form.elements.displayscreen.checked,
    }),
  });
}
