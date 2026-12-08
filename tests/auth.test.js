import test from 'node:test';
import assert from 'node:assert/strict';
import { requireAuth, requireRole } from '../lib/auth.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { canAccessPage } from '../frontend/config/roles.js';

test('password hashes verify without storing the original password', async () => {
  const password = 'correct horse battery staple';
  const hash = await hashPassword(password);

  assert.match(hash, /^scrypt\$16384\$8\$1\$/);
  assert.notEqual(hash, password);
  assert.equal(await verifyPassword(password, hash), true);
  assert.equal(await verifyPassword('incorrect password', hash), false);
  assert.equal(await verifyPassword(password, 'invalid-hash'), false);
});

test('password hashes reject passwords outside the supported length', async () => {
  await assert.rejects(hashPassword('short'), /12-128/);
  await assert.rejects(hashPassword('x'.repeat(129)), /12-128/);
});

test('role guard distinguishes unauthenticated, forbidden, and permitted users', () => {
  const guard = requireRole('admin');
  const response = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
  let continued = false;
  const next = () => { continued = true; };

  guard({ session: {} }, response, next);
  assert.equal(response.statusCode, 401);
  assert.equal(continued, false);

  guard({ session: { user: { role: 'staff' } } }, response, next);
  assert.equal(response.statusCode, 403);
  assert.equal(continued, false);

  guard({ session: { user: { role: 'admin' } } }, response, next);
  assert.equal(continued, true);
});

test('page access keeps settings and user management admin-only', () => {
  assert.equal(canAccessPage('admin', 'settings'), true);
  assert.equal(canAccessPage('staff', 'settings'), false);
  assert.equal(canAccessPage('admin', 'admin-users'), true);
  assert.equal(canAccessPage('staff', 'admin-users'), false);
  assert.equal(canAccessPage('staff', 'opd'), true);
});

test('authentication middleware requires an existing session user', () => {
  const response = {
    statusCode: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json() {
      return this;
    }
  };
  let continued = false;

  requireAuth({ session: null }, response, () => { continued = true; });
  assert.equal(response.statusCode, 401);
  assert.equal(continued, false);

  requireAuth({ session: { user: { role: 'staff' } } }, response, () => { continued = true; });
  assert.equal(continued, true);
});
