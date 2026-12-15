import assert from 'node:assert/strict';
import test from 'node:test';
import { createDisplayQueueRouter, loadDisplayQueue } from '../services/displayQueue.js';

async function requestClear(options, authorized = true) {
  const router = createDisplayQueueRouter({
    ...options,
    asyncRoute: handler => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next),
  });
  const route = router.stack.find(layer => layer.route?.path === '/clear')?.route;
  assert.equal(route?.methods.post, true);
  const [authenticate, clear] = route.stack.map(layer => layer.handle);
  const result = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  const request = {
    session: authorized ? { user: { loginname: 'synthetic-staff' } } : undefined,
  };
  authenticate(request, result, () => {});
  if (result.body) return result;

  let nextError;
  await clear(request, result, error => { nextError = error; });
  if (nextError) throw nextError;
  return result;
}

test('requires authentication before clearing the TV display table', async () => {
  const queries = [];
  const response = await requestClear({
    appQuery: async sql => { queries.push(sql); },
  }, false);

  assert.equal(response.statusCode, 401);
  assert.deepEqual(response.body, { error: 'กรุณาเข้าสู่ระบบก่อน' });
  assert.deepEqual(queries, []);
});

test('clears only the application TV display table and publishes a clear notification', async () => {
  const queries = [];
  let published = false;
  const response = await requestClear({
    appQuery: async sql => { queries.push(sql); },
    onCleared: () => { published = true; },
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, { ok: true });
  assert.deepEqual(queries, ['DELETE FROM rx_tv_display']);
  assert.equal(published, true);
});

test('clears demo display state without accessing either database', async () => {
  let demoCleared = false;
  let published = false;
  const response = await requestClear({
    demoMode: true,
    appQuery: async () => { throw new Error('demo clear must not query a database'); },
    onDemoClear: () => { demoCleared = true; },
    onCleared: () => { published = true; },
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, { ok: true, demo: true });
  assert.equal(demoCleared, true);
  assert.equal(published, true);
});

test("recovers damaged names from HOSxP and returns only today's latest call plus four recent calls", async () => {
  const rows = [
    { hn: 'SYNTH-H1', vn: 'SYNTH-V1', patientName: '\uFFFDbroken', lastCalledAt: '2026-12-14 08:00:00', channel: '1' },
    { hn: 'SYNTH-H2', vn: 'SYNTH-V2', patientName: 'เน******', lastCalledAt: '2026-12-14 09:00:00', channel: '2' },
    { hn: 'SYNTH-H3', vn: 'SYNTH-V3', patientName: 'ผู้ป่วยทดสอบสาม', lastCalledAt: '2026-12-14 07:00:00' },
    { hn: 'SYNTH-H4', vn: 'SYNTH-V4', patientName: 'ผู้ป่วยทดสอบสี่', lastCalledAt: '2026-12-14 06:00:00' },
    { hn: 'SYNTH-H5', vn: 'SYNTH-V5', patientName: 'ผู้ป่วยทดสอบห้า', lastCalledAt: '2026-12-14 05:00:00' },
    { hn: 'SYNTH-H6', vn: 'SYNTH-V6', patientName: 'ผู้ป่วยทดสอบหก', lastCalledAt: '2026-12-14 04:00:00' },
    { hn: 'SYNTH-OLD', vn: 'SYNTH-OLD-V', patientName: 'คิวจากวันก่อน', lastCalledAt: '2026-12-13 23:59:00' },
    { hn: 'SYNTH-NODATE', vn: 'SYNTH-NODATE-V', patientName: 'คิวไม่มีวันที่', lastCalledAt: null },
  ];
  const applicationUpdates = [];
  let appSelect;
  const result = await loadDisplayQueue({
    today: '2026-12-14',
    appQuery: async (sql, params) => {
      if (sql.startsWith('SELECT')) {
        appSelect = { sql, params };
        return rows;
      }
      applicationUpdates.push({ sql, params });
      return [];
    },
    hosQuery: async (sql, params) => {
      assert.match(sql, /FROM patient WHERE hn IN/);
      assert.deepEqual(params, ['SYNTH-H1', 'SYNTH-H2']);
      return [
        { hn: 'SYNTH-H1', pname: 'นาย', fname: 'สมชาย', lname: 'ใจดี' },
        { hn: 'SYNTH-H2', pname: 'นางสาว', fname: 'สมชาย', lname: 'ใจดี' },
      ];
    },
    addQueueNumbers: async calls => calls.map(call => ({
      ...call,
      queueNumber: `D${call.vn.slice(-1)}`,
    })),
    logger: { warn() {} },
  });

  assert.deepEqual(appSelect.params, ['2026-12-14', '2026-12-14']);
  assert.match(appSelect.sql, /ORDER BY c\.calltime DESC, q\.updated_at DESC, c\.hn DESC/);
  assert.match(appSelect.sql, /LIMIT 5/);
  assert.equal(result.current.queueNumber, 'D2');
  assert.equal(result.current.patientName, 'นางสาวสม**** ใจ****');
  assert.equal(result.recent.length, 4);
  assert.deepEqual(result.recent.map(call => call.queueNumber), ['D1', 'D3', 'D4', 'D5']);
  assert.equal(result.recent[0].patientName, 'นายสม**** ใจ****');
  assert.equal(Object.hasOwn(result.current, 'hn'), false);
  assert.equal(applicationUpdates.length, 4);
  assert.deepEqual(applicationUpdates[0].params, [
    'นาย สมชาย ใจดี',
    'นายสม**** ใจ****',
    'SYNTH-H1',
  ]);
});

test('returns an empty current and recent queue after clear or when there are no calls today', async () => {
  const empty = await loadDisplayQueue({
    today: '2026-12-14',
    appQuery: async () => [],
  });
  const clearedDemo = await loadDisplayQueue({
    today: '2026-12-14',
    demoMode: true,
    demoClearThroughSeq: 8,
    demoCalls: [{
      hn: 'SYNTH-H1',
      patientName: 'ผู้ป่วยทดสอบ',
      lastCalledAt: '2026-12-14T01:00:00.000Z',
      announcementSeq: 8,
    }],
  });

  assert.deepEqual(empty, { current: null, recent: [], calls: [] });
  assert.deepEqual(clearedDemo, { current: null, recent: [], calls: [] });
});
