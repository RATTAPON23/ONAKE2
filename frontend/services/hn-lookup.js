export function normalizeHn(value) {
  const hn = String(value ?? '')
    .trim()
    .replace(/^\*+|\*+$/g, '')
    .trim()
    .replace(/^HN\s*[:#=-]?\s*/i, '')
    .trim()
    .toUpperCase();
  return /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(hn) ? hn : '';
}

function normalizeScannedHn(value) {
  const hn = normalizeHn(value);
  if (/^\d+$/.test(hn) && !/^\d{6,10}$/.test(hn)) return '';
  return hn;
}

export function extractHnFromScan(rawText) {
  const raw = String(rawText ?? '').trim();
  if (!raw) return null;

  try {
    const data = JSON.parse(raw);
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      const hnEntry = Object.entries(data).find(([key]) => key.toLowerCase() === 'hn');
      const hn = normalizeScannedHn(hnEntry?.[1]);
      if (hn) return hn;
    }
  } catch {
    // QR payloads are often plain text rather than JSON.
  }

  try {
    const url = new URL(raw, 'https://qr.local');
    for (const [key, value] of url.searchParams) {
      if (key.toLowerCase() === 'hn') {
        const hn = normalizeScannedHn(value);
        if (hn) return hn;
      }
    }
  } catch {
    // Continue with the plain-text formats below.
  }

  const labeled = raw.match(/(?:^|[\s|;,])HN\s*[:=#-]?\s*([A-Z0-9]+(?:-[A-Z0-9]+)*)/i);
  if (labeled) return normalizeScannedHn(labeled[1]) || null;

  return normalizeScannedHn(raw) || null;
}

export const extractHnFromQr = extractHnFromScan;

function hnMatchKey(value) {
  const hn = normalizeHn(value);
  return /^\d{6,10}$/.test(hn) ? hn.replace(/^0+(?=\d)/, '') : hn;
}

export function findQueueEntriesByHn(query, opdRows = [], ipdRows = []) {
  const hn = hnMatchKey(query);
  if (!hn) return [];

  const matches = [];
  for (const row of opdRows) {
    if (hnMatchKey(row?.hn) === hn) matches.push({ ...row, serviceType: 'opd' });
  }
  for (const row of ipdRows) {
    if (hnMatchKey(row?.hn) === hn) matches.push({ ...row, serviceType: 'ipd' });
  }
  return matches;
}
