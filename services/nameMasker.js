const graphemeSegmenter = new Intl.Segmenter('th', { granularity: 'grapheme' });
const NAME_PREFIX = /^(นางสาว|น\.ส\.|ด\.ช\.|ด\.ญ\.|นาย|นาง|Mrs\.?|Mr\.?|Ms\.?)/iu;

function displayText(value, maxLength) {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  return String(value).trim().slice(0, maxLength);
}

function nameText(value, maxLength) {
  if (typeof value !== 'string') return '';
  return Array.from(graphemeSegmenter.segment(value.trim()))
    .slice(0, maxLength)
    .map(item => item.segment)
    .join('');
}

function nameFromPatient(patient) {
  const patientName = nameText(patient.patientName, 255);
  const prefix = nameText(patient.pname, 32);
  if (patientName) {
    return prefix && !NAME_PREFIX.test(patientName) ? `${prefix} ${patientName}` : patientName;
  }
  return [prefix, nameText(patient.fname, 100), nameText(patient.lname, 100)]
    .filter(Boolean)
    .join(' ');
}

function maskNamePart(part) {
  const graphemes = Array.from(graphemeSegmenter.segment(part), item => item.segment);
  const length = graphemes.length;
  if (length <= 1) return part;

  let visibleCount;
  if (length <= 2) visibleCount = 1;
  else if (length <= 4) visibleCount = 2;
  else if (length <= 7) visibleCount = Math.min(3, Math.max(2, Math.round(length * 0.4)));
  else visibleCount = 3;

  return `${graphemes.slice(0, visibleCount).join('')}${'*'.repeat(length - visibleCount)}`;
}

function maskName(name) {
  const normalizedName = name.trim().replace(/\s+/gu, ' ');
  const prefixMatch = normalizedName.match(NAME_PREFIX);
  const prefix = prefixMatch?.[1] || '';
  const remainder = prefix ? normalizedName.slice(prefixMatch[0].length).trim() : normalizedName;
  const maskedParts = remainder.split(/\s+/u).filter(Boolean).map(maskNamePart);
  return [prefix, ...maskedParts].filter(Boolean).join(' ');
}

export function maskPatientData(patient) {
  if (!patient || typeof patient !== 'object' || Array.isArray(patient)) {
    return { patientName: '' };
  }

  const safePayload = { patientName: maskName(nameFromPatient(patient)) };
  for (const field of ['queueNumber', 'channel', 'calltime']) {
    const value = displayText(patient[field], 100);
    if (value !== undefined) safePayload[field] = value;
  }

  for (const field of ['lastCalledAt', 'calledAt', 'announcementId']) {
    const value = displayText(patient[field], 255);
    if (value !== undefined) safePayload[field] = value;
  }

  if (typeof patient.announcementIdIsServerIssued === 'boolean') {
    safePayload.announcementIdIsServerIssued = patient.announcementIdIsServerIssued;
  }

  const callRevision = Number(patient.callRevision);
  if (Number.isSafeInteger(callRevision) && callRevision >= 0) {
    safePayload.callRevision = callRevision;
  }
  return safePayload;
}
