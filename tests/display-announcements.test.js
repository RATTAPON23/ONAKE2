import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createAnnouncementId,
  createDisplayAnnouncement,
  createQueueAnnouncementId,
  formatDisplayEvent,
} from '../services/displayAnnouncements.js';

test('creates a masked, non-identifying announcement ID that changes on recall', () => {
  const first = createDisplayAnnouncement({
    patientName: 'นาย สมชาย กนกวรรณ',
    hn: 'SYNTHETIC-HN',
    vn: 'SYNTHETIC-VN',
    queueNumber: 'D001',
    channel: '1',
    calltime: '10:00:00',
    lastCalledAt: '2026-12-02 10:00:00',
    calledAt: '2026-12-02 10:00:00',
    callRevision: 1,
    announcementId: 'call-100',
  });
  const recalled = createDisplayAnnouncement({
    patientName: first.patientName,
    queueNumber: first.queueNumber,
    channel: first.channel,
    calltime: first.calltime,
    lastCalledAt: first.lastCalledAt,
    callRevision: 2,
    announcementId: 'call-101',
  });

  assert.equal(first.patientName, 'นาย สม*** กนก****');
  assert.equal(first.announcementId, 'call-100');
  assert.equal(first.announcementIdIsServerIssued, true);
  assert.notEqual(first.announcementId, recalled.announcementId);
  assert.equal(first.lastCalledAt, '2026-12-02 10:00:00');
  assert.equal(first.calledAt, '2026-12-02 10:00:00');
  assert.equal(Object.hasOwn(first, 'hn'), false);
  assert.equal(Object.hasOwn(first, 'vn'), false);
});

test('formats an SSE event with a safe event ID and JSON payload', () => {
  const announcement = createDisplayAnnouncement({
    patientName: 'Ms. Alexandra Robertson',
    queueNumber: 'D002',
    channel: '2',
    lastCalledAt: '2026-12-02 10:01:00',
    callRevision: 1,
  });
  const event = formatDisplayEvent(announcement);

  assert.match(event, /^id: [A-Za-z0-9_-]+\n/);
  assert.match(event, /event: queue-announcement\n/);
  assert.match(event, /data: \{"patientName":"Ms\. Ale\*\*\*\*\*\* Rob\*\*\*\*\*\*"/);
  assert.ok(event.endsWith('\n\n'));
});

test('creates a fresh timestamp-and-random announcement ID and preserves it for display polling', () => {
  const firstId = createAnnouncementId(1764670000000, () => 0.125);
  const secondId = createAnnouncementId(1764670000000, () => 0.25);
  const announcement = createDisplayAnnouncement({
    patientName: 'นาย ดี ใจ',
    queueNumber: 'D001',
    channel: '1',
    announcementId: firstId,
  });

  assert.equal(firstId, '1764670000000-0.125');
  assert.notEqual(firstId, secondId);
  assert.equal(announcement.announcementId, firstId);
});

test('creates a stable non-identifying announcement ID from legacy call metadata', () => {
  const call = {
    hn: 'SYNTHETIC-HN',
    vn: 'SYNTHETIC-VN',
    queueNumber: 'D001',
    channel: '1',
    lastCalledAt: '2026-12-03 10:00:00',
    callRevision: 1,
  };
  const firstId = createQueueAnnouncementId(call);
  const laterId = createQueueAnnouncementId({ ...call });
  const recalledId = createQueueAnnouncementId({ ...call, callRevision: 2 });
  const announcement = createDisplayAnnouncement({ ...call, announcementId: firstId });

  assert.equal(firstId, laterId);
  assert.notEqual(firstId, recalledId);
  assert.match(firstId, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(announcement.announcementIdIsServerIssued, true);
  assert.equal(JSON.stringify(announcement).includes(call.hn), false);
  assert.equal(JSON.stringify(announcement).includes(call.vn), false);
});

test('display polling preserves a stable snapshot ID and calledAt without creating a new one', () => {
  const originalNow = Date.now;
  Date.now = () => {
    throw new Error('display projection must not generate a current timestamp');
  };

  try {
    const snapshot = {
      queueNumber: 'D001',
      channel: '1',
      calledAt: '2026-12-03 10:00:00',
      lastCalledAt: '2026-12-03 10:00:00',
      callRevision: 2,
    };
    const first = createDisplayAnnouncement(snapshot);
    const later = createDisplayAnnouncement(snapshot);

    assert.equal(first.announcementId, later.announcementId);
    assert.equal(first.announcementIdIsServerIssued, false);
    assert.equal(first.calledAt, '2026-12-03 10:00:00');
    assert.equal(later.calledAt, first.calledAt);
  } finally {
    Date.now = originalNow;
  }
});
