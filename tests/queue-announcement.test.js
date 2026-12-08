import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildOfflinePlaylist,
  buildQueueAnnouncementText,
  buildSpeechSegments,
  extractChannelDigits,
} from '../home/home_user/display/announcement.js';
import { queueSignature } from '../home/home_user/display/display-model.js';
import { createPlaybackDedupe } from '../home/home_user/display/playback-dedupe.js';

test('builds real-time Thai speech for queue numbers and service points', () => {
  assert.equal(
    buildQueueAnnouncementText('123', 'ช่องจ่ายยา 2 (2)'),
    'ขอเชิญหมายเลข หนึ่ง สอง สาม ที่ช่องรับยา 2 ค่ะ',
  );
});

test('speaks letter-prefixed queue numbers letter by letter', () => {
  assert.equal(
    buildQueueAnnouncementText('D001', '2'),
    'ขอเชิญหมายเลข ดี ศูนย์ ศูนย์ หนึ่ง ที่ช่องรับยา 2 ค่ะ',
  );
  assert.deepEqual(buildSpeechSegments('D001', '2'), [
    'ขอเชิญหมายเลขคิว',
    'ดี , ศูนย์ , ศูนย์ , หนึ่ง',
    'รับยาที่',
    'ช่องจ่ายยา , สอง',
    'ค่ะ',
  ]);
  assert.equal(buildOfflinePlaylist('D001', '2'), null);
});

test('announces the queue number without requiring a configured service point', () => {
  assert.equal(
    buildQueueAnnouncementText('001', ''),
    'ขอเชิญหมายเลข ศูนย์ ศูนย์ หนึ่ง ค่ะ',
  );
  assert.deepEqual(buildSpeechSegments('D001', ''), [
    'ขอเชิญหมายเลขคิว',
    'ดี , ศูนย์ , ศูนย์ , หนึ่ง',
    'ค่ะ',
  ]);
  assert.deepEqual(buildOfflinePlaylist('001', ''), [
    'invite.mp3',
    '0.mp3',
    '0.mp3',
    '1.mp3',
    'ending.mp3',
  ]);
});

test('builds the offline speech clip sequence separately from the synthesized chime', () => {
  assert.deepEqual(buildOfflinePlaylist('001', '2'), [
    'invite.mp3',
    '0.mp3',
    '0.mp3',
    '1.mp3',
    'counter.mp3',
    '2.mp3',
    'ending.mp3',
  ]);
});

test('rejects invalid queue numbers and omits invalid service points without blocking speech', () => {
  assert.equal(extractChannelDigits('ช่องจ่ายยา 1 (1)'), '1');
  assert.equal(buildQueueAnnouncementText('001', '0'), 'ขอเชิญหมายเลข ศูนย์ ศูนย์ หนึ่ง ค่ะ');
  assert.throws(() => buildQueueAnnouncementText('INVALID*', '1'), /เฉพาะตัวเลข/);
});

test('dedupes the same in-flight announcement ID across channels 10ms apart', async () => {
  const dedupe = createPlaybackDedupe();
  const playedFrom = [];

  function receive(signature, announcementId, source) {
    if (!dedupe.tryBegin(signature, announcementId)) return Promise.resolve(false);
    playedFrom.push(source);
    return new Promise(resolve => {
      setTimeout(() => {
        dedupe.complete(signature, announcementId);
        resolve(true);
      }, 40);
    });
  }

  const ssePlayback = receive('D001|1|sse-signature', 'announcement-1', 'SSE');
  await new Promise(resolve => setTimeout(resolve, 10));
  const broadcastPlayback = receive('D001|1|broadcast-signature', 'announcement-1', 'BroadcastChannel');

  assert.deepEqual(await Promise.all([ssePlayback, broadcastPlayback]), [true, false]);
  assert.deepEqual(playedFrom, ['SSE']);
  assert.equal(dedupe.inFlightAnnouncementIds.size, 0);
});

test('does not re-announce a queue after polling or SSE reconnect, but allows a new recall ID', () => {
  const dedupe = createPlaybackDedupe();
  const playedFrom = [];
  let now = 1000;
  const originalNow = Date.now;
  Date.now = () => now;

  function receive(call, source) {
    const announcementId = String(call.announcementId || '');
    const queueKey = `${call.queueNumber}|${call.channel}`;
    const serverIssuedId = call.announcementIdIsServerIssued === true;
    const signature = queueSignature(call);
    if (!dedupe.tryBegin(signature, announcementId, { queueKey, serverIssuedId })) return false;
    playedFrom.push(source);
    dedupe.complete(signature, announcementId, { queueKey, serverIssuedId });
    return true;
  }

  try {
    const firstCall = {
      queueNumber: 'D001',
      channel: '1',
      announcementId: 'call-001',
      announcementIdIsServerIssued: true,
    };
    assert.equal(receive(firstCall, 'BroadcastChannel'), true);

    now += 5100;
    assert.equal(receive({ ...firstCall }, 'Polling'), false);
    assert.equal(receive({ ...firstCall }, 'SSE reconnect'), false);
    assert.equal(receive({ ...firstCall }, 'localStorage'), false);

    const recall = { ...firstCall, announcementId: 'call-002' };
    assert.equal(receive(recall, 'Recall BroadcastChannel'), true);
    assert.equal(receive({ ...recall }, 'Polling after recall'), false);
    assert.deepEqual(playedFrom, ['BroadcastChannel', 'Recall BroadcastChannel']);
  } finally {
    Date.now = originalNow;
  }
});

test('skips fallback IDs for an already announced queue/channel despite a changed signature', () => {
  const dedupe = createPlaybackDedupe();
  const queueKey = 'D001|1';
  const firstSignature = 'D001|1|old-snapshot';
  const laterSignature = 'D001|1|new-snapshot';

  assert.equal(dedupe.tryBegin(firstSignature, 'old-snapshot', { queueKey }), true);
  dedupe.complete(firstSignature, 'old-snapshot', { queueKey });
  assert.equal(dedupe.tryBegin(laterSignature, 'new-snapshot', { queueKey }), false);
});
