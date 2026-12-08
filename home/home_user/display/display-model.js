const MISSED_STATES = new Set([
  'missed',
  'not_found',
  'notfound',
  'no_show',
  'skipped',
  'called_no_answer',
  'ไม่พบตัว',
  'ข้าม',
]);

function queueIdentity(call) {
  const queueNumber = String(call?.queueNumber ?? '').trim();
  return queueNumber;
}

function firstCallValue(call, fields) {
  for (const field of fields) {
    const value = call?.[field];
    if (value !== undefined && value !== null && String(value).trim() !== '') return value;
  }
  return '';
}

export function normalizeQueueCall(call) {
  const queueNumber = String(firstCallValue(call, ['queueNumber', 'queue_no', 'code', 'queue']))
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '');
  const channelText = String(firstCallValue(call, [
    'counterNumber', 'counter', 'channel', 'servicePoint', 'service_point', 'counter_no',
  ])).trim();
  const channelNumber = Number(channelText.match(/\d+/)?.[0] || 0);
  const channel = Number.isInteger(channelNumber) && channelNumber >= 1 && channelNumber <= 99
    ? String(channelNumber)
    : '';
  return { ...call, queueNumber, channel };
}

export function queueSignature(call) {
  const normalized = normalizeQueueCall(call);
  return [
    normalized.queueNumber,
    normalized.channel,
    firstCallValue(normalized, [
      'announcementId', 'announcement_id', 'updatedAt', 'lastCalledAt', 'callRevision', 'recallCount', 'calltime',
    ]),
  ].map(value => String(value ?? '')).join('|');
}

export function selectRecentCalls(calls, limit = 4) {
  if (!Array.isArray(calls) || calls.length < 2 || limit <= 0) return [];
  const seen = new Set();
  const currentIdentity = queueIdentity(calls[0]);
  if (currentIdentity) seen.add(currentIdentity);
  const recent = [];
  for (const call of calls.slice(1)) {
    const identity = queueIdentity(call);
    if (!identity || seen.has(identity)) continue;
    seen.add(identity);
    recent.push(call);
    if (recent.length === Math.min(limit, 4)) break;
  }
  return recent;
}

export function getMissedCalls(calls) {
  if (!Array.isArray(calls)) return [];
  return calls.filter(call => {
    if (call?.missed === true || call?.skipped === true || call?.notFound === true || call?.not_found === true) return true;
    const status = String(call?.status ?? call?.callStatus ?? call?.call_status ?? '')
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, '_');
    return MISSED_STATES.has(status);
  });
}
