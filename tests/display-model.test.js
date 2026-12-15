import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getBangkokDateKey,
  getMissedCalls,
  isCallFromBangkokDate,
  normalizeQueueCall,
  orderDisplayCalls,
  queueSignature,
  selectRecentCalls,
} from '../home/home_user/display/display-model.js';

test('normalizes queue and counter aliases before playback', () => {
  assert.deepEqual(normalizeQueueCall({ queue_no: ' D - 001 ', counter: 'ช่องรับยา 1' }), {
    queue_no: ' D - 001 ',
    counter: 'ช่องรับยา 1',
    queueNumber: 'D001',
    channel: '1',
  });
  assert.deepEqual(normalizeQueueCall({ code: 'A001', servicePoint: 'Counter 2' }), {
    code: 'A001',
    servicePoint: 'Counter 2',
    queueNumber: 'A001',
    channel: '2',
  });
});

test('omits missing or invalid service points without losing the queue number', () => {
  assert.deepEqual(normalizeQueueCall({ queue_no: 'A001', counterNumber: '100' }), {
    queue_no: 'A001',
    counterNumber: '100',
    queueNumber: 'A001',
    channel: '',
  });
  assert.equal(normalizeQueueCall({ queue_no: 'A001', counterNumber: '01' }).channel, '1');
});

test('normalizes duplicate patient-name lines and legacy service-point fields', () => {
  const call = normalizeQueueCall({
    queue_no: 'D001',
    patientName: 'นาย สม*** ใจ****\nนาย สม*** ใจ****',
    chanel: 'ช่องรับยา 3',
  });

  assert.equal(call.patientName, 'นาย สม*** ใจ****');
  assert.equal(call.channel, '3');
});

test('orders the newest announcement first and keeps channel information available', () => {
  const calls = orderDisplayCalls([
    { queueNumber: 'D001', serverSessionId: 'session', announcementSeq: 4, lastCalledAt: '2026-12-01 10:00:00' },
    { queueNumber: 'D002', serverSessionId: 'session', announcementSeq: 5, lastCalledAt: '2026-12-01 10:01:00', chanel: '2' },
  ]);

  assert.equal(calls[0].queueNumber, 'D002');
  assert.equal(normalizeQueueCall(calls[0]).channel, '2');
});

test('uses the Bangkok calendar date when deciding whether calls are current', () => {
  const justAfterBangkokMidnight = new Date('2026-12-01T17:05:00.000Z');
  assert.equal(getBangkokDateKey(justAfterBangkokMidnight), '2026-12-02');
  assert.equal(isCallFromBangkokDate({
    lastCalledAt: '2026-12-01T17:05:00.000Z',
  }, '2026-12-02'), true);
  assert.equal(isCallFromBangkokDate({
    lastCalledAt: '2026-12-01 16:59:00',
  }, '2026-12-02'), false);
});

test('builds a stable queue signature and changes it when the same queue is recalled', () => {
  const firstCall = { queueNumber: 'A001', channel: '2', announcementId: 'call-1' };

  assert.equal(queueSignature(firstCall), 'A001|2|call-1');
  assert.equal(queueSignature({ ...firstCall }), queueSignature(firstCall));
  assert.notEqual(queueSignature({ ...firstCall, announcementId: 'call-2' }), queueSignature(firstCall));
  assert.equal(queueSignature({ queueNumber: 'A001', channel: '2', updatedAt: 'updated-1' }), 'A001|2|updated-1');
  assert.equal(queueSignature({ queue_no: 'A - 001', counterNumber: 'ช่องรับยา 2', announcement_id: 'call-3' }), 'A001|2|call-3');
});

test('selects up to four previous unique queues without repeating the current queue', () => {
  const calls = [
    { queueNumber: 'D001', channel: '1' },
    { queueNumber: 'D001', channel: '2' },
    { queueNumber: 'D002', channel: '2' },
    { queueNumber: 'D003', channel: '1' },
    { queueNumber: 'D004', channel: '3' },
    { queueNumber: 'D005', channel: '1' },
    { queueNumber: 'D006', channel: '4' },
  ];

  assert.deepEqual(selectRecentCalls(calls).map(call => call.queueNumber), ['D002', 'D003', 'D004', 'D005']);
});

test('selects only calls explicitly marked skipped or not found', () => {
  const calls = [
    { queueNumber: 'D001', status: 'called' },
    { queueNumber: 'D002', status: 'no-show' },
    { queueNumber: 'D003', not_found: true },
  ];

  assert.deepEqual(getMissedCalls(calls).map(call => call.queueNumber), ['D002', 'D003']);
  assert.deepEqual(getMissedCalls(null), []);
});
