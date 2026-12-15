import express from 'express';
import { requireAuth } from '../lib/auth.js';
import { createDisplayAnnouncement } from './displayAnnouncements.js';
import { maskPatientData, normalizePatientName } from './nameMasker.js';

const DISPLAY_QUEUE_LIMIT = 5;
const DAMAGED_NAME = /[\u0000-\u001f\u007f-\u009f\ufffd]|^(?:เธ|เน)/iu;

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

function callDateKey(value) {
  const timestamp = String(value ?? '').trim();
  const datePart = timestamp.match(/^(\d{4}-\d{2}-\d{2})(?:\s|T|$)/u);
  if (!datePart) return '';
  if (!/[zZ]|[+-]\d{2}:?\d{2}$/u.test(timestamp)) return datePart[1];
  const parsed = new Date(timestamp);
  return Number.isNaN(parsed.getTime()) ? '' : getBangkokDateKey(parsed);
}

function calledOnDate(call, dateKey) {
  return callDateKey(call.lastCalledAt || call.calledAt || call.calltime) === dateKey;
}

function sortNewestFirst(calls) {
  return calls.sort((left, right) => (
    String(right.lastCalledAt || right.calledAt || '').localeCompare(String(left.lastCalledAt || left.calledAt || ''))
    || String(right.updatedAt || '').localeCompare(String(left.updatedAt || ''))
    || String(right.hn || '').localeCompare(String(left.hn || ''))
  ));
}

function correctedPatientName(patient) {
  return [patient.pname, patient.fname, patient.lname]
    .map(normalizePatientName)
    .filter(Boolean)
    .join(' ');
}

async function recoverDamagedNames(rows, { appQuery, hosQuery, logger }) {
  const damagedRows = rows.filter(row => DAMAGED_NAME.test(String(row.patientName ?? '')));
  const hns = [...new Set(damagedRows.map(row => String(row.hn ?? '').trim()).filter(Boolean))];
  if (!hns.length) return rows;
  if (typeof hosQuery !== 'function') {
    logger.warn('[DISPLAY-QUEUE] HOSxP is unavailable; damaged display names could not be recovered');
    return rows;
  }

  const placeholders = hns.map(() => '?').join(', ');
  const patients = await hosQuery(
    `SELECT hn, pname, fname, lname FROM patient WHERE hn IN (${placeholders})`,
    hns,
  );
  const namesByHn = new Map(
    patients.map(patient => [String(patient.hn ?? '').trim(), correctedPatientName(patient)]),
  );
  const repairs = [];

  for (const row of damagedRows) {
    const hn = String(row.hn ?? '').trim();
    const name = namesByHn.get(hn);
    if (!name) continue;
    row.patientName = name;
    const maskedName = maskPatientData({ patientName: name }).patientName;
    repairs.push(
      Promise.all([
        appQuery(
          'UPDATE rx_call_ptname SET ptname_call=?, ptname_tv_display=? WHERE hn=?',
          [name, maskedName, hn],
        ),
        appQuery('UPDATE rx_tv_display SET ptname=? WHERE hn=?', [maskedName, hn]),
      ]).catch(error => {
        logger.warn('[DISPLAY-QUEUE] Could not update a recovered name in the application database', error);
      }),
    );
  }

  await Promise.all(repairs);
  return rows;
}

export async function loadDisplayQueue({
  appQuery,
  hosQuery,
  addQueueNumbers = async rows => rows,
  today = getBangkokDateKey(),
  demoMode = false,
  demoCalls = [],
  demoClearThroughSeq = 0,
  projectCall = createDisplayAnnouncement,
  logger = console,
}) {
  let rows;
  if (demoMode) {
    rows = demoCalls
      .filter(call => Number(call.announcementSeq) > demoClearThroughSeq)
      .map(call => ({
        hn: call.hn,
        patientName: call.ptname_call || call.ptname_tv_display,
        calltime: call.calltime,
        lastCalledAt: call.lastCalledAt,
        calledAt: call.calledAt,
        channel: call.call_chanel || call.channel,
        queueNumber: call.queueNumber,
        callRevision: call.callRevision,
        announcementId: call.announcementId,
        serverSessionId: call.serverSessionId,
        announcementSeq: call.announcementSeq,
      }));
  } else {
    rows = await appQuery(`SELECT c.hn, COALESCE(NULLIF(c.ptname_call, ''), d.ptname) AS patientName,
        c.vn, c.calltime AS lastCalledAt, c.calltime AS calledAt, d.chanel AS channel,
        q.call_revision AS callRevision, q.updated_at AS updatedAt
      FROM rx_tv_display d
      JOIN rx_call_ptname c ON c.hn=d.hn
      LEFT JOIN rx_queue_workflow q ON q.vn=c.vn
      WHERE c.calltime>=? AND c.calltime<DATE_ADD(?, INTERVAL 1 DAY)
      ORDER BY c.calltime DESC, q.updated_at DESC, c.hn DESC
      LIMIT ${DISPLAY_QUEUE_LIMIT}`, [today, today]);
    rows = rows.filter(call => calledOnDate(call, today));
    rows = await addQueueNumbers(rows);
    rows = await recoverDamagedNames(rows, { appQuery, hosQuery, logger });
  }

  const calls = sortNewestFirst(rows.filter(call => calledOnDate(call, today)))
    .slice(0, DISPLAY_QUEUE_LIMIT)
    .map(projectCall);
  return {
    current: calls[0] || null,
    recent: calls.slice(1, DISPLAY_QUEUE_LIMIT),
    calls,
  };
}

export function createDisplayQueueRouter({
  appQuery,
  asyncRoute,
  demoMode = false,
  onDemoClear = () => {},
  onCleared = () => {},
}) {
  const router = express.Router();

  router.post('/clear', requireAuth, asyncRoute(async (_req, res) => {
    if (demoMode) onDemoClear();
    else await appQuery('DELETE FROM rx_tv_display');
    onCleared();
    res.json({ ok: true, ...(demoMode ? { demo: true } : {}) });
  }));

  return router;
}
