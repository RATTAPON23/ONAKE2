import assert from 'node:assert/strict';
import test from 'node:test';
import { createDashboard } from '../home/home_admin/dashboard/dashboard.js';
import { createQueueActionLock } from '../frontend/queue-action-lock.js';

function createButton() {
  let clickHandler = () => {};
  return {
    disabled: false,
    addEventListener(_type, handler) {
      clickHandler = handler;
    },
    click() {
      clickHandler({ currentTarget: this });
    },
  };
}

test('cooldown locks only queue calls while recall, next, hold, and complete remain usable', async () => {
  const ids = [
    'dashboardQueue',
    'nextCallCard',
    'statOpd',
    'statCompleted',
    'callSelectedBtn',
    'callNextBtn',
    'recallCallBtn',
    'holdQueueBtn',
    'completeQueueBtn',
  ];
  const elements = new Map(ids.map(id => [id, createButton()]));
  elements.get('dashboardQueue').querySelectorAll = () => [];
  const $ = selector => elements.get(selector.slice(1));
  const selected = {
    hn: 'synthetic-hn-1',
    vn: 'synthetic-vn-1',
    oqueue: '001',
    patientName: 'ผู้ป่วยตัวอย่าง',
    channel: '1',
    queueStatus: 'called',
  };
  const waiting = {
    hn: 'synthetic-hn-2',
    vn: 'synthetic-vn-2',
    oqueue: '002',
    patientName: 'ผู้ป่วยตัวอย่างสอง',
    channel: '1',
    queueStatus: 'waiting',
  };
  const state = { user: { channel: '1' }, opd: [], ipd: [], selectedQueue: null };
  const patches = [];
  const pendingCalls = [];
  let nextCallRequests = 0;
  let publishedAnnouncements = 0;
  const queueActionLock = createQueueActionLock({ schedule() {} });
  const dashboard = createDashboard({
    $,
    state,
    loadOpd: async () => { state.opd = [selected, waiting]; },
    loadIpd: async () => { state.ipd = []; },
    request: async (url, options = {}) => {
      if (url === '/api/calls/next' && options.method === 'POST') {
        nextCallRequests += 1;
        return {
          call: { vn: waiting.vn, queueNumber: waiting.oqueue, channel: '1' },
          announcement: { announcementId: 'synthetic-announcement-2' },
          duplicate: false,
        };
      }
      if (url === '/api/calls' && options.method === 'POST') {
        return new Promise(resolve => { pendingCalls.push(resolve); });
      }
      if (url === '/api/queue/status' && options.method === 'PATCH') {
        patches.push(JSON.parse(options.body));
        return {};
      }
      if (url === '/api/calls/next') return { vn: selected.vn };
      throw new Error(`Unexpected request: ${url}`);
    },
    escapeHtml: value => String(value),
    toast() {},
    checkHealth() {},
    queueActionLock,
    publishQueueAnnouncement() {
      publishedAnnouncements += 1;
    },
  });

  await dashboard.loadDashboard();
  elements.get('callSelectedBtn').click();
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(queueActionLock.isLocked(), true);
  assert.equal(elements.get('callSelectedBtn').disabled, true);
  assert.equal(elements.get('recallCallBtn').disabled, false);
  assert.equal(elements.get('callNextBtn').disabled, false);
  assert.equal(elements.get('holdQueueBtn').disabled, false);
  assert.equal(elements.get('completeQueueBtn').disabled, false);

  elements.get('recallCallBtn').click();
  await new Promise(resolve => setImmediate(resolve));
  elements.get('recallCallBtn').click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(pendingCalls.length, 2);
  assert.equal(elements.get('recallCallBtn').disabled, false);

  elements.get('holdQueueBtn').click();
  await new Promise(resolve => setImmediate(resolve));
  elements.get('completeQueueBtn').click();
  await new Promise(resolve => setImmediate(resolve));
  elements.get('callNextBtn').click();
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(nextCallRequests, 1);
  assert.equal(publishedAnnouncements, 1);
  assert.deepEqual(patches.map(patch => patch.status), ['hold', 'completed']);

  pendingCalls[1]({
    announcement: { announcementId: 'synthetic-recall-announcement' },
    duplicate: false,
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(publishedAnnouncements, 2);
  pendingCalls[0]({
    announcement: { announcementId: 'synthetic-announcement-1' },
    duplicate: true,
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(queueActionLock.isLocked(), true);
});
