import { createHash } from 'node:crypto';
import { maskPatientData } from './nameMasker.js';

export function createAnnouncementId(now = Date.now(), random = Math.random) {
  return `${now}-${random()}`;
}

export function createQueueAnnouncementId(call) {
  const identity = [
    String(call.lastCalledAt || call.calltime || '').trim(),
    String(call.queueNumber || '').trim(),
    String(call.channel || '').trim(),
    String(call.callRevision ?? '').trim(),
  ].join('\0');
  return createHash('sha256').update(identity).digest('base64url');
}

export function createDisplayAnnouncement(call) {
  const safeCall = maskPatientData(call);
  const calledAt = safeCall.calledAt || safeCall.lastCalledAt || safeCall.calltime || '';
  const lastCalledAt = safeCall.lastCalledAt || calledAt;
  const announcementIdIsServerIssued = typeof safeCall.announcementIdIsServerIssued === 'boolean'
    ? safeCall.announcementIdIsServerIssued
    : Boolean(safeCall.announcementId);
  const announcementId = safeCall.announcementId || [
    lastCalledAt,
    safeCall.queueNumber || '',
    safeCall.channel || '',
    safeCall.callRevision ?? '',
  ].join('|');

  return {
    ...safeCall,
    lastCalledAt,
    calledAt,
    announcementId,
    announcementIdIsServerIssued,
  };
}

export function formatDisplayEvent(announcement) {
  const eventId = Buffer.from(announcement.announcementId).toString('base64url');
  return `id: ${eventId}\nevent: queue-announcement\ndata: ${JSON.stringify(announcement)}\n\n`;
}
