const graphemeSegmenter = new Intl.Segmenter('th', { granularity: 'grapheme' });
const NAME_PREFIX = /^(นางสาว|น\.ส\.|ด\.ช\.|ด\.ญ\.|นาย|นาง|Mrs\.?|Mr\.?|Ms\.?)/iu;
const UTF8_DECODER = new TextDecoder('utf-8', { fatal: true });
const WINDOWS874_DECODER = new TextDecoder('windows-874', { fatal: true });

function byteMapForEncoding(encoding) {
  try {
    const decoder = new TextDecoder(encoding);
    const bytesByCharacter = new Map();
    for (let byte = 0; byte <= 0xff; byte += 1) {
      const character = decoder.decode(Uint8Array.of(byte));
      if (character !== '\uFFFD' && !bytesByCharacter.has(character)) {
        bytesByCharacter.set(character, byte);
      }
    }
    return bytesByCharacter;
  } catch {
    return new Map();
  }
}

const LEGACY_BYTE_MAPS = [
  byteMapForEncoding('windows-874'),
  byteMapForEncoding('windows-1252'),
  new Map(Array.from({ length: 0x100 }, (_, byte) => [String.fromCodePoint(byte), byte])),
];
const THAI_SCRIPT = /\p{Script=Thai}/u;
const WINDOWS874_MOJIBAKE_SIGNAL = /[\u0080-\u009f]/u;

function decodeUtf8Candidate(text, bytesByCharacter, requireMojibakeSignal = false) {
  if (requireMojibakeSignal && !WINDOWS874_MOJIBAKE_SIGNAL.test(text)) return null;
  const bytes = [];
  for (const character of Array.from(text)) {
    const codePoint = character.codePointAt(0);
    const byte = codePoint <= 0x7f ? codePoint : bytesByCharacter.get(character);
    if (byte === undefined) return null;
    bytes.push(byte);
  }
  try {
    const candidate = UTF8_DECODER.decode(Uint8Array.from(bytes));
    return candidate !== text && THAI_SCRIPT.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

function repairNameEncoding(value) {
  for (const [index, bytesByCharacter] of LEGACY_BYTE_MAPS.entries()) {
    const candidate = decodeUtf8Candidate(value, bytesByCharacter, index === 0);
    if (candidate) return candidate;
  }
  const characters = Array.from(value);
  const codePoints = characters.map(character => character.codePointAt(0));
  const nonSpaceCount = characters.filter(character => !/\s/u.test(character)).length;
  const highByteCount = codePoints.filter(codePoint => codePoint >= 0xa1 && codePoint <= 0xff).length;
  if (codePoints.some(codePoint => codePoint > 0xff)
    || characters.some(character => /[A-Za-z]/u.test(character))
    || highByteCount < 2
    || highByteCount / Math.max(nonSpaceCount, 1) < 0.7) return value;
  try {
    const candidate = WINDOWS874_DECODER.decode(Uint8Array.from(codePoints));
    return !candidate.includes('\uFFFD') && !/[\u0000-\u001f\u007f-\u009f]/u.test(candidate)
      && THAI_SCRIPT.test(candidate)
      ? candidate
      : value;
  } catch {
    return value;
  }
}

function displayText(value, maxLength) {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  return String(value).trim().slice(0, maxLength);
}

function nameText(value, maxLength) {
  if (typeof value !== 'string') return '';
  const normalized = normalizePatientName(value);
  return Array.from(graphemeSegmenter.segment(normalized))
    .slice(0, maxLength)
    .map(item => item.segment)
    .join('');
}

export function normalizePatientName(value) {
  if (typeof value !== 'string') return '';
  return repairNameEncoding(value)
    .replace(/[\t\r\n]+/gu, ' ')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\ufffd]/giu, '')
    .replace(/\s+/gu, ' ')
    .trim();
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

  return `${graphemes.slice(0, visibleCount).join('')}${'*'.repeat(Math.min(6, length - visibleCount))}`;
}

function maskThaiNamePart(part) {
  const graphemes = Array.from(graphemeSegmenter.segment(part), item => item.segment);
  return `${graphemes.slice(0, 2).join('')}****`;
}

function maskName(name) {
  const normalizedName = normalizePatientName(name).replace(/\s+/gu, ' ');
  const prefixMatch = normalizedName.match(NAME_PREFIX);
  const prefix = prefixMatch?.[1] || '';
  const nameGraphemes = Array.from(graphemeSegmenter.segment(normalizedName), item => item.segment);
  const prefixGraphemeCount = prefixMatch
    ? Array.from(graphemeSegmenter.segment(prefixMatch[0])).length
    : 0;
  const remainder = nameGraphemes.slice(prefixGraphemeCount).join('').trim();
  if (THAI_SCRIPT.test(remainder)) {
    const parts = remainder.split(/\s+/u).filter(Boolean);
    if (!parts.length) return prefix;
    const givenName = maskThaiNamePart(parts[0]);
    const familyName = parts.length > 1 ? ` ${maskThaiNamePart(parts[parts.length - 1])}` : '';
    return `${prefix}${givenName}${familyName}`;
  }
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
