import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeVoiceEnabled, parseVoiceEnabled, readStoredVoiceEnabled, TV_AUDIO_STORAGE_KEY } from '../home/home_user/display/voice-audio.js';

test('normalizes database and stored audio-enabled values', () => {
  assert.equal(normalizeVoiceEnabled(true), true);
  assert.equal(normalizeVoiceEnabled('true'), true);
  assert.equal(normalizeVoiceEnabled(1), true);
  assert.equal(normalizeVoiceEnabled('0'), false);
  assert.equal(normalizeVoiceEnabled('invalid'), true);
});

test('defaults TV audio to enabled when the local-storage value is missing', () => {
  const previousWindow = globalThis.window;
  try {
    globalThis.window = { localStorage: { getItem: () => null } };
    assert.equal(readStoredVoiceEnabled(), true);

    globalThis.window.localStorage.getItem = key => key === TV_AUDIO_STORAGE_KEY ? 'true' : null;
    assert.equal(readStoredVoiceEnabled(), true);
  } finally {
    globalThis.window = previousWindow;
  }
});

test('accepts only explicit boolean values from the settings API', () => {
  assert.equal(parseVoiceEnabled(false), false);
  assert.throws(() => parseVoiceEnabled('false'), /true หรือ false/);
});
