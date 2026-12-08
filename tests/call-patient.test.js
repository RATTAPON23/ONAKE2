import assert from 'node:assert/strict';
import test from 'node:test';
import { createCallPatientAction } from '../frontend/call-patient.js';

test('duplicate modal calls while the API is pending issue one POST and keep the button disabled', async () => {
  let resolveRequest;
  let requestCount = 0;
  let now = 1000;
  const scheduled = [];
  const button = { disabled: false, isConnected: true };
  const announcements = [];
  const action = createCallPatientAction({
    request: async () => {
      requestCount += 1;
      return new Promise(resolve => { resolveRequest = resolve; });
    },
    publishQueueAnnouncement: announcement => announcements.push(announcement),
    toast() {},
    onSuccess() {},
    now: () => now,
    schedule: (callback, delay) => scheduled.push({ callback, delay }),
  });
  const person = { hn: 'synthetic-1', patientName: 'Test' };

  const firstCall = action(person, button);
  assert.equal(button.disabled, true);
  assert.equal(await action(person, button), false);
  assert.equal(requestCount, 1);

  resolveRequest({ announcement: { announcementId: 'call-1' } });
  assert.equal(await firstCall, true);
  assert.equal(requestCount, 1);
  assert.equal(announcements.length, 1);
  assert.equal(button.disabled, true);
  assert.equal(scheduled[0].delay, 500);

  now += 500;
  scheduled[0].callback();
  assert.equal(button.disabled, false);
});

test('modal call cooldown also blocks a new request for 500ms after completion', async () => {
  let now = 0;
  let requestCount = 0;
  const scheduled = [];
  const action = createCallPatientAction({
    request: async () => {
      requestCount += 1;
      return { announcement: { announcementId: `call-${requestCount}` } };
    },
    publishQueueAnnouncement() {},
    toast() {},
    now: () => now,
    schedule: (callback, delay) => scheduled.push({ callback, delay }),
  });

  assert.equal(await action({ hn: 'synthetic-2' }), true);
  assert.equal(await action({ hn: 'synthetic-2' }), false);
  assert.equal(requestCount, 1);
  now = 500;
  scheduled[0].callback();
  assert.equal(await action({ hn: 'synthetic-2' }), true);
  assert.equal(requestCount, 2);
});
