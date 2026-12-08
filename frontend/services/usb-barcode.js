import { extractHnFromScan } from './hn-lookup.js';

const THAI_KEYBOARD_MAP = new Map([
  ['ๅ', '1'], ['/', '2'], ['-', '3'], ['ภ', '4'], ['ถ', '5'],
  ['ุ', '6'], ['ึ', '7'], ['ค', '8'], ['ต', '9'], ['จ', '0'],
  ['๑', '1'], ['๒', '2'], ['๓', '3'], ['๔', '4'], ['๕', '5'],
  ['๖', '6'], ['๗', '7'], ['๘', '8'], ['๙', '9'], ['๐', '0'],
]);

export function convertThaiKeyboardBarcode(value) {
  return Array.from(String(value ?? ''), character => THAI_KEYBOARD_MAP.get(character) || character).join('');
}

function isTextEntryTarget(element) {
  const tagName = element?.tagName?.toLowerCase();
  return tagName === 'input' || tagName === 'textarea' || tagName === 'select' || element?.isContentEditable;
}

export function createUsbBarcodeListener({
  onScan,
  isEnabled = () => true,
  maxInterKeyDelay = 120,
  maxScanDuration = 1800,
}) {
  let buffer = '';
  let startedAt = 0;
  let lastKeyAt = 0;

  function reset() {
    buffer = '';
    startedAt = 0;
    lastKeyAt = 0;
  }

  return event => {
    if (!isEnabled() || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey
      || isTextEntryTarget(event.target)
      || isTextEntryTarget(event.target?.ownerDocument?.activeElement)) {
      reset();
      return;
    }

    const now = Number.isFinite(event.timeStamp) ? event.timeStamp : Date.now();
    if (event.key === 'Enter') {
      if (buffer && now - lastKeyAt <= maxInterKeyDelay && now - startedAt <= maxScanDuration) {
        const hn = extractHnFromScan(convertThaiKeyboardBarcode(buffer));
        if (hn && /^\d{6,10}$/.test(hn)) {
          event.preventDefault();
          onScan(hn, buffer);
        }
      }
      reset();
      return;
    }

    if (event.key === 'Shift' || event.key === 'Control' || event.key === 'Alt' || event.key === 'Meta') return;
    if (typeof event.key !== 'string' || event.key.length !== 1) {
      reset();
      return;
    }

    const character = convertThaiKeyboardBarcode(event.key);
    if (!/^[A-Za-z0-9*]$/.test(character)) {
      reset();
      return;
    }
    if (buffer && now - lastKeyAt > maxInterKeyDelay) reset();
    if (!buffer) startedAt = now;
    buffer += event.key;
    lastKeyAt = now;
    if (buffer.length > 12) {
      reset();
      return;
    }
    event.preventDefault();
  };
}
