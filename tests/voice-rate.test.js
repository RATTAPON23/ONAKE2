import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_VOICE_RATE,
  VOICE_RATE_STORAGE_KEY,
  VOICE_RATE_MAX,
  VOICE_RATE_MIN,
  normalizeVoiceRate,
  parseVoiceRate,
  readStoredVoiceRate,
  storeVoiceRate,
} from '../home/home_user/display/voice-rate.js';

test('uses the fixed 1.20 rate for valid values while preserving input validation', () => {
  assert.equal(DEFAULT_VOICE_RATE, 1.2);
  assert.equal(parseVoiceRate('0.85'), 1.2);
  assert.equal(parseVoiceRate(1.249), 1.2);
  assert.equal(parseVoiceRate(VOICE_RATE_MIN), 1.2);
  assert.equal(parseVoiceRate(VOICE_RATE_MAX), 1.2);
});

test('rejects invalid API rates and ignores an old localStorage value', () => {
  assert.throws(() => parseVoiceRate(0.65), /0\.70x/);
  assert.throws(() => parseVoiceRate(1.55), /1\.50x/);
  assert.throws(() => parseVoiceRate('invalid'), /0\.70x/);
  assert.equal(normalizeVoiceRate(0.75), DEFAULT_VOICE_RATE);

  const previousWindow = globalThis.window;
  let readCount = 0;
  const stored = new Map([[VOICE_RATE_STORAGE_KEY, '0.75']]);
  globalThis.window = {
    localStorage: {
      getItem(key) {
        readCount += 1;
        return stored.get(key) || null;
      },
      setItem(key, value) {
        stored.set(key, String(value));
      },
    },
  };
  try {
    assert.equal(readStoredVoiceRate(), 1.2);
    assert.equal(readCount, 0);
    assert.equal(storeVoiceRate(0.75), 1.2);
    assert.equal(stored.get(VOICE_RATE_STORAGE_KEY), '1.2');
  } finally {
    globalThis.window = previousWindow;
  }
});
