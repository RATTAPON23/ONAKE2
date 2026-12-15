import assert from 'node:assert/strict';
import test from 'node:test';
import { loadOpdQueue } from '../services/opdQueue.js';

test('loads HOSxP visits, merges app workflow and active-call status, and returns display rows', async () => {
  const appQueries = [];
  const rows = await loadOpdQueue({
    demoMode: false,
    hosQuery: async sql => {
      assert.match(sql, /FROM ovst o JOIN patient p/);
      return [
        { vn: 'V1', hn: 'H1', oqueue: '001', patientName: 'ผู้ป่วยทดสอบ 1' },
        { vn: 'V2', hn: 'H2', oqueue: '002', patientName: 'ผู้ป่วยทดสอบ 2' },
      ];
    },
    appQuery: async (sql, params) => {
      appQueries.push({ sql, params });
      if (sql.includes('FROM rx_queue_workflow')) return [{ vn: 'V1', status: 'hold' }];
      return [{ vn: 'V2' }];
    }
  });

  assert.deepEqual(rows.map(row => row.queueStatus), ['hold', 'called']);
  assert.deepEqual(rows.map(row => row.patientName), ['ผู้ป่วยทดสอบ 1', 'ผู้ป่วยทดสอบ 2']);
  assert.equal(appQueries.length, 2);
  assert.deepEqual(appQueries[0].params, ['V1', 'V2']);
});

test('propagates app database failures instead of returning a success-shaped empty queue', async () => {
  const missingTableError = Object.assign(new Error('missing queue workflow'), { code: 'ER_NO_SUCH_TABLE' });
  await assert.rejects(loadOpdQueue({
    demoMode: false,
    hosQuery: async () => [{ vn: 'V1', hn: 'H1', oqueue: '001' }],
    appQuery: async () => { throw missingTableError; }
  }), error => error === missingTableError);
});

test('repairs mojibake in HOSxP patient names before returning queue rows', async () => {
  const originalName = 'นางสาวสมใจ ใจดี';
  const mojibakeName = Buffer.from(originalName, 'utf8').toString('latin1');
  const rows = await loadOpdQueue({
    demoMode: false,
    hosQuery: async () => [{ vn: 'SYNTHETIC-VN', patientName: mojibakeName }],
    appQuery: async sql => (sql.includes('FROM rx_queue_workflow') ? [] : []),
  });

  assert.equal(rows[0].patientName, originalName);
});

test('decodes HOSxP Thai names returned as Latin-1 TIS-620 bytes', async () => {
  const tis620Bytes = Uint8Array.from([0xb9, 0xd2, 0xc2, 0xca, 0xc1, 0xaa, 0xd2, 0xc2]);
  const tis620Value = String.fromCharCode(...tis620Bytes);
  const rows = await loadOpdQueue({
    demoMode: false,
    hosQuery: async () => [{ vn: 'SYNTH-VN', patientName: tis620Value }],
    appQuery: async () => [],
  });

  assert.equal(rows[0].patientName, 'นายสมชาย');
});

test('does not access either database in demo mode', async () => {
  const rows = await loadOpdQueue({
    demoMode: true,
    demoPeople: [{ vn: 'DEMO-V1', hn: 'DEMO-H1' }],
    demoQueueStatuses: new Map([['DEMO-V1', 'hold']]),
    hosQuery: async () => { throw new Error('must not query HOSxP'); },
    appQuery: async () => { throw new Error('must not query app database'); }
  });

  assert.equal(rows[0].queueStatus, 'hold');
});
