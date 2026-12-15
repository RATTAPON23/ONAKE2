import assert from 'node:assert/strict';
import test from 'node:test';
import { buildQueueAnnouncementText, createQueueAnnouncer } from '../home/home_user/display/announcement.js';
import { createPlaybackDedupe } from '../home/home_user/display/playback-dedupe.js';

function installAudioMocks({
  failOnlineTts = false,
  audioDurationMs = 0,
  audioContextState = 'running',
  resumeError = null,
  audioPlayError = null,
  fetchAvailable = true,
  audioContextAvailable = true,
} = {}) {
  const originalGlobals = {
    Audio: globalThis.Audio,
    fetch: globalThis.fetch,
    URL: globalThis.URL,
    window: globalThis.window,
    speechSynthesis: globalThis.speechSynthesis,
    sharedAudio: globalThis.__ONAKAE_SHARED_AUDIO__,
  };
  const playedSources = [];
  const endedSources = [];
  const playbackSettings = [];
  const ttsRequests = [];
  const events = [];
  const oscillatorFrequencies = [];
  const gainEnvelopes = [];
  const pendingWindowTimers = new Set();
  const createdPlayers = [];
  const createdAudioContexts = [];
  let currentAudioPlayError = audioPlayError;
  let activeAudioCount = 0;
  let maxConcurrentAudioCount = 0;
  let audioPauseCount = 0;
  let speechSynthesisCancelCount = 0;
  let audioContextResumeCount = 0;
  let oscillatorDisconnectCount = 0;
  let gainDisconnectCount = 0;

  const trackedSetTimeout = (callback, delay, ...args) => {
    let timer;
    timer = setTimeout(() => {
      pendingWindowTimers.delete(timer);
      callback(...args);
    }, delay);
    pendingWindowTimers.add(timer);
    return timer;
  };
  const trackedClearTimeout = timer => {
    pendingWindowTimers.delete(timer);
    clearTimeout(timer);
  };

  class MockAudio {
    constructor(source = '') {
      this.source = source;
      this._src = source;
      this.listeners = new Map();
      this.playing = false;
      this.endTimer = null;
      createdPlayers.push(this);
    }

    addEventListener(name, callback) { this.listeners.set(name, callback); }
    removeEventListener(name) { this.listeners.delete(name); }
    set src(value) { this._src = value; this.source = value; }
    get src() { return this._src; }
    load() {}
    removeAttribute(name) {
      if (name === 'src') {
        this.src = '';
        events.push('clear:src');
      }
    }
    pause() {
      audioPauseCount += 1;
      if (this.playing) {
        this.playing = false;
        activeAudioCount -= 1;
      }
      clearTimeout(this.endTimer);
    }

    play() {
      events.push(`play:${this.source}`);
      if (this.source !== 'silent-audio-unlock') {
        playedSources.push(this.source);
      }
      if (currentAudioPlayError) return Promise.reject(currentAudioPlayError);
      if (!this.playing) {
        this.playing = true;
        activeAudioCount += 1;
        maxConcurrentAudioCount = Math.max(maxConcurrentAudioCount, activeAudioCount);
      }
      if (this.source !== 'silent-audio-unlock') {
        playbackSettings.push({
          playbackRate: this.playbackRate,
          defaultPlaybackRate: this.defaultPlaybackRate,
          preservesPitch: this.preservesPitch,
          mozPreservesPitch: this.mozPreservesPitch,
          webkitPreservesPitch: this.webkitPreservesPitch,
        });
      }
      this.endTimer = setTimeout(() => {
        if (!this.playing) return;
        this.playing = false;
        activeAudioCount -= 1;
        if (this.source !== 'silent-audio-unlock') endedSources.push(this.source);
        this.listeners.get('ended')?.();
      }, audioDurationMs);
      return Promise.resolve();
    }
  }

  class MockAudioContext {
    constructor() {
      this.state = audioContextState;
      this.currentTime = 1;
      this.destination = {};
      createdAudioContexts.push(this);
    }

    resume() {
      audioContextResumeCount += 1;
      events.push('context:resume');
      if (resumeError) return Promise.reject(resumeError);
      this.state = 'running';
      return Promise.resolve();
    }

    createOscillator() {
      let frequencyValue = 0;
      let startTime = 0;
      let stopTimer = null;
      const oscillator = {
        frequency: {
          setValueAtTime(frequency) {
            frequencyValue = frequency;
            oscillatorFrequencies.push(frequency);
          },
        },
        connect() {},
        start(time) {
          startTime = time;
          events.push(`chime:start:${frequencyValue}`);
        },
        stop(time) {
          if (time === undefined) {
            events.push(`chime:stop:${frequencyValue}`);
            if (stopTimer !== null) trackedClearTimeout(stopTimer);
            this.onended?.();
            return;
          }
          events.push(`chime:schedule-stop:${frequencyValue}`);
          stopTimer = trackedSetTimeout(() => {
            stopTimer = null;
            events.push(`chime:ended:${frequencyValue}`);
            this.onended?.();
          }, Math.max(0, (time - startTime) * 1000));
        },
        disconnect() {
          oscillatorDisconnectCount += 1;
          events.push(`chime:disconnect:${frequencyValue}`);
        },
        onended: null,
      };
      return oscillator;
    }

    createGain() {
      const envelope = [];
      gainEnvelopes.push(envelope);
      return {
        gain: {
          setValueAtTime(value, time) { envelope.push({ type: 'set', value, time }); },
          linearRampToValueAtTime(value, time) { envelope.push({ type: 'linear', value, time }); },
          exponentialRampToValueAtTime(value, time) { envelope.push({ type: 'exponential', value, time }); },
        },
        connect() {},
        disconnect() {
          gainDisconnectCount += 1;
          events.push('chime:gain-disconnect');
        },
      };
    }
  }

  const windowMock = {
    clearTimeout: trackedClearTimeout,
    setTimeout: trackedSetTimeout,
  };
  if (audioContextAvailable) windowMock.AudioContext = MockAudioContext;
  globalThis.window = windowMock;
  globalThis.speechSynthesis = {
    cancel() {
      speechSynthesisCancelCount += 1;
      events.push('speechSynthesis:cancel');
    },
  };
  delete globalThis.__ONAKAE_SHARED_AUDIO__;
  globalThis.Audio = MockAudio;
  globalThis.URL = {
    createObjectURL: blob => blob.source || 'silent-audio-unlock',
    revokeObjectURL: url => events.push(`revoke:${url}`),
  };
  globalThis.fetch = async url => {
    events.push(`fetch:${url}`);
    if (String(url).startsWith('/audio/')) {
      const source = `asset:${url}`;
      return {
        ok: true,
        blob: async () => {
          events.push(`blob:${url}`);
          return { size: 1200, source };
        },
      };
    }
    if (String(url).startsWith('/api/display/tts?')) {
      const text = new URLSearchParams(String(url).split('?')[1]).get('text');
      ttsRequests.push(text);
      if (failOnlineTts) return { ok: false, status: 503 };
      const source = `tts:${text}`;
      return {
        ok: true,
        blob: async () => {
          events.push(`blob:${url}`);
          return { size: 1200, source };
        },
      };
    }
    throw new Error(`Unexpected fetch URL: ${url}`);
  };
  if (!fetchAvailable) delete globalThis.fetch;

  return {
    playedSources,
    endedSources,
    events,
    playbackSettings,
    ttsRequests,
    oscillatorFrequencies,
    gainEnvelopes,
    createdPlayers,
    get pendingWindowTimerCount() { return pendingWindowTimers.size; },
    get maxConcurrentAudioCount() { return maxConcurrentAudioCount; },
    get audioContextCount() { return createdAudioContexts.length; },
    get latestAudioContext() { return createdAudioContexts[createdAudioContexts.length - 1]; },
    get audioPauseCount() { return audioPauseCount; },
    get speechSynthesisCancelCount() { return speechSynthesisCancelCount; },
    get audioContextResumeCount() { return audioContextResumeCount; },
    get oscillatorDisconnectCount() { return oscillatorDisconnectCount; },
    get gainDisconnectCount() { return gainDisconnectCount; },
    setAudioPlayError(error) { currentAudioPlayError = error; },
    restore() {
      globalThis.Audio = originalGlobals.Audio;
      globalThis.fetch = originalGlobals.fetch;
      globalThis.URL = originalGlobals.URL;
      globalThis.window = originalGlobals.window;
      if (originalGlobals.speechSynthesis === undefined) delete globalThis.speechSynthesis;
      else globalThis.speechSynthesis = originalGlobals.speechSynthesis;
      if (originalGlobals.sharedAudio === undefined) delete globalThis.__ONAKAE_SHARED_AUDIO__;
      else globalThis.__ONAKAE_SHARED_AUDIO__ = originalGlobals.sharedAudio;
    },
  };
}

test('plays the synthesized hospital two-tone chime before offline speech', async () => {
  const mocks = installAudioMocks({ audioContextState: 'suspended' });

  try {
    const announcer = createQueueAnnouncer();
    assert.equal(await announcer.test('001', '1'), true);
    assert.deepEqual(mocks.oscillatorFrequencies, [659.25, 1318.5, 523.25, 1046.5]);
    assert.equal(mocks.audioContextResumeCount, 1);
    assert.equal(mocks.events.some(event => event === 'fetch:/audio/bell.wav'), false);
    assert.equal(mocks.playedSources[0], 'asset:/audio/invite.mp3');
    assert.ok(mocks.events.indexOf('chime:start:659.25') < mocks.events.indexOf('play:asset:/audio/invite.mp3'));
    assert.deepEqual(mocks.gainEnvelopes[0].map(step => step.type), ['set', 'exponential', 'exponential']);
    assert.ok(Math.abs(mocks.gainEnvelopes[0][1].time - mocks.gainEnvelopes[0][0].time - 0.012) < 0.000001);
    assert.ok(Math.abs(mocks.gainEnvelopes[0][2].time - mocks.gainEnvelopes[0][0].time - 0.68) < 0.000001);
    assert.ok(Math.abs(mocks.gainEnvelopes[2][0].time - mocks.gainEnvelopes[0][0].time - 0.48) < 0.000001);
    assert.ok(Math.abs(mocks.gainEnvelopes[2][2].time - mocks.gainEnvelopes[0][0].time - 1.3) < 0.000001);
    assert.ok(mocks.gainEnvelopes[1][1].value < mocks.gainEnvelopes[0][1].value);
  } finally {
    mocks.restore();
  }
});

test('fetches offline MP3 clips as Blob URLs and preserves pitch at 1.10x', async () => {
  const mocks = installAudioMocks();
  const createdBlobUrls = [];

  globalThis.URL.createObjectURL = blob => {
    const blobUrl = `blob:${blob.source}`;
    createdBlobUrls.push(blobUrl);
    return blobUrl;
  };

  try {
    const announcer = createQueueAnnouncer();

    assert.equal(await announcer.announce('001', '1'), true);
    assert.deepEqual(mocks.playedSources, [
      'blob:asset:/audio/invite.mp3',
      'blob:asset:/audio/0.mp3',
      'blob:asset:/audio/0.mp3',
      'blob:asset:/audio/1.mp3',
      'blob:asset:/audio/counter.mp3',
      'blob:asset:/audio/1.mp3',
      'blob:asset:/audio/ending.mp3',
    ]);
    assert.equal(mocks.events.filter(event => event.startsWith('blob:/audio/')).length, 7);
    assert.equal(mocks.events.filter(event => event.startsWith('arraybuffer:')).length, 0);
    assert.equal(createdBlobUrls.length, 7);
    assert.ok(mocks.playbackSettings.every(setting => (
      setting.playbackRate === 1.1
      && setting.defaultPlaybackRate === 1.1
      && setting.preservesPitch === true
      && setting.mozPreservesPitch === true
      && setting.webkitPreservesPitch === true
    )));
    assert.deepEqual(
      mocks.events.filter(event => event.startsWith('revoke:blob:')),
      createdBlobUrls.map(blobUrl => `revoke:${blobUrl}`),
    );
  } finally {
    mocks.restore();
  }
});

test('fetches and plays online TTS MP3 through a pitch-preserving Blob URL', async () => {
  const mocks = installAudioMocks();
  const createdBlobUrls = [];

  globalThis.URL.createObjectURL = blob => {
    const blobUrl = `blob:${blob.source}`;
    createdBlobUrls.push(blobUrl);
    return blobUrl;
  };

  try {
    const announcer = createQueueAnnouncer();

    assert.equal(await announcer.announce('D001', '2'), true);
    assert.deepEqual(mocks.ttsRequests, ['ขอเชิญหมายเลข ดี ศูนย์ ศูนย์ หนึ่ง ที่ช่องรับยา 2 ค่ะ']);
    assert.equal(mocks.events.filter(event => event.startsWith('blob:/api/display/tts?')).length, 1);
    assert.deepEqual(mocks.playedSources, [
      'blob:tts:ขอเชิญหมายเลข ดี ศูนย์ ศูนย์ หนึ่ง ที่ช่องรับยา 2 ค่ะ',
    ]);
    assert.equal(createdBlobUrls.length, 1);
    assert.deepEqual(mocks.playbackSettings, [{
      playbackRate: 1.1,
      defaultPlaybackRate: 1.1,
      preservesPitch: true,
      mozPreservesPitch: true,
      webkitPreservesPitch: true,
    }]);
    assert.ok(mocks.events.includes(`revoke:${createdBlobUrls[0]}`));
  } finally {
    mocks.restore();
  }
});

test('reuses one AudioContext for the chime and recreates it if closed', async () => {
  const mocks = installAudioMocks({ audioContextState: 'suspended' });

  try {
    const announcer = createQueueAnnouncer();

    assert.equal(await announcer.announce('654', '1'), true);
    assert.equal(mocks.audioContextCount, 1);
    assert.equal(mocks.audioContextResumeCount, 1);
    assert.ok(mocks.playbackSettings.every(setting => setting.preservesPitch === true));

    mocks.latestAudioContext.state = 'closed';
    assert.equal(await announcer.announce('321', ''), true);
    assert.equal(mocks.audioContextCount, 2);
  } finally {
    mocks.restore();
  }
});

test('stops HTML audio playback and revokes its Blob URL without continuing clips', async () => {
  const mocks = installAudioMocks({ audioDurationMs: 250 });
  const createdBlobUrls = [];

  try {
    globalThis.URL.createObjectURL = blob => {
      const blobUrl = `blob:${blob.source}`;
      createdBlobUrls.push(blobUrl);
      return blobUrl;
    };
    const announcer = createQueueAnnouncer();
    const playback = announcer.announce('987', '9');
    for (let attempt = 0; attempt < 500 && mocks.playedSources.length === 0; attempt += 1) {
      await new Promise(resolve => setTimeout(resolve, 5));
    }

    assert.equal(createdBlobUrls.length, 1);
    assert.equal(mocks.playedSources.length, 1);
    announcer.stop();

    assert.equal(await playback, false);
    assert.equal(mocks.playedSources.length, 1);
    assert.ok(mocks.events.includes('revoke:blob:asset:/audio/invite.mp3'));
    assert.equal(mocks.pendingWindowTimerCount, 0);
  } finally {
    mocks.restore();
  }
});

test('falls back to HTML audio when fetch is unavailable', async () => {
  const mocks = installAudioMocks({ fetchAvailable: false });

  try {
    const announcer = createQueueAnnouncer();

    assert.equal(await announcer.announce('002', ''), true);
    assert.deepEqual(mocks.playedSources, [
      '/audio/invite.mp3',
      '/audio/0.mp3',
      '/audio/0.mp3',
      '/audio/2.mp3',
      '/audio/ending.mp3',
    ]);
  } finally {
    mocks.restore();
  }
});

test('plays fetched Blob URLs when AudioContext is unavailable', async () => {
  const mocks = installAudioMocks({ audioContextAvailable: false });
  const createdBlobUrls = [];

  try {
    globalThis.URL.createObjectURL = blob => {
      const blobUrl = `blob:${blob.source}`;
      createdBlobUrls.push(blobUrl);
      return blobUrl;
    };
    const announcer = createQueueAnnouncer();

    assert.equal(await announcer.announce('001', ''), true);
    assert.deepEqual(mocks.playedSources, [
      'blob:asset:/audio/invite.mp3',
      'blob:asset:/audio/0.mp3',
      'blob:asset:/audio/0.mp3',
      'blob:asset:/audio/1.mp3',
      'blob:asset:/audio/ending.mp3',
    ]);
    assert.equal(createdBlobUrls.length, 5);
    assert.equal(mocks.events.filter(event => event.startsWith('revoke:blob:')).length, 5);
  } finally {
    mocks.restore();
  }
});

test('unlocks AudioContext and the shared HTML audio player together', async () => {
  const mocks = installAudioMocks({ audioContextState: 'suspended' });
  const statuses = [];

  try {
    const announcer = createQueueAnnouncer(status => statuses.push(status));

    assert.equal(await announcer.unlock(), true);
    assert.equal(mocks.audioContextResumeCount, 1);
    assert.ok(mocks.events.includes('play:silent-audio-unlock'));
    assert.ok(mocks.events.includes('clear:src'));
    assert.equal(statuses.at(-1).unlocked, true);
  } finally {
    mocks.restore();
  }
});

test('reports browser audio blocking so the staff page can identify the TV setting', async () => {
  const blocked = Object.assign(new Error('Audio playback was blocked'), { name: 'NotAllowedError' });
  const mocks = installAudioMocks({
    audioContextState: 'suspended',
    resumeError: blocked,
    audioPlayError: blocked,
  });
  const statuses = [];

  try {
    const announcer = createQueueAnnouncer(status => statuses.push(status));

    assert.equal(await announcer.unlock(), false);
    assert.equal(statuses.at(-1).blocked, true);
    assert.equal(statuses.at(-1).unlocked, false);
  } finally {
    mocks.restore();
  }
});

test('retries a blocked queue announcement after browser audio is unlocked', async () => {
  const blocked = Object.assign(new Error('Audio playback was blocked'), { name: 'NotAllowedError' });
  const mocks = installAudioMocks({ audioPlayError: blocked });
  const statuses = [];

  try {
    const announcer = createQueueAnnouncer(status => statuses.push(status));

    await assert.rejects(announcer.announce('001', '1', 'session-a:1'), { name: 'NotAllowedError' });
    assert.equal(statuses.at(-1).blocked, true);

    mocks.setAudioPlayError(null);
    assert.equal(await announcer.unlock(), true);
    assert.equal(await announcer.announce('001', '1', 'session-a:1'), true);
    assert.ok(mocks.playedSources.length > 0);
  } finally {
    mocks.restore();
  }
});

test('continues to speech when browser blocks AudioContext resume', async () => {
  const mocks = installAudioMocks({
    audioContextState: 'suspended',
    resumeError: Object.assign(new Error('Audio playback was blocked'), { name: 'NotAllowedError' }),
  });
  const statuses = [];

  try {
    const announcer = createQueueAnnouncer(status => statuses.push(status));
    assert.equal(await announcer.announce('003', '1'), true);
    assert.equal(mocks.audioContextResumeCount, 1);
    assert.deepEqual(mocks.oscillatorFrequencies, []);
    assert.equal(mocks.playedSources[0], 'asset:/audio/invite.mp3');
    assert.ok(statuses.some(status => status.blocked));
  } finally {
    mocks.restore();
  }
});

test('rings first and plays the original female offline clips for numeric queues', async () => {
  const mocks = installAudioMocks();

  try {
    const announcer = createQueueAnnouncer();
    assert.equal(announcer.setRate(1.25), 1.1);
    assert.equal(announcer.getRate(), 1.1);
    assert.equal(await announcer.test('001', '1'), true);

    assert.deepEqual(mocks.playedSources, [
      'asset:/audio/invite.mp3',
      'asset:/audio/0.mp3',
      'asset:/audio/0.mp3',
      'asset:/audio/1.mp3',
      'asset:/audio/counter.mp3',
      'asset:/audio/1.mp3',
      'asset:/audio/ending.mp3',
    ]);
    assert.equal(mocks.createdPlayers.length, 1);
    assert.ok(mocks.playbackSettings.every(setting => (
      setting.playbackRate === 1.1
      && setting.defaultPlaybackRate === 1.1
      && setting.preservesPitch === true
      && setting.mozPreservesPitch === true
      && setting.webkitPreservesPitch === true
    )));
    assert.deepEqual(mocks.ttsRequests, []);
    assert.ok(mocks.events.indexOf('chime:start:659.25') < mocks.events.indexOf('fetch:/audio/invite.mp3'));
  } finally {
    mocks.restore();
  }
});

test('speaks numeric queues without a service point when none is configured', async () => {
  const mocks = installAudioMocks();

  try {
    const announcer = createQueueAnnouncer();
    assert.equal(await announcer.announce('001', ''), true);
    assert.deepEqual(mocks.playedSources, [
      'asset:/audio/invite.mp3',
      'asset:/audio/0.mp3',
      'asset:/audio/0.mp3',
      'asset:/audio/1.mp3',
      'asset:/audio/ending.mp3',
    ]);
    assert.deepEqual(mocks.ttsRequests, []);
  } finally {
    mocks.restore();
  }
});

test('a new manual sound test stops the active chime before starting another', async () => {
  const mocks = installAudioMocks();

  try {
    const announcer = createQueueAnnouncer();
    const firstTest = announcer.test('001', '1');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(mocks.events.filter(event => event === 'chime:start:659.25').length, 1);

    const secondTest = announcer.test('002', '1');
    assert.equal(await firstTest, false);
    await new Promise(resolve => setImmediate(resolve));
    const chimeStarts = mocks.events
      .map((event, index) => event === 'chime:start:659.25' ? index : -1)
      .filter(index => index >= 0);
    const firstChimeStop = mocks.events.indexOf('chime:stop:659.25');
    const firstChimeDisconnect = mocks.events.indexOf('chime:disconnect:659.25');
    assert.equal(chimeStarts.length, 2);
    assert.ok(chimeStarts[0] < firstChimeStop);
    assert.ok(firstChimeStop < firstChimeDisconnect);
    assert.ok(firstChimeDisconnect < chimeStarts[1]);
    assert.equal(mocks.createdPlayers.length, 1);

    announcer.stop();
    assert.equal(await secondTest, false);
    assert.equal(mocks.gainDisconnectCount, 8);
  } finally {
    mocks.restore();
  }
});

test('announcement plays the synthesized chime before offline speech', async () => {
  const mocks = installAudioMocks();

  try {
    const announcer = createQueueAnnouncer();
    assert.equal(await announcer.announce('001', '1'), true);
    assert.deepEqual(mocks.playedSources, [
      'asset:/audio/invite.mp3',
      'asset:/audio/0.mp3',
      'asset:/audio/0.mp3',
      'asset:/audio/1.mp3',
      'asset:/audio/counter.mp3',
      'asset:/audio/1.mp3',
      'asset:/audio/ending.mp3',
    ]);
  } finally {
    mocks.restore();
  }
});

test('dedupes the same normalized queue and channel across announcer instances for four seconds', async () => {
  const mocks = installAudioMocks({ audioDurationMs: 20 });
  const originalDateNow = Date.now;
  let fakeNow = originalDateNow();
  Date.now = () => fakeNow;

  try {
    const firstAnnouncer = createQueueAnnouncer();
    const secondAnnouncer = createQueueAnnouncer();
    const firstPayload = { queueNumber: 'D001', channel: '1', announcementId: 'call-001' };
    const duplicatePayload = {
      queueNumber: 'D-001',
      channel: 'ช่องรับยา 1',
      announcementId: 'call-002',
    };
    const first = firstAnnouncer.announce(firstPayload.queueNumber, firstPayload.channel);
    await new Promise(resolve => setTimeout(resolve, 10));
    const duplicate = secondAnnouncer.announce(duplicatePayload.queueNumber, duplicatePayload.channel);

    assert.notEqual(firstPayload.announcementId, duplicatePayload.announcementId);
    assert.deepEqual(await Promise.all([first, duplicate]), [true, false]);
    assert.equal(mocks.ttsRequests.length, 1);
    assert.equal(mocks.playedSources.length, 1);
    assert.deepEqual(mocks.endedSources, mocks.playedSources);

    fakeNow += 4000;
    assert.equal(await secondAnnouncer.announce(duplicatePayload.queueNumber, duplicatePayload.channel), true);
    assert.equal(mocks.ttsRequests.length, 2);
  } finally {
    Date.now = originalDateNow;
    mocks.restore();
  }
});

test('allows an explicit server-issued recall ID for the same queue and skips its duplicate', async () => {
  const mocks = installAudioMocks();

  try {
    const announcer = createQueueAnnouncer();
    assert.equal(await announcer.announce('D001', '1', 'call-001'), true);
    assert.equal(await announcer.announce('D001', '1', 'call-002'), true);
    assert.equal(await announcer.announce('D001', '1', 'call-002'), false);
    assert.deepEqual(mocks.playedSources, [
      'tts:ขอเชิญหมายเลข ดี ศูนย์ ศูนย์ หนึ่ง ที่ช่องรับยา 1 ค่ะ',
      'tts:ขอเชิญหมายเลข ดี ศูนย์ ศูนย์ หนึ่ง ที่ช่องรับยา 1 ค่ะ',
    ]);
  } finally {
    mocks.restore();
  }
});

test('clears audio timeouts and event listeners after playback finishes', async () => {
  const mocks = installAudioMocks();

  try {
    const announcer = createQueueAnnouncer();
    assert.equal(await announcer.announce('D001', '1', 'call-timer-check'), true);
    assert.equal(mocks.pendingWindowTimerCount, 0);
    assert.ok(mocks.createdPlayers.every(player => player.listeners.size === 0));
    assert.equal(mocks.createdPlayers.length, 1);
  } finally {
    mocks.restore();
  }
});

test('clears audio timeouts and event listeners when playback is cancelled', async () => {
  const mocks = installAudioMocks({ audioDurationMs: 500 });

  try {
    const announcer = createQueueAnnouncer();
    const playback = announcer.announce('D001', '1', 'call-cancel-check');
    await new Promise(resolve => setTimeout(resolve, 10));
    announcer.disable();
    assert.equal(await playback, false);
    assert.equal(mocks.pendingWindowTimerCount, 0);
    assert.ok(mocks.createdPlayers.every(player => player.listeners.size === 0));
  } finally {
    mocks.restore();
  }
});

test('announcer stop cancels active audio and does not continue the playlist', async () => {
  const mocks = installAudioMocks({ audioDurationMs: 250 });

  try {
    const announcer = createQueueAnnouncer();
    const playback = announcer.announce('987', '9');
    for (let attempt = 0; attempt < 300 && mocks.playedSources.length === 0; attempt += 1) {
      await new Promise(resolve => setTimeout(resolve, 5));
    }

    assert.deepEqual(mocks.playedSources, ['asset:/audio/invite.mp3']);
    const audio = globalThis.__ONAKAE_SHARED_AUDIO__;
    assert.equal(audio.playing, true);
    announcer.stop();

    assert.equal(await playback, false);
    assert.equal(audio.playing, false);
    assert.equal(audio.onended, null);
    assert.equal(audio.onerror, null);
    assert.equal(mocks.playedSources.length, 1);
    assert.equal(mocks.pendingWindowTimerCount, 0);
  } finally {
    mocks.restore();
  }
});

test('manual audio tests do not reserve the automatic announcement cooldown', async () => {
  const mocks = installAudioMocks();

  try {
    const announcer = createQueueAnnouncer();
    assert.equal(await announcer.test('D038', '5'), true);
    assert.equal(await announcer.announce('D038', '5'), true);
    assert.equal(mocks.ttsRequests.length, 2);
  } finally {
    mocks.restore();
  }
});

test('rings first then uses one full-phrase online TTS request for D001', async () => {
  const mocks = installAudioMocks();

  try {
    const announcer = createQueueAnnouncer();
    assert.equal(announcer.setRate(0.9), 1.1);
    assert.equal(await announcer.announce('D001', '2'), true);

    assert.deepEqual(mocks.ttsRequests, ['ขอเชิญหมายเลข ดี ศูนย์ ศูนย์ หนึ่ง ที่ช่องรับยา 2 ค่ะ']);
    assert.deepEqual(mocks.playedSources, [
      'tts:ขอเชิญหมายเลข ดี ศูนย์ ศูนย์ หนึ่ง ที่ช่องรับยา 2 ค่ะ',
    ]);
    assert.deepEqual(mocks.playbackSettings, [
      {
        playbackRate: 1.1,
        defaultPlaybackRate: 1.1,
        preservesPitch: true,
        mozPreservesPitch: true,
        webkitPreservesPitch: true,
      },
    ]);
    const ttsFetchIndex = mocks.events.findIndex(event => event.startsWith('fetch:/api/display/tts?'));
    assert.ok(mocks.events.indexOf('chime:start:659.25') < ttsFetchIndex);
  } finally {
    mocks.restore();
  }
});

test('a second announcer stops the first announcement without overlapping audio', async () => {
  const mocks = installAudioMocks({ audioDurationMs: 60 });

  try {
    const firstAnnouncer = createQueueAnnouncer();
    const secondAnnouncer = createQueueAnnouncer();
    const first = firstAnnouncer.announce('D017', '4');
    await new Promise(resolve => setTimeout(resolve, 10));
    const second = secondAnnouncer.announce('D018', '4');

    assert.deepEqual(await Promise.all([first, second]), [false, true]);
    assert.equal(mocks.maxConcurrentAudioCount, 1);
    assert.equal(mocks.createdPlayers.length, 1);
    assert.equal(mocks.playedSources.length, 1);
    assert.ok(mocks.events.indexOf('chime:disconnect:659.25') < mocks.events.lastIndexOf('chime:start:659.25'));
  } finally {
    mocks.restore();
  }
});

test('a new recall ID cuts off the previous speech and starts one fresh announcement', async () => {
  const mocks = installAudioMocks({ audioDurationMs: 500 });

  try {
    const announcer = createQueueAnnouncer();
    const first = announcer.announce('D019', '4', 'recall-id-1');
    for (let attempt = 0; attempt < 400 && !mocks.playedSources.some(source => source.startsWith('tts:')); attempt += 1) {
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    assert.ok(mocks.playedSources.some(source => source.startsWith('tts:')));
    const firstSpeechIndex = mocks.events.findIndex(event => event.startsWith('play:tts:'));
    const previousCancelCount = mocks.speechSynthesisCancelCount;

    const second = announcer.announce('D019', '4', 'recall-id-2');
    assert.deepEqual(await Promise.all([first, second]), [false, true]);

    const clearedSourceIndex = mocks.events.findIndex((event, index) => index > firstSpeechIndex && event === 'clear:src');
    const secondChimeIndex = mocks.events.lastIndexOf('chime:start:659.25');
    assert.ok(clearedSourceIndex > firstSpeechIndex);
    assert.ok(clearedSourceIndex < secondChimeIndex);
    assert.ok(mocks.audioPauseCount > 0);
    assert.ok(mocks.speechSynthesisCancelCount > previousCancelCount);
    assert.equal(mocks.maxConcurrentAudioCount, 1);
    assert.equal(mocks.playedSources.filter(source => source.startsWith('tts:')).length, 2);
    assert.equal(mocks.createdPlayers[0].src, '');
  } finally {
    mocks.restore();
  }
});

test('does not overlap audio when two queue announcements are requested 10ms apart', async () => {
  const mocks = installAudioMocks({ audioDurationMs: 40 });

  try {
    const announcer = createQueueAnnouncer();
    const first = announcer.announce('D021', '1');
    await new Promise(resolve => setTimeout(resolve, 10));
    const second = announcer.announce('D022', '1');

    assert.deepEqual(await Promise.all([first, second]), [false, true]);
    assert.equal(mocks.maxConcurrentAudioCount, 1);
  } finally {
    mocks.restore();
  }
});

test('skips a duplicate announcement ID while its single speech round is playing', async () => {
  const mocks = installAudioMocks({ audioDurationMs: 20 });

  try {
    const announcer = createQueueAnnouncer();
    const first = announcer.announce('D025', '1', 'single-call-025');
    await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(await announcer.announce('D026', '2', 'single-call-025'), false);

    assert.equal(await first, true);
    assert.equal(mocks.events.filter(event => event === 'chime:start:659.25').length, 1);
    assert.equal(mocks.maxConcurrentAudioCount, 1);
  } finally {
    mocks.restore();
  }
});

test('falls back from failed D001 TTS to offline digits without browser speech synthesis', async () => {
  const mocks = installAudioMocks({ failOnlineTts: true });

  try {
    const announcer = createQueueAnnouncer();
    assert.equal(await announcer.announce('D001', '3'), true);
    assert.deepEqual(mocks.ttsRequests, ['ขอเชิญหมายเลข ดี ศูนย์ ศูนย์ หนึ่ง ที่ช่องรับยา 3 ค่ะ']);
    assert.deepEqual(mocks.playedSources, [
      'asset:/audio/invite.mp3',
      'asset:/audio/0.mp3',
      'asset:/audio/0.mp3',
      'asset:/audio/1.mp3',
      'asset:/audio/counter.mp3',
      'asset:/audio/3.mp3',
      'asset:/audio/ending.mp3',
    ]);
    assert.equal(mocks.createdPlayers.length, 1);
    assert.ok(mocks.playbackSettings.every(setting => setting.preservesPitch === true));
    const ttsFetchIndex = mocks.events.findIndex(event => event.startsWith('fetch:/api/display/tts?'));
    assert.ok(mocks.events.indexOf('chime:start:659.25') < ttsFetchIndex);
  } finally {
    mocks.restore();
  }
});

test('builds supported letter queue text without requiring letter audio files', () => {
  assert.equal(
    buildQueueAnnouncementText('D001', '1'),
    'ขอเชิญหมายเลข ดี ศูนย์ ศูนย์ หนึ่ง ที่ช่องรับยา 1 ค่ะ',
  );
});

test('does not keep a failed playback signature locked', () => {
  const dedupe = createPlaybackDedupe();
  assert.equal(dedupe.tryBegin('D001|1|call-1', 'announcement-1'), true);
  assert.equal(dedupe.tryBegin('D001|1|call-1', 'announcement-1'), false);

  dedupe.fail('D001|1|call-1', 'announcement-1');
  assert.equal(dedupe.inFlightSignatures.has('D001|1|call-1'), false);
  assert.equal(dedupe.inFlightAnnouncementIds.has('announcement-1'), false);
  assert.equal(dedupe.isCompleted('D001|1|call-1'), false);
  assert.equal(dedupe.tryBegin('D001|1|recall', 'announcement-1'), true);

  dedupe.complete('D001|1|recall', 'announcement-1');
  assert.equal(dedupe.isCompleted('D001|1|recall'), true);
  assert.equal(dedupe.tryBegin('D001|1|recall', 'announcement-1'), false);
});

test('does not attempt playback while TV audio is disabled', async () => {
  const mocks = installAudioMocks();
  try {
    const announcer = createQueueAnnouncer();
    announcer.setEnabled(false);
    assert.equal(await announcer.announce('001', '1'), false);
    assert.equal(announcer.isEnabled(), false);
  } finally {
    mocks.restore();
  }
});
