import { createQueueAnnouncer } from './announcement.js';
import { listenForVoiceBlocked, listenForVoiceEnabled, publishVoiceEnabled } from './announcement-channel.js';
import { normalizeVoiceEnabled, readStoredVoiceEnabled, storeVoiceEnabled } from './voice-audio.js';

export function initializeVoiceRateControls({ request, toast }) {
  const roots = [...document.querySelectorAll('[data-voice-controls]')];
  const audioToggles = [...document.querySelectorAll('[data-tv-audio-toggle]')];
  const announcer = createQueueAnnouncer();
  let audioEnabled = readStoredVoiceEnabled();
  let audioSaveChain = Promise.resolve();

  function renderAudioToggle() {
    audioToggles.forEach(button => {
      button.classList.toggle('is-enabled', audioEnabled);
      button.classList.toggle('is-disabled', !audioEnabled);
      button.setAttribute('aria-pressed', String(audioEnabled));
      button.querySelector('[data-tv-audio-icon]').textContent = audioEnabled ? '🔊' : '🔇';
      button.querySelector('[data-tv-audio-label]').textContent = `เสียงประกาศ TV: ${audioEnabled ? 'เปิดอยู่' : 'ปิดอยู่'}`;
    });
  }

  function setAudioEnabled(value, { broadcast = true, persist = true, save = true } = {}) {
    const previous = audioEnabled;
    audioEnabled = normalizeVoiceEnabled(value);
    if (persist) {
      if (broadcast) publishVoiceEnabled(audioEnabled);
      else storeVoiceEnabled(audioEnabled);
    }
    renderAudioToggle();
    if (save) {
      const requestedValue = audioEnabled;
      audioSaveChain = audioSaveChain.then(async () => {
        try {
          const result = await request('/api/settings', {
            method: 'PUT',
            body: JSON.stringify({ voiceEnabled: requestedValue }),
          });
          const savedValue = normalizeVoiceEnabled(result.voiceEnabled);
          if (requestedValue === audioEnabled && savedValue !== audioEnabled) {
            setAudioEnabled(savedValue, { broadcast: true, save: false });
          }
        } catch (error) {
          if (requestedValue === audioEnabled) setAudioEnabled(previous, { broadcast: true, save: false });
          toast(`บันทึกสถานะเสียงประกาศไม่สำเร็จ: ${error.message}`, 'error');
        }
      });
    }
    return audioEnabled;
  }

  roots.forEach(root => {
    root.addEventListener('click', event => {
      if (!event.target.closest('[data-voice-rate-test]')) return;
      const status = root.querySelector('[data-voice-message]');
      if (status) status.textContent = 'กำลังทดสอบเสียงคิว...';
      announcer.test('001', '1')
        .then(played => {
          if (status) status.textContent = played ? 'ทดสอบเสียงสำเร็จ' : 'เบราว์เซอร์ไม่อนุญาตให้เล่นเสียง';
        })
        .catch(error => {
          if (status) status.textContent = `ทดสอบเสียงไม่สำเร็จ: ${error.message}`;
          toast(`ทดสอบเสียงไม่สำเร็จ: ${error.message}`, 'error');
        });
    });
  });

  listenForVoiceEnabled(value => setAudioEnabled(value, { broadcast: false, persist: false, save: false }));
  listenForVoiceBlocked(message => toast(message, 'error'));
  audioToggles.forEach(button => button.addEventListener('click', () => setAudioEnabled(!audioEnabled)));
  setAudioEnabled(audioEnabled, { broadcast: false, persist: true, save: false });
  return { setAudioEnabled, getAudioEnabled: () => audioEnabled };
}
