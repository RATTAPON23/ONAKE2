export const TV_AUDIO_STORAGE_KEY = 'onakae_tv_audio_enabled';

export function normalizeVoiceEnabled(value, fallback = true) {
  if (value === true || value === 1 || value === '1' || value === 'true') return true;
  if (value === false || value === 0 || value === '0' || value === 'false') return false;
  return fallback;
}

export function parseVoiceEnabled(value) {
  if (typeof value !== 'boolean') throw new TypeError('สถานะเสียงประกาศต้องเป็น true หรือ false');
  return value;
}

export function readStoredVoiceEnabled() {
  try {
    if (typeof window === 'undefined') return true;
    return normalizeVoiceEnabled(window.localStorage?.getItem(TV_AUDIO_STORAGE_KEY));
  } catch (error) {
    console.warn('อ่านสถานะเสียงประกาศจาก localStorage ไม่สำเร็จ', error);
    return true;
  }
}

export function storeVoiceEnabled(value) {
  const enabled = normalizeVoiceEnabled(value);
  try {
    if (typeof window !== 'undefined') window.localStorage?.setItem(TV_AUDIO_STORAGE_KEY, String(enabled));
  } catch (error) {
    console.warn('บันทึกสถานะเสียงประกาศลง localStorage ไม่สำเร็จ', error);
  }
  return enabled;
}
