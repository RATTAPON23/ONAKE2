export const QUEUE_CALL_COOLDOWN_MS = 5000;

export function createQueueActionLock({
  cooldownMs = QUEUE_CALL_COOLDOWN_MS,
  schedule = (callback, delay) => globalThis.setTimeout(callback, delay),
  onChange = () => {},
} = {}) {
  let locked = false;
  let generation = 0;

  function release(runGeneration) {
    if (!locked || runGeneration !== generation) return;
    locked = false;
    onChange(false, null);
  }

  return Object.freeze({
    isLocked: () => locked,
    async run(action, button = null) {
      if (locked) return { accepted: false };

      locked = true;
      const runGeneration = ++generation;
      onChange(true, button);
      try {
        const value = await action();
        if (value === false) {
          release(runGeneration);
          return { accepted: true, value };
        }
        schedule(() => release(runGeneration), cooldownMs);
        return { accepted: true, value };
      } catch (error) {
        release(runGeneration);
        throw error;
      }
    },
  });
}
