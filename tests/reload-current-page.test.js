import assert from 'node:assert/strict';
import test from 'node:test';
import { bindPageReloadButton } from '../frontend/reload-current-page.js';

test('refresh button reloads the full page once and preserves browser storage', () => {
  let clickHandler;
  const button = {
    disabled: false,
    addEventListener(eventName, handler) {
      assert.equal(eventName, 'click');
      clickHandler = handler;
    },
    click() {
      clickHandler();
    },
  };
  const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const originalSessionStorage = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  const localValues = new Map([
    ['session', 'signed-in'],
    ['channel', '3'],
    ['font-size', 'large'],
    ['sidebar', 'collapsed'],
  ]);
  const sessionValues = new Map([['session-id', 'active']]);
  let clearCount = 0;
  const makeStorage = values => ({
    getItem(key) {
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      values.set(key, value);
    },
    clear() {
      clearCount += 1;
      values.clear();
    },
  });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: makeStorage(localValues) });
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: makeStorage(sessionValues) });
  const previousLocalValues = new Map(localValues);
  const previousSessionValues = new Map(sessionValues);
  let reloadCount = 0;
  try {
    bindPageReloadButton(button, {
      reload() {
        reloadCount += 1;
      },
    });

    button.click();
    button.click();

    assert.equal(reloadCount, 1);
    assert.equal(button.disabled, true);
    assert.equal(clearCount, 0);
    assert.deepEqual(localValues, previousLocalValues);
    assert.deepEqual(sessionValues, previousSessionValues);
  } finally {
    if (originalLocalStorage) Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
    else delete globalThis.localStorage;
    if (originalSessionStorage) Object.defineProperty(globalThis, 'sessionStorage', originalSessionStorage);
    else delete globalThis.sessionStorage;
  }
});
