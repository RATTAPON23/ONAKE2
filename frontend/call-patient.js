export function createCallPatientAction({
  request,
  publishQueueAnnouncement,
  toast,
  onSuccess = () => {},
  cooldownMs = 500,
  now = () => Date.now(),
  schedule = (callback, delay) => globalThis.setTimeout(callback, delay),
}) {
  let inFlight = false;
  let cooldownUntil = 0;
  const guardedButtons = new Set();

  function lockButton(button) {
    if (!button) return;
    button.disabled = true;
    guardedButtons.add(button);
  }

  function unlockButtons() {
    for (const button of guardedButtons) {
      if (button.isConnected !== false) button.disabled = false;
    }
    guardedButtons.clear();
  }

  return async function callPatient(person, button) {
    if (inFlight || now() < cooldownUntil) {
      lockButton(button);
      return false;
    }

    inFlight = true;
    lockButton(button);
    try {
      const result = await request('/api/calls', {
        method: 'POST',
        body: JSON.stringify(person),
      });
      if (!result.announcement) throw new Error('เซิร์ฟเวอร์ไม่ได้ส่งสัญญาณประกาศคิว');
      publishQueueAnnouncement(result.announcement);
      toast(`เรียก ${person.patientName || person.displayName || person.hn} แล้ว`);
      onSuccess(person);
      return true;
    } catch (error) {
      toast(error.message, 'error');
      return false;
    } finally {
      inFlight = false;
      cooldownUntil = now() + cooldownMs;
      schedule(() => {
        if (!inFlight && now() >= cooldownUntil) unlockButtons();
      }, cooldownMs);
    }
  };
}
