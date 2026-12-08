import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequestDeduplicator } from '../services/requestDeduplicator.js';

test('คำขอเรียกคิวซ้ำในช่วงเวลาสั้นคืนผลเดิมโดยไม่กระจาย SSE ซ้ำ', async () => {
  let now = 1000;
  let sseBroadcastCount = 0;
  const deduplicator = createRequestDeduplicator({ cooldownMs: 300, now: () => now });
  const operation = async () => {
    sseBroadcastCount += 1;
    return { announcementId: 'synthetic-announcement' };
  };

  const first = await deduplicator.run('call:synthetic-vn:1', operation);
  const duplicate = await deduplicator.run('call:synthetic-vn:1', operation);
  assert.deepEqual(first, {
    value: { announcementId: 'synthetic-announcement' },
    duplicate: false,
  });
  assert.deepEqual(duplicate, {
    value: { announcementId: 'synthetic-announcement' },
    duplicate: true,
  });
  assert.equal(sseBroadcastCount, 1);

  now += 299;
  const rapidRepeat = await deduplicator.run('call:synthetic-vn:1', operation);
  assert.equal(rapidRepeat.duplicate, true);
  assert.equal(sseBroadcastCount, 1);

  now += 1;
  const newCall = await deduplicator.run('call:synthetic-vn:1', operation);
  assert.equal(newCall.duplicate, false);
  assert.equal(sseBroadcastCount, 2);
});

test('คำขอพร้อมกันใช้การทำงานและการกระจายประกาศเพียงครั้งเดียว', async () => {
  const deduplicator = createRequestDeduplicator();
  let sseBroadcastCount = 0;
  let resolveOperation;
  const operation = () => new Promise(resolve => {
    sseBroadcastCount += 1;
    resolveOperation = () => resolve({ announcementId: 'synthetic-announcement' });
  });
  const first = deduplicator.run('next:1', operation);
  const duplicate = deduplicator.run('next:1', operation);
  await new Promise(resolve => setImmediate(resolve));
  resolveOperation();

  const [firstResult, duplicateResult] = await Promise.all([first, duplicate]);
  assert.equal(firstResult.duplicate, false);
  assert.equal(duplicateResult.duplicate, true);
  assert.equal(sseBroadcastCount, 1);
});

test('คิวใหม่ในช่องเดิมเรียกได้ทันทีระหว่างช่วงกันคำขอซ้ำของคิวก่อนหน้า', async () => {
  const deduplicator = createRequestDeduplicator({ cooldownMs: 300 });
  let sseBroadcastCount = 0;
  const operation = async () => {
    sseBroadcastCount += 1;
    return { announcementId: `synthetic-${sseBroadcastCount}` };
  };

  const firstQueue = await deduplicator.run('call:synthetic-vn-1:1', operation);
  const nextQueue = await deduplicator.run('call:synthetic-vn-2:1', operation);
  const repeatedFirstQueue = await deduplicator.run('call:synthetic-vn-1:1', operation);

  assert.equal(firstQueue.duplicate, false);
  assert.equal(nextQueue.duplicate, false);
  assert.equal(repeatedFirstQueue.duplicate, true);
  assert.equal(sseBroadcastCount, 2);
});
