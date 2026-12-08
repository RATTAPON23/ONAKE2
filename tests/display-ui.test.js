import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const displayHtml = await readFile(new URL('../public/display.html', import.meta.url), 'utf8');
const loginHtml = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');

test('keeps the TV display free of a manual audio-unlock button', () => {
  assert.doesNotMatch(displayHtml, /displayAudioUnlock|display-audio-unlock/);
});

test('does not ask staff to enter a service point on the login screen', () => {
  const loginForm = loginHtml.match(/<form id="loginForm"[\s\S]*?<\/form>/)?.[0] || '';
  assert.notEqual(loginForm, '');
  assert.doesNotMatch(loginForm, /name="channel"/);
});
