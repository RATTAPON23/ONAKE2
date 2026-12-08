import test from 'node:test';
import assert from 'node:assert/strict';
import { extractHnFromQr, extractHnFromScan, findQueueEntriesByHn, normalizeHn } from '../frontend/services/hn-lookup.js';

test('normalizes HN input with whitespace, case, and optional HN prefix', () => {
  assert.equal(normalizeHn('  hn: 6701234  '), '6701234');
  assert.equal(normalizeHn('HN6701234'), '6701234');
  assert.equal(normalizeHn('abc-123'), 'ABC-123');
  assert.equal(normalizeHn('HN'), '');
  assert.equal(normalizeHn('670 1234'), '');
});

test('extracts HN from plain text, prefixed text, JSON, delimited text, and URL QR payloads', () => {
  assert.equal(extractHnFromQr('6701234'), '6701234');
  assert.equal(extractHnFromQr('HN6701234'), '6701234');
  assert.equal(extractHnFromQr('{"hn":"6701234","name":"Synthetic"}'), '6701234');
  assert.equal(extractHnFromQr('HN:6701234|queue=Q1'), '6701234');
  assert.equal(extractHnFromQr('https://hospital.example/lookup?hn=6701234'), '6701234');
  assert.equal(extractHnFromQr('not an HN'), null);
});

test('extracts 6-to-10 digit HN values and removes Code 39 start and stop markers', () => {
  assert.equal(extractHnFromScan('*660000180*'), '660000180');
  assert.equal(extractHnFromScan('  *0660000180*  '), '0660000180');
  assert.equal(extractHnFromScan('12345'), null);
  assert.equal(extractHnFromScan('12345678901'), null);
});

test('matches HN exactly across OPD and IPD queue rows without case sensitivity', () => {
  const opdRows = [
    { hn: '6701234', oqueue: 'D001', patientName: 'ผู้ป่วยตัวอย่าง', queueStatus: 'waiting' },
    { hn: '16701234', oqueue: 'D002', patientName: 'ผู้ป่วยอีกคน', queueStatus: 'called' },
  ];
  const ipdRows = [{ hn: 'ABC-123', an: 'A001', patientName: 'ผู้ป่วยในตัวอย่าง' }];

  assert.deepEqual(findQueueEntriesByHn('hn6701234', opdRows, ipdRows), [
    { ...opdRows[0], serviceType: 'opd' },
  ]);
  assert.deepEqual(findQueueEntriesByHn('abc-123', opdRows, ipdRows), [
    { ...ipdRows[0], serviceType: 'ipd' },
  ]);
  assert.deepEqual(findQueueEntriesByHn('67012', opdRows, ipdRows), []);
});

test('matches numeric HN values that differ only by leading zeroes', () => {
  const rows = [
    { hn: '0660000180', oqueue: 'D001' },
    { hn: '660000180', oqueue: 'D002' },
  ];

  assert.deepEqual(findQueueEntriesByHn('660000180', rows), [
    { ...rows[0], serviceType: 'opd' },
    { ...rows[1], serviceType: 'opd' },
  ]);
});
