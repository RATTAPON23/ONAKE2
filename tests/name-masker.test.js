import assert from 'node:assert/strict';
import test from 'node:test';
import { maskPatientData } from '../services/nameMasker.js';

test('masks short and medium Thai names by grapheme length', () => {
  assert.equal(maskPatientData({ patientName: 'ดี' }).patientName, 'ดี');
  assert.equal(maskPatientData({ patientName: 'Al' }).patientName, 'A*');
  assert.equal(maskPatientData({ patientName: 'หนึ่ง' }).patientName, 'หนึ่*');
  assert.equal(maskPatientData({ patientName: 'ใจดี' }).patientName, 'ใจ*');
  assert.equal(maskPatientData({ patientName: 'สมชาย' }).patientName, 'สม***');
  assert.equal(maskPatientData({ patientName: 'Oliver' }).patientName, 'Ol****');
  assert.equal(maskPatientData({ patientName: 'กนกวรรณ' }).patientName, 'กนก****');
});

test('keeps Thai combining marks together when masking long names', () => {
  assert.equal(maskPatientData({ patientName: 'รัตนไพบูลย์' }).patientName, 'รัตน*****');
});

test('preserves supported prefixes and masks every name component independently', () => {
  assert.equal(
    maskPatientData({ patientName: 'นางสาว ใจดี รัตนไพบูลย์' }).patientName,
    'นางสาว ใจ* รัตน*****',
  );
  assert.equal(
    maskPatientData({ patientName: 'Mr. Alexandra Mary Robertson' }).patientName,
    'Mr. Ale****** Ma** Rob******',
  );
  assert.equal(
    maskPatientData({ pname: 'น.ส.', fname: 'สมชาย', lname: 'กนกวรรณ' }).patientName,
    'น.ส. สม*** กนก****',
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
