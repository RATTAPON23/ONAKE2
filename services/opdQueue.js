import { addQueueStatuses, QUEUE_STATUSES } from './queueWorkflow.js';
import { normalizePatientName } from './nameMasker.js';

function normalizeOpdPerson(person) {
  return { ...person, patientName: normalizePatientName(person.patientName) };
}

export async function loadOpdQueue({
  demoMode,
  demoPeople = [],
  demoQueueStatuses = new Map(),
  demoCalls = [],
  hosQuery,
  appQuery,
}) {
  if (demoMode) {
    return demoPeople.map(person => ({
      ...normalizeOpdPerson(person),
      queueStatus: demoQueueStatuses.get(person.vn)
        || (demoCalls.some(call => call.vn === person.vn) ? QUEUE_STATUSES.CALLED : QUEUE_STATUSES.WAITING),
    }));
  }

  const rows = await hosQuery(`SELECT o.vn, o.hn, o.oqueue, o.vstdate, o.vsttime, o.cur_dep, o.pttype,
      TRIM(CONCAT(COALESCE(p.pname,''),COALESCE(p.fname,''),' ',COALESCE(p.lname,''))) AS patientName,
      p.drugallergy, p.informtel
    FROM ovst o JOIN patient p ON p.hn=o.hn
    WHERE o.vstdate=CURDATE()
    ORDER BY o.oqueue ASC LIMIT 300`);
  if (!rows.length) return [];

  const visitNumbers = [...new Set(rows.map(row => String(row.vn ?? '').trim().slice(0, 100)).filter(Boolean))];
  if (!visitNumbers.length) return rows.map(row => ({
    ...normalizeOpdPerson(row),
    queueStatus: QUEUE_STATUSES.WAITING,
  }));

  const placeholders = visitNumbers.map(() => '?').join(', ');
  const [workflowRows, activeCalls] = await Promise.all([
    appQuery(`SELECT vn, status FROM rx_queue_workflow WHERE queue_date=CURDATE() AND vn IN (${placeholders})`, visitNumbers),
    appQuery(`SELECT vn FROM rx_call_ptname WHERE calltime>=CURDATE() AND calltime<DATE_ADD(CURDATE(), INTERVAL 1 DAY)
      AND vn IN (${placeholders})`, visitNumbers),
  ]);
  return addQueueStatuses(rows.map(normalizeOpdPerson), workflowRows, activeCalls);
}
