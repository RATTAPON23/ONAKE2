import test from 'node:test';
import assert from 'node:assert/strict';
import { convertThaiKeyboardBarcode, createUsbBarcodeListener } from '../frontend/services/usb-barcode.js';

function keyEvent(key, timeStamp, target = { tagName: 'BODY' }) {
  return {
    key,
    timeStamp,
    target,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
  };
}

test('converts Kedmanee top-row keys and Thai numerals to Western digits', () => {
  assert.equal(convertThaiKeyboardBarcode('ๅ/-ภถุึคตจ'), '1234567890');
  assert.equal(convertThaiKeyboardBarcode('๑๒๓๔๕๖๗๘๙๐'), '1234567890');
});

test('accepts a fast Thai-layout USB Code 39 scan and preserves its raw value', () => {
  const scans = [];
  const listener = createUsbBarcodeListener({
    onScan: (hn, rawValue) => scans.push({ hn, rawValue }),
    isEnabled: () => true,
  });
  const rawKeys = '*ุุจจจจๅคจ*';

  Array.from(rawKeys).forEach((key, index) => listener(keyEvent(key, index * 20)));
  const enter = keyEvent('Enter', rawKeys.length * 20);
  listener(enter);

  assert.deepEqual(scans, [{ hn: '660000180', rawValue: rawKeys }]);
  assert.equal(enter.defaultPrevented, true);
});

test('does not intercept scans in text fields or while staff access is inactive', () => {
  const scans = [];
  const listener = createUsbBarcodeListener({
    onScan: hn => scans.push(hn),
    isEnabled: () => true,
  });
  const input = { tagName: 'INPUT' };
  const keys = '*660000180*';

  Array.from(keys).forEach((key, index) => listener(keyEvent(key, index * 20, input)));
  listener(keyEvent('Enter', 300, input));
  assert.deepEqual(scans, []);

  const inactiveListener = createUsbBarcodeListener({
    onScan: hn => scans.push(hn),
    isEnabled: () => false,
  });
  const firstKey = keyEvent('6', 0);
  inactiveListener(firstKey);
  assert.equal(firstKey.defaultPrevented, false);
  assert.deepEqual(scans, []);
});
