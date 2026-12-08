import assert from 'node:assert/strict';
import test from 'node:test';
import { addQueueStatuses, findNextWaitingQueue, isQueueStatus, QUEUE_STATUSES } from '../services/queueWorkflow.js';

test('marks saved and legacy active calls while defaulting other visits to waiting', () => {
  const rows = [{ vn: 'V1' }, { vn: 'V2' }, { vn: 'V3' }];
  const result = addQueueStatuses(rows, [{ vn: 'V1', status: 'hold' }], [{ vn: 'V2' }]);

  assert.deepEqual(result.map(row => row.queueStatus), ['hold', 'called', 'waiting']);
});

test('selects only the first waiting queue in the existing queue order', () => {
  const rows = [
    { vn: 'V1', queueStatus: 'called' },
    { vn: 'V2', queueStatus: 'hold' },
    { vn: 'V3', queueStatus: 'waiting' },
    { vn: 'V4', queueStatus: 'waiting' },
  ];

  assert.equal(findNextWaitingQueue(rows).vn, 'V3');
  assert.equal(findNextWaitingQueue(rows.slice(0, 2)), null);
});

test('recognizes only declared workflow states', () => {
  assert.equal(isQueueStatus(QUEUE_STATUSES.COMPLETED), true);
  assert.equal(isQueueStatus('unknown'), false);
});

