export const VOICE_RATE_STORAGE_KEY = 'onakae_voice_rate';
export const VOICE_RATE_MIN = 0.7;
export const VOICE_RATE_MAX = 1.5;
export const VOICE_RATE_STEP = 0.05;
export const DEFAULT_VOICE_RATE = 1.2;

export function parseVoiceRate(value) {
  const rate = Number(value);
  if (!Number.isFinite(rate) || rate < VOICE_RATE_MIN || rate > VOICE_RATE_MAX) {
    throw new RangeError('ความเร็วเสียงต้องอยู่ระหว่าง 0.70x ถึง 1.50x');
  }
  return DEFAULT_VOICE_RATE;
}

export function normalizeVoiceRate(_value) {
  return DEFAULT_VOICE_RATE;
}

export function readStoredVoiceRate() {
  return DEFAULT_VOICE_RATE;
}

export function storeVoiceRate(_value) {
  try {
    if (typeof window !== 'undefined') window.localStorage?.setItem(VOICE_RATE_STORAGE_KEY, String(DEFAULT_VOICE_RATE));
  } catch (error) {
    console.warn('บันทึกความเร็วเสียงลง localStorage ไม่สำเร็จ', error);
  }
  return DEFAULT_VOICE_RATE;
}
