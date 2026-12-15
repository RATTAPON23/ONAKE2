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

function normalizePatientName(value) {
  const lines = String(value ?? '')
    .split(/\r\n?|\n/u)
    .map(line => line.trim())
    .filter(Boolean);
  return [...new Set(lines)].join(' ');
}

export function normalizeQueueCall(call) {
  const queueNumber = String(firstCallValue(call, ['queueNumber', 'queue_no', 'code', 'queue']))
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '');
  const channelText = String(firstCallValue(call, [
    'counterNumber', 'counter', 'channel', 'chanel', 'call_chanel', 'servicePoint', 'service_point', 'counter_no',
  ])).trim();
  const channelNumber = Number(channelText.match(/\d+/)?.[0] || 0);
  const channel = Number.isInteger(channelNumber) && channelNumber >= 1 && channelNumber <= 99
    ? String(channelNumber)
    : '';
  const rawPatientName = firstCallValue(call, ['patientName', 'patient_name', 'ptname']);
  return {
    ...call,
    queueNumber,
    channel,
    ...(rawPatientName ? { patientName: normalizePatientName(rawPatientName) } : {}),
  };
}

export function orderDisplayCalls(calls) {
  if (!Array.isArray(calls)) return [];
  return calls
    .map((call, index) => ({ call, index }))
    .sort((left, right) => {
      const leftSeq = Number(left.call?.announcementSeq);
      const rightSeq = Number(right.call?.announcementSeq);
      const sameSession = left.call?.serverSessionId
        && left.call.serverSessionId === right.call?.serverSessionId;
      if (sameSession && Number.isFinite(leftSeq) && Number.isFinite(rightSeq) && leftSeq !== rightSeq) {
        return rightSeq - leftSeq;
      }

      const leftTime = Date.parse(String(firstCallValue(left.call, ['lastCalledAt', 'calledAt', 'updatedAt'])));
      const rightTime = Date.parse(String(firstCallValue(right.call, ['lastCalledAt', 'calledAt', 'updatedAt'])));
      if (Number.isFinite(leftTime) && Number.isFinite(rightTime) && leftTime !== rightTime) {
        return rightTime - leftTime;
      }
      return left.index - right.index;
    })
    .map(item => item.call);
}

export function getBangkokDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function isCallFromBangkokDate(call, dateKey = getBangkokDateKey()) {
  const timestamp = String(firstCallValue(call, ['lastCalledAt', 'calledAt', 'calltime'])).trim();
  const localDate = timestamp.match(/^(\d{4}-\d{2}-\d{2})(?:\s|T|$)/u);
  if (!localDate) return false;
  if (!/[zZ]|[+-]\d{2}:?\d{2}$/u.test(timestamp)) return localDate[1] === dateKey;
  const parsedDate = new Date(timestamp);
  return !Number.isNaN(parsedDate.getTime()) && getBangkokDateKey(parsedDate) === dateKey;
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
