import 'dotenv/config';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import session from 'express-session';
import helmet from 'helmet';
import mysql from 'mysql2/promise';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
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
const appPool = !demoMode && hasAppDbConfig ? mysql.createPool({
  host: process.env.APP_DB_HOST,
  port: Number(process.env.APP_DB_PORT || 3306),
  user: process.env.APP_DB_USER,
  password: process.env.APP_DB_PASSWORD,
  database: process.env.APP_DB_NAME || 'onakae_app',
  charset: 'utf8mb4',
  waitForConnections: true,
  connectionLimit: Number(process.env.APP_DB_CONNECTION_LIMIT || 5),
  queueLimit: 0,
  dateStrings: true,
  timezone: '+07:00'
}) : null;

app.disable('x-powered-by');
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: { directives: {
  defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
  fontSrc: ["'self'", 'https://fonts.gstatic.com'], imgSrc: ["'self'", 'data:'], connectSrc: ["'self'"],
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
const requireAuth = (req, res, next) => req.session.user ? next() : res.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อน' });
const text = (value, max = 255) => String(value ?? '').trim().slice(0, max);
const clientHost = () => os.hostname();
const bangkokDate = () => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const part = Object.fromEntries(parts.map((item) => [item.type, item.value]));
  return `${part.year}-${part.month}-${part.day}`;
};
const demoPeople = [
  { vn: 'DEMO-V001', hn: 'DEMO001', oqueue: 'D001', vstdate: bangkokDate(), vsttime: '09:00:00', patientName: 'ผู้ป่วยทดสอบ หนึ่ง', fname: 'ทดสอบ', lname: 'หนึ่ง', pname: 'ผู้ป่วย', drugallergy: '', informtel: 'ข้อมูลทดสอบเท่านั้น' },
  { vn: 'DEMO-V002', hn: 'DEMO002', oqueue: 'D002', vstdate: bangkokDate(), vsttime: '09:10:00', patientName: 'ผู้ป่วยทดสอบ สอง', fname: 'ทดสอบ', lname: 'สอง', pname: 'ผู้ป่วย', drugallergy: 'มีตัวอย่างประวัติแพ้ยา', informtel: 'ข้อมูลทดสอบเท่านั้น' },
  { vn: 'DEMO-V003', hn: 'DEMO003', oqueue: 'D003', vstdate: bangkokDate(), vsttime: '09:20:00', patientName: 'ผู้ป่วยทดสอบ สาม', fname: 'ทดสอบ', lname: 'สาม', pname: 'ผู้ป่วย', drugallergy: '', informtel: 'ข้อมูลทดสอบเท่านั้น' }
];
const demoIpd = [{ an: 'DEMO-A001', vn: 'DEMO-V101', hn: 'DEMO101', regdate: bangkokDate(), regtime: '08:00:00', ward: 'DEMO', wardName: 'หอผู้ป่วยทดสอบ', patientName: 'ผู้ป่วยในทดสอบ', drugallergy: '', informtel: '' }];
const demoCalls = [];
const demoDispensing = [];
const demoSettings = { pcname: 'DEMO-WORKSTATION', ipaddress: '', chanel: '1', print_server: 'DEMO-PRINTER', ptcall: '1', displayscreen: '1' };
const demoPerson = (hn) => demoPeople.find((person) => person.hn === hn) || (hn === 'DEMO101' ? { hn, vn: 'DEMO-V101', patientName: 'ผู้ป่วยในทดสอบ', fname: 'ผู้ป่วยใน', lname: 'ทดสอบ', pname: '', drugallergy: '', informtel: '' } : null);
const demoCallTime = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date());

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

app.post('/api/auth/login', asyncRoute(async (req, res) => {
  const username = text(req.body.username, 100);
  const password = String(req.body.password ?? '');
  const channel = text(req.body.channel, 10) || null;
  if (!username || !password) return res.status(400).json({ error: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน' });
  if (demoMode) {
    if (username.toLowerCase() !== 'demo' || password !== 'demo') return res.status(401).json({ error: 'โหมดสาธิตใช้ชื่อผู้ใช้ demo และรหัสผ่าน demo' });
    req.session.user = { loginname: 'demo', name: 'ผู้ทดสอบ', channel: channel || '1', demo: true };
    return res.json({ user: req.session.user });
  }
  const rows = await hosQuery(`SELECT loginname, name FROM opduser
    WHERE UPPER(loginname) = UPPER(?) AND passweb = ? LIMIT 1`, [username, crypto.createHash('md5').update(password).digest('hex')]);
  if (!rows.length) return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
  await appQuery(`INSERT INTO rx_call_disp_pcsetchanel (pcname, chanel) VALUES (?, ?)
    ON DUPLICATE KEY UPDATE chanel = VALUES(chanel)`, [clientHost(), channel]);
  req.session.user = { loginname: rows[0].loginname, name: rows[0].name, channel };
  res.json({ user: req.session.user });
}));
app.get('/api/auth/me', (req, res) => res.json({ user: req.session.user || null }));
app.post('/api/auth/logout', (req, res) => req.session.destroy(() => res.json({ ok: true })));

app.get('/api/settings', requireAuth, asyncRoute(async (req, res) => {
  if (demoMode) return res.json({ workstation: demoSettings, printServers: [{ server_name: 'DEMO-PRINTER' }], channels: [{ id: '1', chanel: '1' }] });
  const rows = await appQuery('SELECT pcname, ipaddress, chanel, print_server, ptcall, displayscreen FROM rx_call_disp_pcsetchanel WHERE pcname = ?', [clientHost()]);
  const printServers = await hosQuery("SELECT server_name FROM printserver WHERE print_mode='STICKER' ORDER BY server_name");
  const channels = await appQuery('SELECT id, chanel FROM rx_chanel_call ORDER BY id');
  res.json({ workstation: rows[0] || { pcname: clientHost() }, printServers, channels });
}));
app.put('/api/settings', requireAuth, asyncRoute(async (req, res) => {
  const channel = text(req.body.channel, 10) || null;
  const printServer = text(req.body.printServer, 255) || null;
  const displayscreen = req.body.displayscreen ? '1' : '0';
  if (demoMode) {
    Object.assign(demoSettings, { chanel: channel, print_server: printServer, displayscreen });
    req.session.user.channel = channel;
    return res.json({ ok: true, demo: true });
  }
  await appQuery(`INSERT INTO rx_call_disp_pcsetchanel (pcname, chanel, print_server, displayscreen)
    VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE chanel=VALUES(chanel), print_server=VALUES(print_server), displayscreen=VALUES(displayscreen)`,
  [clientHost(), channel, printServer, displayscreen]);
  req.session.user.channel = channel;
  res.json({ ok: true });
}));

app.get('/api/queue/opd', requireAuth, asyncRoute(async (_req, res) => {
  if (demoMode) return res.json(demoPeople.map(({ drugallergy, ...row }) => ({ ...row, drugallergy })));
  const rows = await hosQuery(`SELECT o.vn, o.hn, o.oqueue, o.vstdate, o.vsttime, o.cur_dep, o.pttype,
      TRIM(CONCAT(COALESCE(p.pname,''),COALESCE(p.fname,''),' ',COALESCE(p.lname,''))) AS patientName,
      p.drugallergy, p.informtel
    FROM ovst o JOIN patient p ON p.hn=o.hn
    WHERE o.vstdate=CURDATE()
    ORDER BY o.oqueue ASC LIMIT 300`);
  res.json(rows);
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
  res.json(rows[0] || null);
}));
app.post('/api/calls', requireAuth, asyncRoute(async (req, res) => {
  const data = req.body;
  const hn = text(data.hn, 100);
  if (!hn) return res.status(400).json({ error: 'กรุณาระบุ HN' });
  if (demoMode) {
    if (!demoPerson(hn)) return res.status(404).json({ error: 'เรียกได้เฉพาะผู้ป่วยตัวอย่างในโหมดสาธิต' });
    const call = { hn, vn: text(data.vn, 100), calltime: demoCallTime(), ptname_call: text(data.patientName, 255),
      ptname_tv_display: text(data.displayName, 255), call_chanel: text(data.channel, 10), call1: '0' };
    const prior = demoCalls.findIndex((item) => item.hn === hn);
    if (prior >= 0) demoCalls.splice(prior, 1);
    demoCalls.unshift(call);
    return res.json({ ok: true, demo: true });
  }
  await appQuery(`INSERT INTO rx_call_ptname (hn, vn, calltime, ptname_call, ptname_tv_display, call_chanel, call1)
    VALUES (?, ?, NOW(), ?, ?, ?, '0') ON DUPLICATE KEY UPDATE vn=VALUES(vn), calltime=NOW(),
      ptname_call=VALUES(ptname_call), ptname_tv_display=VALUES(ptname_tv_display), call_chanel=VALUES(call_chanel), call1='0'`,
  [hn, text(data.vn, 100), text(data.patientName, 255), text(data.displayName, 255), text(data.channel, 10)]);
  await appQuery(`INSERT INTO rx_tv_display (hn, ptname, calltime, chanel) VALUES (?, ?, CURTIME(), ?)
    ON DUPLICATE KEY UPDATE ptname=VALUES(ptname), calltime=CURTIME(), chanel=VALUES(chanel)`,
  [hn, text(data.displayName, 255), text(data.channel, 10)]);
  res.json({ ok: true });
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
app.get('/api/display', asyncRoute(async (_req, res) => {
  if (demoMode) return res.json(demoCalls.map((call) => ({ patientName: call.ptname_tv_display, calltime: call.calltime, channel: call.call_chanel })));
  const rows = await appQuery('SELECT ptname AS patientName, calltime, chanel AS channel FROM rx_tv_display ORDER BY calltime DESC LIMIT 100');
  res.json(rows);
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

app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  if (status >= 500) console.error('Request failed:', err.message);
  res.status(status).json({ error: status === 503 ? 'ยังไม่ได้ตั้งค่าการเชื่อมต่อฐานข้อมูล' : status >= 500 ? 'เกิดข้อผิดพลาดในการทำรายการ' : err.message });
});

app.listen(port, () => console.log(`ONAKAE JavaScript app listening on http://localhost:${port}${demoMode ? ' (DEMO MODE - no database connections or writes)' : ''}`));
