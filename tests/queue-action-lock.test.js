import assert from 'node:assert/strict';
import test from 'node:test';
import { createQueueActionLock } from '../frontend/queue-action-lock.js';

test('กันคำขอและประกาศซ้ำระหว่างส่งคำขอและช่วงพัก แล้วอนุญาตอีกครั้งหลังครบเวลา', async () => {
  const scheduled = [];
  const changes = [];
  const lock = createQueueActionLock({
    schedule: (callback, delay) => scheduled.push({ callback, delay }),
    onChange: (locked, button) => changes.push({ locked, button }),
  });
  let resolveFirst;
  let requestCount = 0;
  let announcementCount = 0;
  const firstButton = { id: 'call-selected' };
  const secondButton = { id: 'call-next' };
  const firstRequest = lock.run(() => {
    requestCount += 1;
    return new Promise(resolve => {
      resolveFirst = () => {
        announcementCount += 1;
        resolve(true);
      };
    });
  }, firstButton);

  assert.equal(lock.isLocked(), true);
  assert.deepEqual(await lock.run(() => {
    requestCount += 1;
    announcementCount += 1;
    return true;
  }, secondButton), { accepted: false });
  assert.equal(requestCount, 1);
  resolveFirst();
  assert.deepEqual(await firstRequest, { accepted: true, value: true });
  assert.equal(announcementCount, 1);
  assert.equal(lock.isLocked(), true);
  assert.equal(scheduled[0].delay, 5000);

  scheduled[0].callback();
  assert.equal(lock.isLocked(), false);
  assert.deepEqual(await lock.run(() => {
    requestCount += 1;
    announcementCount += 1;
    return true;
  }, secondButton), { accepted: true, value: true });
  assert.equal(requestCount, 2);
  assert.equal(announcementCount, 2);
  assert.deepEqual(changes.map(change => change.locked), [true, false, true]);
});

test('ปลดล็อกทันทีเมื่อการทำงานล้มเหลวหรือส่งผลล้มเหลวกลับมา', async () => {
  let scheduleCount = 0;
  const lock = createQueueActionLock({
    schedule: () => { scheduleCount += 1; },
  });

  assert.deepEqual(await lock.run(async () => false), { accepted: true, value: false });
  assert.equal(lock.isLocked(), false);
  await assert.rejects(lock.run(async () => { throw new Error('request failed'); }), /request failed/);
  assert.equal(lock.isLocked(), false);
  assert.equal(scheduleCount, 0);
});
