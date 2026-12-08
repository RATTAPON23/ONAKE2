import assert from 'node:assert/strict';
import test from 'node:test';
import { TV_AUDIO_STORAGE_KEY } from '../home/home_user/display/voice-audio.js';

test('broadcasts audio changes and supports the localStorage event fallback', async () => {
  const previous = {
    BroadcastChannel: globalThis.BroadcastChannel,
    window: globalThis.window,
  };
  const stored = new Map();
  const windowListeners = new Map();
  const channels = new Set();
  class FakeBroadcastChannel {
    constructor(name) {
      this.name = name;
      this.listeners = new Map();
      channels.add(this);
    }

    addEventListener(type, listener) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(listener);
    }

    removeEventListener(type, listener) {
      this.listeners.get(type)?.delete(listener);
    }

    postMessage(data) {
      channels.forEach(channel => {
        if (channel !== this && channel.name === this.name) {
          channel.listeners.get('message')?.forEach(listener => listener({ data }));
        }
      });
    }
  }
  globalThis.BroadcastChannel = FakeBroadcastChannel;
  globalThis.window = {
    localStorage: {
      getItem: key => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, String(value)),
    },
    addEventListener(type, listener) {
      if (!windowListeners.has(type)) windowListeners.set(type, new Set());
      windowListeners.get(type).add(listener);
    },
    removeEventListener(type, listener) {
      windowListeners.get(type)?.delete(listener);
    },
  };

  try {
    const url = new URL('../home/home_user/display/announcement-channel.js', import.meta.url);
    const receiver = await import(`${url.href}?receiver`);
    const publisher = await import(`${url.href}?publisher`);
    const received = [];
    const warnings = [];
    receiver.listenForVoiceEnabled(value => received.push(value));
    receiver.listenForVoiceBlocked(message => warnings.push(message));

    publisher.publishVoiceEnabled(false);
    assert.deepEqual(received, [false]);
    assert.equal(stored.get(TV_AUDIO_STORAGE_KEY), 'false');

    windowListeners.get('storage').forEach(listener => listener({ key: TV_AUDIO_STORAGE_KEY, newValue: 'true' }));
    assert.deepEqual(received, [false, true]);

    windowListeners.get('storage').forEach(listener => listener({ key: TV_AUDIO_STORAGE_KEY, newValue: null }));
    assert.deepEqual(received, [false, true, true]);

    publisher.publishVoiceBlocked();
    assert.deepEqual(warnings, [receiver.VOICE_BLOCKED_MESSAGE]);
  } finally {
    channels.clear();
    globalThis.BroadcastChannel = previous.BroadcastChannel;
    globalThis.window = previous.window;
  }
});
