import 'dotenv/config';
import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import session from 'express-session';
import helmet from 'helmet';
import mysql from 'mysql2/promise';
import { createAppPool } from './config/database.js';
import { createAdminUsersRouter } from './api/admin-users.js';
import { createAppAuthRouter } from './api/app-auth.js';
import { requireAuth, requireRole } from './lib/auth.js';
import { findNextWaitingQueue, QUEUE_STATUSES } from './services/queueWorkflow.js';
import { loadOpdQueue } from './services/opdQueue.js';
import { databaseErrorMessage, initializeAppDatabaseSafely } from './services/appDatabaseMigrations.js';
import { maskPatientData } from './services/nameMasker.js';
import { createAnnouncementId, createDisplayAnnouncement, createQueueAnnouncementId, formatDisplayEvent } from './services/displayAnnouncements.js';
import { fetchQueueTtsAudio, isAllowedQueueTtsText } from './services/queueTts.js';
import { DEFAULT_VOICE_RATE, normalizeVoiceRate, parseVoiceRate } from './home/home_user/display/voice-rate.js';
import { normalizeVoiceEnabled, parseVoiceEnabled } from './home/home_user/display/voice-audio.js';
import { createRequestDeduplicator } from './services/requestDeduplicator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const displayStreamClients = new Set();
const queueTtsCache = new Map();
const serverSessionId = crypto.randomUUID();
let announcementSeq = 0;
const announcementSeqById = new Map();
const MAX_ANNOUNCEMENT_SEQUENCE_HISTORY = 512;
const queueCallDeduplicator = createRequestDeduplicator({ cooldownMs: 300 });
const port = Number(process.env.PORT || 3000);
const demoMode = process.env.DEMO_MODE === 'true' && process.env.NODE_ENV !== 'production';
const hasHosxpConfig = Boolean(process.env.HOSXP_DB_HOST && process.env.HOSXP_DB_USER && process.env.HOSXP_DB_PASSWORD);
const hasAppDbConfig = Boolean(process.env.APP_DB_HOST && process.env.APP_DB_USER && process.env.APP_DB_PASSWORD);
if (process.env.NODE_ENV === 'production' && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
  throw new Error('Production requires SESSION_SECRET with at least 32 characters');
}
const hosPool = !demoMode && hasHosxpConfig ? mysql.createPool({
  host: process.env.HOSXP_DB_HOST,
  port: Number(process.env.HOSXP_DB_PORT || 3306),
  user: process.env.HOSXP_DB_USER,
  password: process.env.HOSXP_DB_PASSWORD,
  database: process.env.HOSXP_DB_NAME || 'hos',
  charset: 'utf8mb4',
  waitForConnections: true,
  connectionLimit: Number(process.env.HOSXP_DB_CONNECTION_LIMIT || 10),
  queueLimit: 0,
  dateStrings: true,
  timezone: '+07:00'
}) : null;
const appPool = !demoMode && hasAppDbConfig ? createAppPool() : null;

app.disable('x-powered-by');
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: { directives: {
  defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
  fontSrc: ["'self'", 'https://fonts.gstatic.com'], imgSrc: ["'self'", 'data:'], connectSrc: ["'self'"],
  mediaSrc: ["'self'", 'blob:'],
  objectSrc: ["'none'"], frameAncestors: ["'self'"], baseUri: ["'self'"]
} } }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(session({
  name: 'onakae.sid',
  secret: process.env.SESSION_SECRET || 'local-development-secret-change-before-deploy',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', maxAge: 8 * 60 * 60 * 1000 }
}));
app.use('/api', (_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });

const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const query = async (pool, sql, params = []) => {
  if (!pool) throw Object.assign(new Error('Database is not configured'), { status: 503 });
  const [rows] = await pool.execute(sql, params);
  return rows;
};
const hosQuery = (sql, params = []) => query(hosPool, sql, params);
const appQuery = (sql, params = []) => query(appPool, sql, params);
const text = (value, max = 255) => String(value ?? '').trim().slice(0, max);
function createSequencedAnnouncement(announcement) {
  announcementSeq += 1;
  const sequenced = { ...announcement, serverSessionId, announcementSeq };
  const announcementId = String(sequenced.announcementId || '');
  if (announcementId) {
    announcementSeqById.set(announcementId, announcementSeq);
    if (announcementSeqById.size > MAX_ANNOUNCEMENT_SEQUENCE_HISTORY) {
      announcementSeqById.delete(announcementSeqById.keys().next().value);
    }
  }
  return sequenced;
}
function createDisplayCallState(call) {
  const announcement = createDisplayAnnouncement({
    ...call,
    announcementId: call.announcementId || createQueueAnnouncementId(call),
  });
  return {
    ...announcement,
    serverSessionId,
    announcementSeq: announcementSeqById.get(String(announcement.announcementId || '')) || 0,
  };
}
function currentDisplayState() {
  return { serverSessionId, announcementSeq };
}
function formatDisplayStateEvent() {
  return `event: display-state\ndata: ${JSON.stringify(currentDisplayState())}\n\n`;
}
function publishDisplayAnnouncement(announcement) {
  const event = formatDisplayEvent(announcement);
  publishDisplayStreamEvent(event);
}
function publishDisplayStreamEvent(event) {
  for (const response of displayStreamClients) {
    if (response.destroyed || response.writableEnded) {
      displayStreamClients.delete(response);
      continue;
    }
    response.write(event);
  }
}
function publishVoiceRate(voiceRate) {
  publishDisplayStreamEvent(`event: voice-rate\ndata: ${JSON.stringify({ ...currentDisplayState(), voiceRate })}\n\n`);
}
function publishVoiceEnabled(voiceEnabled) {
  publishDisplayStreamEvent(`event: voice-enabled\ndata: ${JSON.stringify({ ...currentDisplayState(), voiceEnabled })}\n\n`);
}
const clientHost = () => os.hostname();
const bangkokDate = () => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const part = Object.fromEntries(parts.map((item) => [item.type, item.value]));
  return `${part.year}-${part.month}-${part.day}`;
};
const demoPeople = [
  { vn: 'DEMO-V001', hn: 'DEMO001', oqueue: 'D001', vstdate: bangkokDate(), vsttime: '09:00:00', patientName: 'นาย ดี ใจ', fname: 'ดี', lname: 'ใจ', pname: 'นาย', drugallergy: '', informtel: 'ข้อมูลทดสอบเท่านั้น' },
  { vn: 'DEMO-V002', hn: 'DEMO002', oqueue: 'D002', vstdate: bangkokDate(), vsttime: '09:10:00', patientName: 'นางสาว สมชาย กนกวรรณ', fname: 'สมชาย', lname: 'กนกวรรณ', pname: 'นางสาว', drugallergy: 'ข้อมูลแพ้ยาจำลอง', informtel: 'ข้อมูลทดสอบเท่านั้น' },
  { vn: 'DEMO-V003', hn: 'DEMO003', oqueue: 'D003', vstdate: bangkokDate(), vsttime: '09:20:00', patientName: 'Ms. Alexandra Robertson', fname: 'Alexandra', lname: 'Robertson', pname: 'Ms.', drugallergy: '', informtel: 'ข้อมูลทดสอบเท่านั้น' }
];
const demoIpd = [{ an: 'DEMO-A001', vn: 'DEMO-V101', hn: 'DEMO101', regdate: bangkokDate(), regtime: '08:00:00', ward: 'DEMO', wardName: 'หอผู้ป่วยทดสอบ', patientName: 'ผู้ป่วยในทดสอบ', drugallergy: '', informtel: '' }];
const demoCalls = [];
const demoQueueStatuses = new Map();
const demoCallRevisions = new Map();
const demoDispensing = [];
const demoSettings = { pcname: 'DEMO-WORKSTATION', ipaddress: '', chanel: '1', print_server: 'DEMO-PRINTER', ptcall: '1', displayscreen: '1', voiceRate: DEFAULT_VOICE_RATE, voiceEnabled: true };
async function getVoiceRate() {
  return DEFAULT_VOICE_RATE;
}
async function getVoiceEnabled() {
  if (demoMode) return normalizeVoiceEnabled(demoSettings.voiceEnabled);
  const rows = await appQuery('SELECT audio_enabled FROM rx_display_settings WHERE setting_id=1');
  return normalizeVoiceEnabled(rows[0]?.audio_enabled);
}
async function saveVoiceRate(voiceRate) {
  const fixedVoiceRate = normalizeVoiceRate(voiceRate);
  if (demoMode) {
    demoSettings.voiceRate = fixedVoiceRate;
  } else {
    await appQuery(`INSERT INTO rx_display_settings (setting_id, voice_rate) VALUES (1, ?)
      ON DUPLICATE KEY UPDATE voice_rate=VALUES(voice_rate)`, [fixedVoiceRate]);
  }
  publishVoiceRate(fixedVoiceRate);
  return fixedVoiceRate;
}
async function saveVoiceEnabled(voiceEnabled) {
  if (demoMode) {
    demoSettings.voiceEnabled = voiceEnabled;
  } else {
    await appQuery(`INSERT INTO rx_display_settings (setting_id, voice_rate, audio_enabled) VALUES (1, 1.20, ?)
      ON DUPLICATE KEY UPDATE audio_enabled=VALUES(audio_enabled)`, [voiceEnabled]);
  }
  publishVoiceEnabled(voiceEnabled);
  return voiceEnabled;
}
const demoPerson = (hn) => demoPeople.find((person) => person.hn === hn) || (hn === 'DEMO101' ? { hn, vn: 'DEMO-V101', patientName: 'ผู้ป่วยในทดสอบ', fname: 'ผู้ป่วยใน', lname: 'ทดสอบ', pname: '', drugallergy: '', informtel: '' } : null);
const demoCallTime = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date());
async function addQueueNumbers(rows) {
  const visitNumbers = [...new Set(rows.map(row => text(row.vn, 100)).filter(Boolean))];
  const queueNumbers = new Map();
  if (hosPool && visitNumbers.length) {
    const placeholders = visitNumbers.map(() => '?').join(', ');
    const visits = await hosQuery(`SELECT vn, oqueue FROM ovst WHERE vn IN (${placeholders})`, visitNumbers);
    visits.forEach(visit => queueNumbers.set(text(visit.vn, 100), visit.oqueue));
  }
  return rows.map(row => ({ ...row, queueNumber: queueNumbers.get(text(row.vn, 100)) ?? null }));
}
async function getOpdQueue() {
  return loadOpdQueue({
    demoMode,
    demoPeople,
    demoQueueStatuses,
    demoCalls,
    hosQuery,
    appQuery,
  });
}
async function saveQueueCall(data, user) {
  const hn = text(data.hn, 100);
  if (!hn) throw Object.assign(new Error('กรุณาระบุ HN'), { status: 400 });
  const queueIdentity = text(data.vn, 100) || hn;
  const channel = text(data.channel || user.channel, 10);
  const callData = { ...data, channel };
  const { value, duplicate } = await queueCallDeduplicator.run(
    `call:${queueIdentity}:${channel}`,
    () => persistQueueCall(callData, user),
  );
  return { ...value, duplicate };
}

async function persistQueueCall(data, user) {
  const hn = text(data.hn, 100);
  if (!hn) throw Object.assign(new Error('กรุณาระบุ HN'), { status: 400 });
  const person = demoMode ? demoPerson(hn) : null;
  if (demoMode && !person) throw Object.assign(new Error('เรียกได้เฉพาะผู้ป่วยตัวอย่างในโหมดสาธิต'), { status: 404 });
  const vn = text(data.vn || person?.vn, 100);
  const queueNumber = text(data.queueNumber || person?.oqueue, 100);
  const channel = text(data.channel || user.channel, 10);
  const patientName = text(data.patientName || person?.patientName, 255);
  const displayName = maskPatientData({ patientName }).patientName;

  if (demoMode) {
    if (vn && demoQueueStatuses.get(vn) === QUEUE_STATUSES.COMPLETED) {
      throw Object.assign(new Error('คิวนี้เสร็จสิ้นแล้ว'), { status: 409 });
    }
    const callRevision = vn ? (demoCallRevisions.get(vn) || 0) + 1 : 1;
    if (vn) demoCallRevisions.set(vn, callRevision);
    const calledAt = new Date().toISOString();
    const lastCalledAt = calledAt;
    const calltime = demoCallTime();
    const announcementId = createAnnouncementId();
    const announcement = createSequencedAnnouncement(createDisplayAnnouncement({
      patientName, calltime, lastCalledAt, calledAt, channel, queueNumber, callRevision, announcementId,
    }));
    const call = { hn, vn, calltime, ptname_call: patientName,
      ptname_tv_display: displayName, call_chanel: channel, channel, queueNumber, callRevision, call1: '0',
      lastCalledAt, calledAt, announcementId: announcement.announcementId,
      serverSessionId, announcementSeq: announcement.announcementSeq, announcement };
    const prior = demoCalls.findIndex(item => item.hn === hn);
    if (prior >= 0) demoCalls[prior] = call;
    else demoCalls.unshift(call);
    if (vn) demoQueueStatuses.set(vn, QUEUE_STATUSES.CALLED);
    publishDisplayAnnouncement(announcement);
    return call;
  }
  if (!appPool) throw Object.assign(new Error('Database is not configured'), { status: 503 });

  const connection = await appPool.getConnection();
  let lastCalledAt;
  let callRevision = 1;
  let announcement;
  try {
    await connection.beginTransaction();
    if (vn) {
      const [workflowRows] = await connection.execute(
        'SELECT status FROM rx_queue_workflow WHERE vn=? AND queue_date=CURDATE() FOR UPDATE', [vn],
      );
      if (workflowRows[0]?.status === QUEUE_STATUSES.COMPLETED) {
        throw Object.assign(new Error('คิวนี้เสร็จสิ้นแล้ว'), { status: 409 });
      }
    }
    await connection.execute(`INSERT INTO rx_call_ptname (hn, vn, calltime, ptname_call, ptname_tv_display, call_chanel, call1)
      VALUES (?, ?, NOW(), ?, ?, ?, '0') ON DUPLICATE KEY UPDATE vn=VALUES(vn), calltime=NOW(),
        ptname_call=VALUES(ptname_call), ptname_tv_display=VALUES(ptname_tv_display), call_chanel=VALUES(call_chanel),
        call1='0'`,
    [hn, vn || null, patientName, displayName, channel]);
    await connection.execute(`INSERT INTO rx_tv_display (hn, ptname, calltime, chanel) VALUES (?, ?, CURTIME(), ?)
      ON DUPLICATE KEY UPDATE ptname=VALUES(ptname), chanel=VALUES(chanel)`,
    [hn, displayName, channel]);
    if (vn) {
      await connection.execute(`INSERT INTO rx_queue_workflow
        (vn, hn, queue_date, queue_number, channel, status, call_revision, updated_by)
        VALUES (?, ?, CURDATE(), ?, ?, ?, 1, ?)
        ON DUPLICATE KEY UPDATE hn=VALUES(hn), queue_date=VALUES(queue_date), queue_number=VALUES(queue_number),
          channel=VALUES(channel), status=VALUES(status), call_revision=call_revision+1, updated_by=VALUES(updated_by)`,
      [vn, hn, queueNumber || null, channel || null, QUEUE_STATUSES.CALLED, text(user.loginname, 100)]);
    }
    const [callMetadata] = await connection.execute(`SELECT c.calltime AS lastCalledAt, q.call_revision AS callRevision
      FROM rx_call_ptname c LEFT JOIN rx_queue_workflow q ON q.vn=c.vn AND q.queue_date=CURDATE()
      WHERE c.hn=? LIMIT 1`, [hn]);
    if (!callMetadata[0]) throw new Error('ไม่สามารถยืนยันข้อมูลการเรียกคิวได้');
    lastCalledAt = text(callMetadata[0].lastCalledAt, 64);
    callRevision = Number(callMetadata[0].callRevision) || 1;
    const announcementId = createQueueAnnouncementId({
      lastCalledAt,
      queueNumber,
      channel,
      callRevision,
    });
    announcement = createDisplayAnnouncement({
      patientName, calltime: lastCalledAt, lastCalledAt, calledAt: lastCalledAt, channel, queueNumber, callRevision,
      announcementId,
    });
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  announcement = createSequencedAnnouncement(announcement);
  publishDisplayAnnouncement(announcement);
  return {
    hn, vn, queueNumber, channel, patientName, displayName, lastCalledAt, callRevision,
    calledAt: announcement.calledAt,
    announcementId: announcement.announcementId,
    serverSessionId,
    announcementSeq: announcement.announcementSeq,
    announcement,
  };
}

app.use('/api/auth', createAppAuthRouter({ appPool, asyncRoute }));
app.use('/api/admin/users', createAdminUsersRouter({ appPool, asyncRoute, requireRole }));

app.get('/api/health', asyncRoute(async (_req, res) => {
  if (demoMode) return res.json({ ok: true, hosxp: 'demo', applicationDb: 'demo', demo: true, application: 'onakae-webapp' });
  const probe = async (pool, configured) => {
    if (!configured) return 'not-configured';
    try { await pool.query('SELECT 1'); return 'connected'; }
    catch { return 'unavailable'; }
  };
  const [hosxp, applicationDb] = await Promise.all([probe(hosPool, hasHosxpConfig), probe(appPool, hasAppDbConfig)]);
  res.json({ ok: hosxp === 'connected' && applicationDb === 'connected', hosxp, applicationDb, application: 'onakae-webapp' });
}));

app.get('/api/display/settings', asyncRoute(async (_req, res) => {
  res.json({ voiceRate: await getVoiceRate(), voiceEnabled: await getVoiceEnabled() });
}));
app.get('/api/display/tts', asyncRoute(async (req, res) => {
  if (process.env.DISABLE_TTS === 'true') {
    return res.status(503).json({ error: 'External TTS is disabled by configuration' });
  }
  const speechText = typeof req.query.text === 'string' ? req.query.text : '';
  if (!isAllowedQueueTtsText(speechText)) {
    return res.status(400).json({ error: 'Text must be an approved queue announcement phrase' });
  }
  try {
    let audio = queueTtsCache.get(speechText);
    if (!audio) {
      audio = await fetchQueueTtsAudio(speechText);
      queueTtsCache.set(speechText, audio);
      if (queueTtsCache.size > 256) queueTtsCache.delete(queueTtsCache.keys().next().value);
    }
    return res.type('audio/mpeg').send(audio);
  } catch (error) {
    console.warn('[queue-tts] Online TTS request failed', error.message);
    return res.status(error.status === 502 ? 502 : 503)
      .json({ error: 'Online female Thai TTS is temporarily unavailable' });
  }
}));
app.post('/api/auth/login', asyncRoute(async (req, res) => {
  const username = text(req.body.username, 100);
  const password = String(req.body.password ?? '');
  const requestedChannel = text(req.body.channel, 10) || null;
  if (!username || !password) return res.status(400).json({ error: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน' });
  if (demoMode) {
    if (username.toLowerCase() !== 'demo' || password !== 'demo') return res.status(401).json({ error: 'โหมดสาธิตใช้ชื่อผู้ใช้ demo และรหัสผ่าน demo' });
    req.session.user = { loginname: 'demo', name: 'ผู้ทดสอบ', role: 'staff', channel: requestedChannel || '1', demo: true };
    return res.json({ user: req.session.user });
  }
  const rows = await hosQuery(`SELECT loginname, name FROM opduser
    WHERE UPPER(loginname) = UPPER(?) AND passweb = ? LIMIT 1`, [username, crypto.createHash('md5').update(password).digest('hex')]);
  if (!rows.length) return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
  const workstationRows = await appQuery('SELECT chanel FROM rx_call_disp_pcsetchanel WHERE pcname = ? LIMIT 1', [clientHost()]);
  const channel = requestedChannel || text(workstationRows[0]?.chanel, 10) || null;
  if (requestedChannel) {
    await appQuery(`INSERT INTO rx_call_disp_pcsetchanel (pcname, chanel) VALUES (?, ?)
      ON DUPLICATE KEY UPDATE chanel = VALUES(chanel)`, [clientHost(), channel]);
  }
  req.session.user = { loginname: rows[0].loginname, name: rows[0].name, role: 'staff', channel };
  res.json({ user: req.session.user });
}));
app.get('/api/auth/me', (req, res) => res.json({ user: req.session.user || null }));
app.post('/api/auth/logout', (req, res) => req.session.destroy(() => res.json({ ok: true })));

app.put('/api/settings/voice-rate', requireAuth, asyncRoute(async (req, res) => {
  let voiceRate;
  try {
    voiceRate = parseVoiceRate(req.body?.voiceRate);
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }
  res.json({ ok: true, voiceRate: await saveVoiceRate(voiceRate) });
}));

app.get('/api/settings', requireRole('admin'), asyncRoute(async (req, res) => {
  if (demoMode) return res.json({ workstation: demoSettings, printServers: [{ server_name: 'DEMO-PRINTER' }], channels: [{ id: '1', chanel: '1' }], voiceRate: demoSettings.voiceRate, voiceEnabled: demoSettings.voiceEnabled });
  const rows = await appQuery('SELECT pcname, ipaddress, chanel, print_server, ptcall, displayscreen FROM rx_call_disp_pcsetchanel WHERE pcname = ?', [clientHost()]);
  const printServers = await hosQuery("SELECT server_name FROM printserver WHERE print_mode='STICKER' ORDER BY server_name");
  const channels = await appQuery('SELECT id, chanel FROM rx_chanel_call ORDER BY id');
  const workstation = rows[0] || { pcname: clientHost() };
  res.json({
    workstation: { ...workstation, displayscreen: workstation.displayscreen ?? '1' },
    printServers,
    channels,
    voiceRate: await getVoiceRate(),
    voiceEnabled: await getVoiceEnabled(),
  });
}));
app.put('/api/settings', requireAuth, asyncRoute(async (req, res) => {
  const body = req.body || {};
  const voiceOnlyUpdate = Object.keys(body).length === 1 && Object.prototype.hasOwnProperty.call(body, 'voiceEnabled');
  if (voiceOnlyUpdate) {
    let voiceEnabled;
    try {
      voiceEnabled = parseVoiceEnabled(body.voiceEnabled);
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
    return res.json({ ok: true, voiceEnabled: await saveVoiceEnabled(voiceEnabled) });
  }
  if (req.session.user?.role !== 'admin') return res.status(403).json({ error: 'ไม่มีสิทธิ์จัดการการตั้งค่าจุดบริการ' });

  const channel = text(body.channel, 10) || null;
  const hasPrintServer = Object.prototype.hasOwnProperty.call(body, 'printServer');
  const printServer = hasPrintServer ? text(body.printServer, 255) || null : null;
  const displayscreen = body.displayscreen ? '1' : '0';
  let voiceRate;
  let voiceEnabled;
  if (body.voiceRate !== undefined) {
    try {
      voiceRate = parseVoiceRate(body.voiceRate);
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
  }
  if (body.voiceEnabled !== undefined) {
    try {
      voiceEnabled = parseVoiceEnabled(body.voiceEnabled);
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
  }
  if (demoMode) {
    Object.assign(demoSettings, { chanel: channel, displayscreen });
    if (hasPrintServer) demoSettings.print_server = printServer;
    req.session.user.channel = channel;
    if (voiceRate !== undefined) await saveVoiceRate(voiceRate);
    if (voiceEnabled !== undefined) await saveVoiceEnabled(voiceEnabled);
    return res.json({ ok: true, demo: true, ...(voiceRate === undefined ? {} : { voiceRate }), ...(voiceEnabled === undefined ? {} : { voiceEnabled }) });
  }
  await appQuery(`INSERT INTO rx_call_disp_pcsetchanel (pcname, chanel, print_server, displayscreen)
    VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE chanel=VALUES(chanel),
    print_server=IF(? = 1, VALUES(print_server), print_server), displayscreen=VALUES(displayscreen)`,
  [clientHost(), channel, printServer, displayscreen, hasPrintServer ? 1 : 0]);
  req.session.user.channel = channel;
  if (voiceRate !== undefined) await saveVoiceRate(voiceRate);
  if (voiceEnabled !== undefined) await saveVoiceEnabled(voiceEnabled);
  res.json({ ok: true, ...(voiceRate === undefined ? {} : { voiceRate }), ...(voiceEnabled === undefined ? {} : { voiceEnabled }) });
}));

app.get('/api/queue/opd', requireAuth, asyncRoute(async (_req, res) => {
  res.json(await getOpdQueue());
}));
app.get('/api/queue/ipd', requireAuth, asyncRoute(async (_req, res) => {
  if (demoMode) return res.json(demoIpd);
  const rows = await hosQuery(`SELECT i.an, i.vn, i.hn, i.regdate, i.regtime, i.ward, w.name AS wardName,
      TRIM(CONCAT(COALESCE(p.pname,''),COALESCE(p.fname,''),' ',COALESCE(p.lname,''))) AS patientName,
      p.drugallergy, p.informtel
    FROM ipt i JOIN patient p ON p.hn=i.hn LEFT JOIN ward w ON w.ward=i.ward
    WHERE i.dchdate IS NULL OR i.dchdate=CURDATE()
    ORDER BY i.regdate DESC, i.regtime DESC LIMIT 250`);
  res.json(rows);
}));
app.get('/api/patients/search', requireAuth, asyncRoute(async (req, res) => {
  const q = text(req.query.q, 100);
  if (q.length < 2) return res.json([]);
  if (demoMode) {
    const term = q.toLowerCase();
    return res.json([...demoPeople, ...demoIpd].filter((person) => `${person.hn} ${person.patientName} ${person.oqueue || ''} ${person.an || ''}`.toLowerCase().includes(term)));
  }
  const like = `%${q}%`;
  const rows = await hosQuery(`SELECT p.hn, TRIM(CONCAT(COALESCE(p.pname,''),COALESCE(p.fname,''),' ',COALESCE(p.lname,''))) AS patientName,
      p.drugallergy, p.informtel, o.vn, o.oqueue, o.vstdate, i.an, i.ward
    FROM patient p
    LEFT JOIN ovst o ON o.hn=p.hn AND o.vstdate=CURDATE()
    LEFT JOIN ipt i ON i.hn=p.hn AND (i.dchdate IS NULL OR i.dchdate=CURDATE())
    WHERE p.hn LIKE ? OR p.fname LIKE ? OR p.lname LIKE ? OR o.oqueue LIKE ? OR i.an LIKE ?
    ORDER BY o.oqueue IS NULL, o.oqueue, p.hn LIMIT 50`, [like, like, like, like, like]);
  res.json(rows);
}));


app.get('/api/patients/:hn', requireAuth, asyncRoute(async (req, res) => {
  const hn = text(req.params.hn, 100);
  if (demoMode) {
    const person = demoPerson(hn);
    if (!person) return res.status(404).json({ error: 'ไม่พบข้อมูลผู้ป่วยทดสอบ' });
    const isIpd = hn === 'DEMO101';
    const patient = { hn, pname: person.pname || 'ผู้ป่วย', fname: person.fname, lname: person.lname, birthday: '1990-01-01', sex: '1', informaddr: 'ข้อมูลที่อยู่ทดสอบ', informtel: 'ข้อมูลทดสอบเท่านั้น', drugallergy: person.drugallergy || '', pttype: 'DEMO', pttypeName: 'สิทธิทดสอบ' };
    const allergies = person.drugallergy ? [{ agent: 'ยาตัวอย่าง', symptom: 'ข้อมูลแพ้ยาจำลอง ไม่ใช่ประวัติจริง', report_date: bangkokDate() }] : [];
    const visits = isIpd ? [] : [{ vn: person.vn, vstdate: bangkokDate(), vsttime: person.vsttime, oqueue: person.oqueue, symptom: 'เข้ารับบริการทดสอบ', diagnosis: 'ข้อมูลจำลองสำหรับทดลองหน้าจอ' }];
    const activeIpd = isIpd ? { an: 'DEMO-A001', vn: person.vn, regdate: bangkokDate(), regtime: '08:00:00', wardName: 'หอผู้ป่วยทดสอบ' } : null;
    return res.json({ patient, allergies, visits, appointments: [], activeIpd });
  }
  const [patient] = await hosQuery(`SELECT p.hn, p.pname, p.fname, p.lname, p.birthday, p.sex, p.informaddr, p.informtel,
      p.drugallergy, p.pttype, t.name AS pttypeName
    FROM patient p LEFT JOIN pttype t ON t.pttype=p.pttype WHERE p.hn=? LIMIT 1`, [hn]);
  if (!patient) return res.status(404).json({ error: 'ไม่พบข้อมูลผู้ป่วย' });
  const [allergies, visits, appointments, activeIpd] = await Promise.all([
    hosQuery('SELECT agent, symptom, report_date FROM opd_allergy WHERE hn=? ORDER BY report_date DESC LIMIT 100', [hn]),
    hosQuery(`SELECT o.vn, o.vstdate, o.vsttime, o.oqueue, s.symptom,
        GROUP_CONCAT(DISTINCT COALESCE(NULLIF(i.name,''),NULLIF(i.tname,''),d.icd10) ORDER BY d.diagtype SEPARATOR ', ') AS diagnosis
      FROM ovst o LEFT JOIN opdscreen s ON s.vn=o.vn
      LEFT JOIN ovstdiag d ON d.vn=o.vn LEFT JOIN icd101 i ON i.code=d.icd10
      WHERE o.hn=? GROUP BY o.vn ORDER BY o.vstdate DESC, o.vsttime DESC LIMIT 30`, [hn]),
    hosQuery(`SELECT a.nextdate, a.note, DoctorName(a.doctor) AS doctorName FROM oapp a
      WHERE a.hn=? AND a.nextdate>=CURDATE() ORDER BY a.nextdate LIMIT 20`, [hn]),
    hosQuery(`SELECT i.an, i.vn, i.regdate, i.regtime, i.ward, w.name AS wardName FROM ipt i
      LEFT JOIN ward w ON w.ward=i.ward WHERE i.hn=? AND (i.dchdate IS NULL OR i.dchdate=CURDATE()) LIMIT 1`, [hn])
  ]);
  res.json({ patient, allergies, visits, appointments, activeIpd: activeIpd[0] || null });
}));

app.get('/api/patients/:hn/prescriptions/:vn', requireAuth, asyncRoute(async (req, res) => {
  if (demoMode) return res.json([{ hos_guid: `DEMO-${text(req.params.vn, 30)}`, icode: 'DEMO-MED', drugName: 'ยาทดสอบระบบ (ไม่ใช่รายการจริง)', strength: '', units: 'เม็ด', qty: 1, drugusage: 'DEMO', sp_use: '', usageName: 'วิธีใช้ตัวอย่าง' }]);
  const rows = await hosQuery(`SELECT o.hos_guid, o.icode, d.name AS drugName, d.strength, d.units, o.qty,
      o.drugusage, o.sp_use, TRIM(CONCAT(COALESCE(u.name1,''),' ',COALESCE(u.name2,''),' ',COALESCE(u.name3,''))) AS usageName
    FROM opitemrece o LEFT JOIN drugitems d ON d.icode=o.icode LEFT JOIN drugusage u ON u.drugusage=o.drugusage
    WHERE o.hn=? AND o.vn=? AND LEFT(o.icode,1)='1' ORDER BY d.name`, [text(req.params.hn, 100), text(req.params.vn, 100)]);
  res.json(rows);
}));

app.get('/api/calls/next', requireAuth, asyncRoute(async (_req, res) => {
  if (demoMode) return res.json(demoCalls[0] || null);
  const rows = await appQuery('SELECT * FROM rx_call_ptname ORDER BY calltime LIMIT 1');
  if (!rows[0]) return res.json(null);
  const [next] = await addQueueNumbers([rows[0]]);
  res.json(next);
}));
app.post('/api/calls/next', requireAuth, asyncRoute(async (req, res) => {
  const channel = text(req.session.user.channel, 10);
  const person = findNextWaitingQueue(await getOpdQueue());
  if (!person) return res.status(409).json({ error: 'ไม่มีคิวที่รอเรียก' });
  const call = await saveQueueCall({
    hn: person.hn,
    vn: person.vn,
    queueNumber: person.oqueue,
    patientName: person.patientName,
    channel,
  }, req.session.user);
  if (call.duplicate) {
    return res.status(409).json({ error: 'คิวนี้เพิ่งได้รับคำสั่งเรียก กรุณารอสักครู่' });
  }
  const { duplicate: _duplicate, ...callData } = call;
  res.json({
    ok: true,
    call: callData,
    announcement: call.announcement,
    serverSessionId: call.serverSessionId,
    announcementSeq: call.announcementSeq,
    duplicate: false,
  });
}));
app.post('/api/calls', requireAuth, asyncRoute(async (req, res) => {
  const { duplicate, ...call } = await saveQueueCall(req.body || {}, req.session.user);
  if (duplicate) return res.status(409).json({ error: 'คิวนี้เพิ่งได้รับคำสั่งเรียก กรุณารอสักครู่' });
  res.json({
    ok: true,
    ...(demoMode ? { demo: true } : {}),
    announcement: call.announcement,
    serverSessionId: call.serverSessionId,
    announcementSeq: call.announcementSeq,
  });
}));
app.patch('/api/queue/status', requireAuth, asyncRoute(async (req, res) => {
  const hn = text(req.body?.hn, 100);
  const vn = text(req.body?.vn, 100);
  const status = text(req.body?.status, 20);
  if (!hn || !vn) return res.status(400).json({ error: 'กรุณาระบุ HN และ VN' });
  if (![QUEUE_STATUSES.HOLD, QUEUE_STATUSES.COMPLETED].includes(status)) {
    return res.status(400).json({ error: 'สถานะต้องเป็น hold หรือ completed' });
  }

  if (demoMode) {
    const person = demoPeople.find(item => item.hn === hn && item.vn === vn);
    if (!person) return res.status(404).json({ error: 'ไม่พบคิวตัวอย่างนี้' });
    const currentStatus = demoQueueStatuses.get(vn)
      || (demoCalls.some(call => call.vn === vn) ? QUEUE_STATUSES.CALLED : QUEUE_STATUSES.WAITING);
    if (currentStatus !== QUEUE_STATUSES.CALLED) {
      return res.status(409).json({ error: 'เปลี่ยนสถานะได้เฉพาะคิวที่กำลังเรียก' });
    }
    demoQueueStatuses.set(vn, status);
    for (let index = demoCalls.length - 1; index >= 0; index -= 1) {
      if (demoCalls[index].hn === hn) demoCalls.splice(index, 1);
    }
    return res.json({ ok: true, status, demo: true });
  }

  const visits = await hosQuery('SELECT vn, hn, oqueue FROM ovst WHERE vn=? AND hn=? AND vstdate=CURDATE() LIMIT 1', [vn, hn]);
  if (!visits[0]) return res.status(404).json({ error: 'ไม่พบคิวผู้ป่วยนอกของวันนี้' });
  if (!appPool) throw Object.assign(new Error('Database is not configured'), { status: 503 });
  const visit = visits[0];
  const connection = await appPool.getConnection();
  try {
    await connection.beginTransaction();
    const [workflowRows] = await connection.execute(
      'SELECT status FROM rx_queue_workflow WHERE vn=? AND queue_date=CURDATE() FOR UPDATE', [vn],
    );
    const [activeCalls] = await connection.execute(`SELECT vn FROM rx_call_ptname
      WHERE hn=? AND vn=? AND calltime>=CURDATE() AND calltime<DATE_ADD(CURDATE(), INTERVAL 1 DAY) LIMIT 1`, [hn, vn]);
    const currentStatus = workflowRows[0]?.status
      || (activeCalls.length ? QUEUE_STATUSES.CALLED : QUEUE_STATUSES.WAITING);
    if (currentStatus !== QUEUE_STATUSES.CALLED) {
      throw Object.assign(new Error('เปลี่ยนสถานะได้เฉพาะคิวที่กำลังเรียก'), { status: 409 });
    }
    await connection.execute(`INSERT INTO rx_queue_workflow
      (vn, hn, queue_date, queue_number, channel, status, updated_by)
      VALUES (?, ?, CURDATE(), ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE hn=VALUES(hn), queue_date=VALUES(queue_date), queue_number=VALUES(queue_number),
        channel=VALUES(channel), status=VALUES(status), updated_by=VALUES(updated_by)`,
    [vn, hn, text(visit.oqueue, 50) || null, text(req.body?.channel || req.session.user.channel, 10) || null,
      status, text(req.session.user.loginname, 100)]);
    await connection.execute('DELETE FROM rx_call_ptname WHERE hn=?', [hn]);
    await connection.execute('DELETE FROM rx_tv_display WHERE hn=?', [hn]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  res.json({ ok: true, status });
}));
app.delete('/api/calls/:hn', requireAuth, asyncRoute(async (req, res) => {
  if (demoMode) {
    const index = demoCalls.findIndex((item) => item.hn === text(req.params.hn, 100));
    if (index >= 0) demoCalls.splice(index, 1);
    return res.json({ ok: true, demo: true });
  }
  await appQuery('DELETE FROM rx_call_ptname WHERE hn=?', [text(req.params.hn, 100)]);
  res.json({ ok: true });
}));
app.get('/api/display/stream', (_req, res) => {
  res.set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  res.write('retry: 1000\n\n');
  res.write(formatDisplayStateEvent());
  displayStreamClients.add(res);
  const heartbeat = setInterval(() => {
    if (!res.destroyed && !res.writableEnded) res.write(formatDisplayStateEvent());
  }, 15000);
  heartbeat.unref();
  const cleanup = () => {
    clearInterval(heartbeat);
    displayStreamClients.delete(res);
  };
  res.on('close', cleanup);
  res.on('error', cleanup);
});
app.get('/api/display', asyncRoute(async (_req, res) => {
  if (demoMode) return res.json({
    ...currentDisplayState(),
    calls: demoCalls.map((call) => createDisplayCallState({
    patientName: call.ptname_call,
    calltime: call.calltime,
    lastCalledAt: call.lastCalledAt,
    calledAt: call.calledAt,
    channel: call.call_chanel,
    queueNumber: call.queueNumber,
    callRevision: call.callRevision,
    announcementId: call.announcementId,
    })),
  });
  const rows = await appQuery(`SELECT COALESCE(NULLIF(c.ptname_call, ''), d.ptname) AS patientName,
      d.calltime, d.chanel AS channel, c.vn, c.calltime AS lastCalledAt, c.calltime AS calledAt,
      q.call_revision AS callRevision
    FROM rx_tv_display d LEFT JOIN rx_call_ptname c ON c.hn=d.hn
    LEFT JOIN rx_queue_workflow q ON q.vn=c.vn
    ORDER BY d.calltime DESC LIMIT 100`);
  const enriched = await addQueueNumbers(rows);
  res.json({
    ...currentDisplayState(),
    calls: enriched.map(createDisplayCallState),
  });
}));
app.delete('/api/display/:channel', requireAuth, asyncRoute(async (req, res) => {
  if (demoMode) {
    for (let index = demoCalls.length - 1; index >= 0; index--) if (demoCalls[index].call_chanel === text(req.params.channel, 10)) demoCalls.splice(index, 1);
    return res.json({ ok: true, demo: true });
  }
  await appQuery('DELETE FROM rx_tv_display WHERE chanel=?', [text(req.params.channel, 10)]);
  res.json({ ok: true });
}));

app.post('/api/dispensing', requireAuth, asyncRoute(async (req, res) => {
  const data = req.body;
  const vn = text(data.vn, 100); const hn = text(data.hn, 100);
  if (!vn || !hn) return res.status(400).json({ error: 'ต้องระบุ VN และ HN' });
  if (demoMode) {
    demoDispensing.unshift({ vn, hn, vstdate: bangkokDate(), vsttime: text(data.vsttime, 8), dispentime: demoCallTime(), pharmacy: 'demo', patientName: demoPerson(hn)?.patientName || '' });
    return res.json({ ok: true, demo: true });
  }
  await appQuery(`INSERT INTO rx_disp_time (vn,hn,vstdate,vsttime,rxtime,cashiertime,stickertime,calltime,dispentime,pharmacy)
    VALUES (?,?,?,?,?,?,?,?,NOW(),?) ON DUPLICATE KEY UPDATE hn=VALUES(hn), vstdate=VALUES(vstdate),
    vsttime=VALUES(vsttime), rxtime=VALUES(rxtime), cashiertime=VALUES(cashiertime), stickertime=VALUES(stickertime),
    calltime=VALUES(calltime), dispentime=NOW(), pharmacy=VALUES(pharmacy)`,
  [vn, hn, data.vstdate || null, data.vsttime || null, data.rxtime || null, data.cashiertime || null,
    data.stickertime || null, data.calltime || null, text(data.pharmacy, 255) || req.session.user.loginname]);
  res.json({ ok: true });
}));
app.get('/api/dispensing', requireAuth, asyncRoute(async (req, res) => {
  if (demoMode) return res.json(demoDispensing);
  const date = text(req.query.date, 10);
  const where = date ? 'd.vstdate=?' : 'd.vstdate=CURDATE()';
  const rows = await appQuery(`SELECT d.vn, d.hn, d.vstdate, d.vsttime, d.rxtime, d.cashiertime,
      d.stickertime, d.calltime, d.dispentime, d.pharmacy
    FROM rx_disp_time d WHERE ${where} ORDER BY d.vsttime`, date ? [date] : []);
  if (rows.length) {
    const hns = [...new Set(rows.map((row) => row.hn).filter(Boolean))];
    const patients = hns.length ? await hosQuery(`SELECT hn, TRIM(CONCAT(COALESCE(pname,''),COALESCE(fname,''),' ',COALESCE(lname,''))) AS patientName FROM patient WHERE hn IN (${hns.map(() => '?').join(',')})`, hns) : [];
    const names = new Map(patients.map((patient) => [patient.hn, patient.patientName]));
    for (const row of rows) row.patientName = names.get(row.hn) || '';
  }
  res.json(rows);
}));
app.post('/api/med-errors', requireAuth, asyncRoute(async (req, res) => {
  const d = req.body;
  if (!d.date || !d.department || !d.event) return res.status(400).json({ error: 'กรุณากรอกวันที่ หน่วยงาน และประเภทเหตุการณ์' });
  const id = crypto.randomUUID();
  if (demoMode) return res.json({ ok: true, id, demo: true });
  await appQuery(`INSERT INTO rx_med_error_report (id,me_report_date,me_date,me_department,me_event,me_event_detail,
    me_drugname1,me_drugname2,me_level,me_solve,me_phar,updateflag)
    VALUES (?,NOW(),?,?,?,?,?,?,?,?,?, '1')`, [id, d.date, text(d.department, 100), text(d.event, 10), text(d.eventDetail, 10),
    text(d.drug1, 255), text(d.drug2, 255), text(d.level, 10), text(d.solution, 255), req.session.user.loginname]);
  res.json({ ok: true, id });
}));
app.get('/api/drugs', requireAuth, asyncRoute(async (req, res) => {
  const term = text(req.query.q, 100);
  if (term.length < 2) return res.json([]);
  if (demoMode) return res.json([{ icode: 'DEMO-MED', name: `ยาตัวอย่าง ${term}`, strength: 'ทดสอบ', units: 'หน่วย' }]);
  const rows = await hosQuery(`SELECT icode, name, strength, units FROM drugitems
    WHERE istatus='Y' AND name LIKE ? ORDER BY name LIMIT 20`, [`%${term}%`]);
  res.json(rows);
}));
app.get('/api/drug-usage', requireAuth, asyncRoute(async (req, res) => {
  const term = text(req.query.q, 80).toUpperCase();
  if (term.length < 1) return res.json([]);
  if (demoMode) return res.json([{ drugusage: 'DEMO', shortlist: 'TEST', name1: 'วิธีใช้', name2: 'ทดสอบ', name3: '', usageName: 'วิธีใช้ทดสอบเท่านั้น' }]);
  const like = `%${term}%`;
  const rows = await hosQuery(`SELECT drugusage, shortlist, name1, name2, name3,
      TRIM(CONCAT(COALESCE(name1,''),' ',COALESCE(name2,''),' ',COALESCE(name3,''))) AS usageName
    FROM drugusage WHERE status='Y' AND (UPPER(shortlist) LIKE ? OR UPPER(name1) LIKE ? OR UPPER(name2) LIKE ? OR UPPER(name3) LIKE ?)
    ORDER BY shortlist LIMIT 25`, [like, like, like, like]);
  res.json(rows);
}));
app.put('/api/prescriptions/usage', requireAuth, asyncRoute(async (req, res) => {
  const guid = text(req.body.hosGuid, 100);
  if (!guid) return res.status(400).json({ error: 'ไม่พบรหัสรายการยา' });
  if (demoMode) return res.json({ ok: true, demo: true });
  await hosQuery('UPDATE opitemrece SET drugusage=?, sp_use=? WHERE hos_guid=?', [text(req.body.drugusage, 100), text(req.body.spUse, 255), guid]);
  res.json({ ok: true });
}));
app.get('/api/youtube', asyncRoute(async (_req, res) => {
  if (demoMode) return res.json({ videoId: '9scnDD8-1T4', demo: true });
  const rows = await appQuery('SELECT video_id FROM rx_youtube_video LIMIT 1');
  res.json({ videoId: rows[0]?.video_id || '9scnDD8-1T4' });
}));

app.get('/vendor/jsqr.js', (_req, res, next) => {
  res.sendFile(path.join(__dirname, 'node_modules', 'jsqr', 'dist', 'jsQR.js'), error => {
    if (error) next(error);
  });
});
app.get('/vendor/zxing-browser.js', (_req, res, next) => {
  res.sendFile(path.join(__dirname, 'node_modules', '@zxing', 'browser', 'umd', 'zxing-browser.min.js'), error => {
    if (error) next(error);
  });
});
app.use('/frontend', express.static(path.join(__dirname, 'frontend')));
app.use('/home', express.static(path.join(__dirname, 'home')));
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.use((err, _req, res, _next) => {
  const databaseMessage = databaseErrorMessage(err);
  const status = err.status || (databaseMessage ? 503 : 500);
  if (status >= 500) console.error('Request failed:', err.code || 'APPLICATION_ERROR', err.message);
  res.status(status).json({
    error: databaseMessage
      || (status === 503 ? 'ยังไม่ได้ตั้งค่าการเชื่อมต่อฐานข้อมูล' : status >= 500 ? 'เกิดข้อผิดพลาดในการทำรายการ' : err.message),
  });
});

async function startServer() {
  if (!demoMode && appPool) {
    const schemaSql = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
    const initialization = await initializeAppDatabaseSafely(appPool, schemaSql, {
      username: process.env.ADMIN_USER,
      password: process.env.ADMIN_PASSWORD,
      fullName: process.env.ADMIN_FULL_NAME,
    });
    if (initialization.initialized) {
      const { result } = initialization;
      console.log(`[database] Application schema ready (${result.tableCount} tables).`);
      if (result.adminStatus === 'created') {
        console.log('[database] Initial administrator account created from configured environment values.');
      } else if (result.adminStatus === 'not-configured') {
        console.warn('[database] No active administrator found; configure ADMIN_USER and ADMIN_PASSWORD or run the documented seed command.');
      }
    }
  }

  app.listen(port, () => console.log(`ONAKAE JavaScript app listening on http://localhost:${port}${demoMode ? ' (DEMO MODE - no database connections or writes)' : ''}`));
}

await startServer();
