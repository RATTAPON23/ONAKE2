export function createPlaybackDedupe() {
  const inFlightSignatures = new Set();
  const inFlightAnnouncementIds = new Set();
  const completedSignatures = new Set();
  const completedAnnouncementIds = new Set();
  const inFlightFallbackQueueKeys = new Map();
  const announcedQueueKeys = new Set();
  let lastCompletedSignature = null;
  let lastAnnouncedId = null;
  let lastAnnouncedKey = null;

  function releaseFallbackQueueKey(signature) {
    for (const [queueKey, owner] of inFlightFallbackQueueKeys) {
      if (owner === signature) inFlightFallbackQueueKeys.delete(queueKey);
    }
  }

  return Object.freeze({
    completedSignatures,
    completedAnnouncementIds,
    inFlightSignatures,
    inFlightAnnouncementIds,
    announcedQueueKeys,
    tryBegin(signature, announcementId = '', { queueKey = '', serverIssuedId = false } = {}) {
      const id = String(announcementId ?? '');
      if (inFlightSignatures.has(signature)
        || completedSignatures.has(signature)
        || (id && (inFlightAnnouncementIds.has(id) || completedAnnouncementIds.has(id)))) return false;
      if (!serverIssuedId && queueKey
        && (announcedQueueKeys.has(queueKey) || inFlightFallbackQueueKeys.has(queueKey))) return false;
      inFlightSignatures.add(signature);
      if (id) inFlightAnnouncementIds.add(id);
      if (!serverIssuedId && queueKey) inFlightFallbackQueueKeys.set(queueKey, signature);
      return true;
    },
    complete(signature, announcementId = '', { queueKey = '', serverIssuedId = false } = {}) {
      inFlightSignatures.delete(signature);
      if (announcementId) inFlightAnnouncementIds.delete(String(announcementId));
      releaseFallbackQueueKey(signature);
      completedSignatures.add(signature);
      if (announcementId) completedAnnouncementIds.add(String(announcementId));
      if (queueKey) {
        announcedQueueKeys.add(queueKey);
        lastAnnouncedKey = queueKey;
      }
      if (serverIssuedId && announcementId) lastAnnouncedId = String(announcementId);
      lastCompletedSignature = signature;
    },
    fail(signature, announcementId = '') {
      inFlightSignatures.delete(signature);
      if (announcementId) inFlightAnnouncementIds.delete(String(announcementId));
      releaseFallbackQueueKey(signature);
      completedSignatures.delete(signature);
    },
    isCompleted(signature) {
      return completedSignatures.has(signature);
    },
    getLastCompletedSignature() {
      return lastCompletedSignature;
    },
    getLastAnnouncedId() {
      return lastAnnouncedId;
    },
    getLastAnnouncedKey() {
      return lastAnnouncedKey;
    },
  });
}
