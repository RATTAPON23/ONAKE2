import assert from 'node:assert/strict';
import test from 'node:test';
import { maskPatientData, normalizePatientName } from '../services/nameMasker.js';

test('masks short and medium Thai names by grapheme length', () => {
  assert.equal(maskPatientData({ patientName: 'ดี' }).patientName, 'ดี****');
  assert.equal(maskPatientData({ patientName: 'Al' }).patientName, 'A*');
  assert.equal(maskPatientData({ patientName: 'หนึ่ง' }).patientName, 'หนึ่****');
  assert.equal(maskPatientData({ patientName: 'ใจดี' }).patientName, 'ใจ****');
  assert.equal(maskPatientData({ patientName: 'สมชาย' }).patientName, 'สม****');
  assert.equal(maskPatientData({ patientName: 'Oliver' }).patientName, 'Ol****');
  assert.equal(maskPatientData({ patientName: 'กนกวรรณ' }).patientName, 'กน****');
});

test('keeps Thai combining marks together when masking long names', () => {
  const maskedName = maskPatientData({ patientName: 'รัตนไพบูลย์' }).patientName;
  assert.equal((maskedName.match(/\*/gu) || []).length, 4);
  assert.doesNotMatch(maskedName, /\uFFFD/u);
});

test('repairs UTF-8 Thai names misread as Latin-1 or Windows-874 before masking', () => {
  const original = 'นายสมชาย ใจดี';
  const latin1Mojibake = Buffer.from(original, 'utf8').toString('latin1');
  const windows874Mojibake = new TextDecoder('windows-874').decode(Buffer.from(original, 'utf8'));
  const tis620Bytes = Uint8Array.from([0xb9, 0xd2, 0xc2, 0xca, 0xc1, 0xaa, 0xd2, 0xc2]);
  const tis620Mojibake = String.fromCharCode(...tis620Bytes);

  assert.equal(normalizePatientName(latin1Mojibake), original);
  assert.equal(normalizePatientName(windows874Mojibake), original);
  assert.equal(normalizePatientName(tis620Mojibake), 'นายสมชาย');
  assert.equal(
    maskPatientData({ patientName: latin1Mojibake }).patientName,
    maskPatientData({ patientName: original }).patientName,
  );
  assert.doesNotMatch(maskPatientData({ patientName: windows874Mojibake }).patientName, /\uFFFD/u);
  assert.equal(normalizePatientName('เธอ'), 'เธอ');
  assert.equal(
    maskPatientData({ patientName: 'นาย\uFFFD\u0001สมชาย\uFFFD \u0099ใจดี' }).patientName,
    'นายสม**** ใจ****',
  );
});

test('masks long Thai name parts with four asterisks', () => {
  const maskedName = maskPatientData({ patientName: 'ก'.repeat(30) }).patientName;
  assert.equal((maskedName.match(/\*/gu) || []).length, 4);
});

test('preserves supported prefixes and masks every name component independently', () => {
  assert.equal(
    maskPatientData({ patientName: 'นางสาว ใจดี รัตนไพบูลย์' }).patientName,
    'นางสาวใจ**** รัต****',
  );
  assert.equal(
    maskPatientData({ patientName: 'Mr. Alexandra Mary Robertson' }).patientName,
    'Mr. Ale****** Ma** Rob******',
  );
  assert.equal(
    maskPatientData({ pname: 'น.ส.', fname: 'สมชาย', lname: 'กนกวรรณ' }).patientName,
    'น.ส.สม**** กน****',
  );
});

test('recognizes all configured Thai and English prefixes', () => {
  for (const prefix of ['นาย', 'นาง', 'นางสาว', 'น.ส.', 'ด.ช.', 'ด.ญ.', 'Mr.', 'Mrs.', 'Ms.']) {
    assert.ok(maskPatientData({ patientName: `${prefix}Alexandra Robertson` }).patientName.startsWith(`${prefix} `));
  }
});

test('returns only allowlisted display fields and omits patient identifiers and clinical data', () => {
  const result = maskPatientData({
    patientName: 'Ms. Alexandra Robertson',
    hn: 'SYNTHETIC-HN',
    vn: 'SYNTHETIC-VN',
    citizenId: 'SYNTHETIC-ID',
    phone: 'SYNTHETIC-PHONE',
    drugallergy: 'SYNTHETIC-ALLERGY',
    diagnosis: 'SYNTHETIC-DIAGNOSIS',
    queueNumber: 'D001',
    channel: 2,
    calltime: '09:00:00',
    callRevision: '3',
  });

  assert.deepEqual(result, {
    patientName: 'Ms. Ale****** Rob******',
    queueNumber: 'D001',
    channel: '2',
    calltime: '09:00:00',
    callRevision: 3,
  });
  for (const field of ['hn', 'vn', 'citizenId', 'phone', 'drugallergy', 'diagnosis']) {
    assert.equal(Object.hasOwn(result, field), false);
  }
});

test('handles missing or invalid patient input without exposing extra fields', () => {
  assert.deepEqual(maskPatientData(null), { patientName: '' });
  assert.deepEqual(maskPatientData({ patientName: 123, hn: 'SYNTHETIC-HN' }), { patientName: '' });
});
