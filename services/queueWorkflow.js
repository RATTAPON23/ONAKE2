export const QUEUE_STATUSES = Object.freeze({
  WAITING: 'waiting',
  CALLED: 'called',
  HOLD: 'hold',
  COMPLETED: 'completed',
});

export function isQueueStatus(value) {
  return Object.values(QUEUE_STATUSES).includes(value);
}

export function addQueueStatuses(rows, workflowRows, activeCallRows) {
  const savedStatuses = new Map(workflowRows.map(row => [String(row.vn), row.status]));
  const activeVisits = new Set(activeCallRows.map(row => String(row.vn)));
  return rows.map(row => {
    const visit = String(row.vn ?? '');
    const queueStatus = savedStatuses.get(visit)
      || (activeVisits.has(visit) ? QUEUE_STATUSES.CALLED : QUEUE_STATUSES.WAITING);
    return { ...row, queueStatus };
  });
}

export function findNextWaitingQueue(rows) {
  return rows.find(row => row.queueStatus === QUEUE_STATUSES.WAITING) || null;
}
