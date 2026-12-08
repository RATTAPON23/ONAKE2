export function createRequestDeduplicator({
  cooldownMs = 3000,
  maxEntries = 512,
  now = () => Date.now(),
} = {}) {
  const entries = new Map();

  function prune(currentTime) {
    for (const [key, entry] of entries) {
      if (!entry.promise && currentTime - entry.completedAt >= cooldownMs) {
        entries.delete(key);
      }
    }

    while (entries.size > maxEntries) {
      const completedEntry = [...entries].find(([, entry]) => !entry.promise);
      if (!completedEntry) break;
      entries.delete(completedEntry[0]);
    }
  }

  return Object.freeze({
    async run(key, operation) {
      const normalizedKey = String(key);
      const currentTime = now();
      prune(currentTime);
      const previous = entries.get(normalizedKey);
      if (previous) {
        if (previous.promise) {
          return { value: await previous.promise, duplicate: true };
        }
        if (currentTime - previous.completedAt < cooldownMs) {
          return { value: previous.value, duplicate: true };
        }
      }

      const entry = { promise: null, value: undefined, completedAt: 0 };
      const promise = Promise.resolve().then(operation);
      entry.promise = promise;
      entries.set(normalizedKey, entry);
      try {
        entry.value = await promise;
        entry.completedAt = now();
        entry.promise = null;
        prune(entry.completedAt);
        return { value: entry.value, duplicate: false };
      } catch (error) {
        if (entries.get(normalizedKey) === entry) entries.delete(normalizedKey);
        throw error;
      }
    },
  });
}
