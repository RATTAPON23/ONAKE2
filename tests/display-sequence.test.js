import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACTIVE_SPEAKER_STORAGE_KEY,
  createCrossTabSequencePlayer,
  createDisplaySequenceGate,
  getDisplayBaselineSequence,
  listenForCrossTabStop,
} from '../home/home_user/display/display-sequence.js';

const queueUpdate = (announcementSeq, queueNumber = 'D001') => ({
  serverSessionId: 'session-a',
  announcementSeq,
  queueNumber,
  channel: '1',
});

test('only one of four simultaneous transport updates with the same sequence is announced', async () => {
  let claimCount = 0;
  let announceCount = 0;
  const gate = createDisplaySequenceGate({
    playSequence: async (_session, _seq, state, source, announce) => {
      claimCount += 1;
      await announce(state, source);
      return true;
    },
    announce: async () => { announceCount += 1; },
  });

  await gate.handleDisplayUpdate({ serverSessionId: 'session-a', announcementSeq: 0 }, 'Polling baseline');
  const updates = ['BroadcastChannel', 'SSE', 'storage', 'Polling']
    .map(source => gate.handleDisplayUpdate(queueUpdate(1), source));
  assert.equal(gate.getState().lastProcessedSeq, 1);

  assert.deepEqual(await Promise.all(updates), [true, false, false, false]);
  assert.equal(claimCount, 1);
  assert.equal(announceCount, 1);
});

test('preserves a queue event received before the first polling baseline', () => {
  const baseline = getDisplayBaselineSequence(
    { serverSessionId: 'session-a', announcementSeq: 3 },
    [
      { source: 'SSE display-state', state: { serverSessionId: 'session-a', announcementSeq: 3 } },
      { source: 'SSE', state: queueUpdate(3) },
    ],
  );

  assert.equal(baseline, 2);
});

test('preserves and announces a queue event without a service point', async () => {
  let announceCount = 0;
  const gate = createDisplaySequenceGate({
    playSequence: async (_session, _seq, state, source, announce) => {
      await announce(state, source);
      return true;
    },
    announce: async state => {
      assert.equal(state.channel, '');
      announceCount += 1;
    },
  });

  const call = { ...queueUpdate(1), channel: '' };
  assert.equal(getDisplayBaselineSequence(
    { serverSessionId: 'session-a', announcementSeq: 1 },
    [{ source: 'SSE', state: call }],
  ), 0);
  await gate.handleDisplayUpdate({ serverSessionId: 'session-a', announcementSeq: 0 }, 'Polling baseline');
  assert.equal(await gate.handleDisplayUpdate(call, 'SSE'), true);
  assert.equal(announceCount, 1);
});

test('the same announcement arriving from SSE and polling is announced once', async () => {
  let announceCount = 0;
  const gate = createDisplaySequenceGate({
    playSequence: async (_session, _seq, state, source, announce) => {
      await announce(state, source);
      return true;
    },
    announce: async () => { announceCount += 1; },
  });

  await gate.handleDisplayUpdate({ serverSessionId: 'session-a', announcementSeq: 0 }, 'Polling baseline');
  const updates = await Promise.all([
    gate.handleDisplayUpdate(queueUpdate(1), 'SSE'),
    gate.handleDisplayUpdate(queueUpdate(1), 'Polling'),
  ]);

  assert.deepEqual(updates, [true, false]);
  assert.equal(announceCount, 1);
});

test('reconnect and polling updates do not replay a processed sequence after ten seconds', async () => {
  const originalNow = Date.now;
  let fakeNow = originalNow();
  Date.now = () => fakeNow;
  let announceCount = 0;
  const gate = createDisplaySequenceGate({
    playSequence: async (_session, _seq, state, source, announce) => {
      await announce(state, source);
      return true;
    },
    announce: async () => { announceCount += 1; },
  });

  try {
    await gate.handleDisplayUpdate({ serverSessionId: 'session-a', announcementSeq: 0 }, 'Polling baseline');
    assert.equal(await gate.handleDisplayUpdate(queueUpdate(1), 'BroadcastChannel'), true);
    fakeNow += 10_000;
    assert.equal(await gate.handleDisplayUpdate(queueUpdate(1), 'Polling'), false);
    assert.equal(await gate.handleDisplayUpdate(queueUpdate(1), 'SSE'), false);
    assert.equal(announceCount, 1);
  } finally {
    Date.now = originalNow;
  }
});

test('a recall with the next server sequence is announced once', async () => {
  let announceCount = 0;
  const gate = createDisplaySequenceGate({
    playSequence: async (_session, _seq, state, source, announce) => {
      await announce(state, source);
      return true;
    },
    announce: async () => { announceCount += 1; },
  });

  await gate.handleDisplayUpdate({ serverSessionId: 'session-a', announcementSeq: 0 }, 'Polling baseline');
  assert.equal(await gate.handleDisplayUpdate(queueUpdate(1), 'BroadcastChannel'), true);
  assert.equal(await gate.handleDisplayUpdate(queueUpdate(2), 'BroadcastChannel'), true);
  assert.equal(await gate.handleDisplayUpdate(queueUpdate(2), 'Polling'), false);
  assert.equal(announceCount, 2);
});

test('a different server session is adopted silently from a display-state event', async () => {
  let announceCount = 0;
  const gate = createDisplaySequenceGate({
    playSequence: async (_session, _seq, state, source, announce) => {
      await announce(state, source);
      return true;
    },
    announce: async () => { announceCount += 1; },
  });

  await gate.handleDisplayUpdate({ serverSessionId: 'session-a', announcementSeq: 4 }, 'Polling baseline');
  assert.equal(await gate.handleDisplayUpdate({
    serverSessionId: 'session-b',
    announcementSeq: 2,
  }, 'SSE display-state'), false);
  assert.deepEqual(gate.getState(), { activeSessionId: 'session-b', lastProcessedSeq: 2 });
  assert.equal(announceCount, 0);
  assert.equal(await gate.handleDisplayUpdate({
    ...queueUpdate(3),
    serverSessionId: 'session-b',
  }, 'BroadcastChannel'), true);
  assert.equal(announceCount, 1);
});

test('announces the first real queue event after the server session changes', async () => {
  let announceCount = 0;
  const gate = createDisplaySequenceGate({
    playSequence: async (_session, _seq, state, source, announce) => {
      await announce(state, source);
      return true;
    },
    announce: async () => { announceCount += 1; },
  });

  await gate.handleDisplayUpdate({ serverSessionId: 'session-a', announcementSeq: 4 }, 'Polling baseline');
  assert.equal(await gate.handleDisplayUpdate({
    ...queueUpdate(1),
    serverSessionId: 'session-b',
  }, 'SSE'), true);
  assert.deepEqual(gate.getState(), { activeSessionId: 'session-b', lastProcessedSeq: 1 });
  assert.equal(announceCount, 1);
});

test('a newer queue stops current speech before acquiring the Web Lock', async () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
  let lockTail = Promise.resolve();
  const locks = {
    request: async (_name, options, callback) => {
      assert.deepEqual(options, { mode: 'exclusive' });
      const previousLock = lockTail;
      let releaseLock;
      lockTail = new Promise(resolve => { releaseLock = resolve; });
      await previousLock;
      try {
        return await callback();
      } finally {
        releaseLock();
      }
    },
  };
  const channelListeners = [new Set(), new Set()];
  const channels = channelListeners.map((listeners, index) => ({
    addEventListener(_type, listener) { listeners.add(listener); },
    removeEventListener(_type, listener) { listeners.delete(listener); },
    postMessage(data) {
      channelListeners[1 - index].forEach(listener => listener({ data }));
    },
  }));
  const stopCounts = [0, 0];
  let resolveFirst;
  const firstSpeechFinished = new Promise(resolve => { resolveFirst = resolve; });
  channels.forEach((channel, index) => {
    listenForCrossTabStop({
      channel,
      storage,
      tabId: `tab-${index + 1}`,
      stopAudio: () => {
        stopCounts[index] += 1;
        if (index === 0) resolveFirst();
      },
      eventTarget: { addEventListener() {}, removeEventListener() {} },
    });
  });
  let activeSpeakers = 0;
  let maximumSpeakers = 0;
  const starts = [];
  const announcers = [0, 1].map(index => async (_state, _source) => {
    activeSpeakers += 1;
    maximumSpeakers = Math.max(maximumSpeakers, activeSpeakers);
    starts.push(index + 1);
    if (index === 0) await firstSpeechFinished;
    activeSpeakers -= 1;
  });
  const players = channels.map((channel, index) => createCrossTabSequencePlayer({
    storage,
    locks,
    channel,
    tabId: `tab-${index + 1}`,
    stopAudio: () => {
      if (index === 0) resolveFirst();
    },
  }));
  const gates = players.map((player, index) => createDisplaySequenceGate({
    playSequence: player.play,
    announce: announcers[index],
  }));

  await Promise.all(gates.map(gate => (
    gate.handleDisplayUpdate({ serverSessionId: 'session-a', announcementSeq: 0 }, 'Polling baseline')
  )));
  const firstPlayback = gates[0].handleDisplayUpdate(queueUpdate(1), 'SSE');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(starts, [1]);
  const secondPlayback = gates[1].handleDisplayUpdate(queueUpdate(2), 'SSE');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(starts, [1, 2]);
  assert.equal(stopCounts[0], 1);
  assert.deepEqual(await Promise.all([firstPlayback, secondPlayback]), [true, true]);
  assert.deepEqual(starts, [1, 2]);
  assert.equal(maximumSpeakers, 1);
  assert.equal(stopCounts[0], 1);
  assert.equal(values.get('onakae_tv_played_seq'), 'session-a:2');
});

test('fallback stop signal in localStorage stops the previous speaker for a newer sequence', async () => {
  const values = new Map();
  const storageListeners = new Set();
  const storage = {
    getItem: key => values.get(key) || null,
    setItem: (key, value) => {
      values.set(key, value);
      storageListeners.forEach(listener => listener({ key, newValue: value }));
    },
    removeItem: key => values.delete(key),
  };
  let stopped = 0;
  let finishFirst;
  const firstSpeechFinished = new Promise(resolve => { finishFirst = resolve; });
  listenForCrossTabStop({
    channel: null,
    storage,
    tabId: 'tab-1',
    stopAudio: () => {
      stopped += 1;
      finishFirst();
    },
    eventTarget: {
      addEventListener(_type, listener) { storageListeners.add(listener); },
      removeEventListener(_type, listener) { storageListeners.delete(listener); },
    },
  });
  const firstPlayer = createCrossTabSequencePlayer({ storage, locks: null, channel: null, tabId: 'tab-1' });
  const nextPlayer = createCrossTabSequencePlayer({ storage, locks: null, channel: null, tabId: 'tab-2' });

  const firstPlayback = firstPlayer.play('session-a', 1, queueUpdate(1), 'Polling', async () => firstSpeechFinished);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(stopped, 0);
  const nextPlayback = nextPlayer.play('session-a', 2, queueUpdate(2), 'Polling', async () => {});
  assert.deepEqual(await Promise.all([firstPlayback, nextPlayback]), [true, true]);
  assert.equal(stopped, 1);
  const activeSpeakerValue = values.get(ACTIVE_SPEAKER_STORAGE_KEY);
  assert.equal(activeSpeakerValue, undefined);
});

test('fallback playback queues announcements serially when Web Locks are unavailable', async () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
  let finishFirst;
  const player = createCrossTabSequencePlayer({
    storage,
    locks: null,
    channel: null,
    tabId: 'tab-1',
    stopAudio: () => finishFirst?.(),
  });
  let activeSpeakers = 0;
  let maximumSpeakers = 0;
  const starts = [];
  const firstFinished = new Promise(resolve => { finishFirst = resolve; });
  const announce = async state => {
    activeSpeakers += 1;
    maximumSpeakers = Math.max(maximumSpeakers, activeSpeakers);
    starts.push(state.announcementSeq);
    if (state.announcementSeq === 1) await firstFinished;
    activeSpeakers -= 1;
  };

  const first = player.play('session-a', 1, queueUpdate(1), 'SSE', announce);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(starts, [1]);
  const second = player.play('session-a', 2, queueUpdate(2), 'Polling', announce);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(starts, [1, 2]);
  assert.deepEqual(await Promise.all([first, second]), [true, true]);
  assert.deepEqual(starts, [1, 2]);
  assert.equal(maximumSpeakers, 1);
});

test('fallback lock allows only one TV tab to announce the same sequence', async () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
  const players = ['tab-1', 'tab-2'].map(tabId => createCrossTabSequencePlayer({
    storage,
    locks: null,
    channel: null,
    tabId,
  }));
  const starts = [];
  let activeSpeakers = 0;
  let maximumSpeakers = 0;
  const announce = async (_state, source) => {
    activeSpeakers += 1;
    maximumSpeakers = Math.max(maximumSpeakers, activeSpeakers);
    starts.push(source);
    activeSpeakers -= 1;
  };

  const results = await Promise.all(players.map(player => (
    player.play('session-a', 1, queueUpdate(1), 'SSE', announce)
  )));

  assert.deepEqual(results, [true, false]);
  assert.deepEqual(starts, ['SSE']);
  assert.equal(maximumSpeakers, 1);
});
