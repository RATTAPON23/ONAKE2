import { Router } from 'express';
import { isValidPassword, verifyPassword } from '../lib/password.js';
import { findUserByUsername } from '../services/users.js';

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => (error ? reject(error) : resolve()));
  });
}

export function createAppAuthRouter({ appPool, asyncRoute }) {
  const router = Router();

  router.post('/app-login', asyncRoute(async (req, res) => {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = req.body?.password;
    const channel = String(req.body?.channel ?? '').trim().slice(0, 10) || null;
    if (!/^[A-Za-z0-9._-]{3,100}$/.test(username) || !isValidPassword(password)) {
      return res.status(400).json({ error: 'รูปแบบชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
    }

    const account = await findUserByUsername(appPool, username);
    if (!account || !account.is_active || !(await verifyPassword(password, account.password_hash))) {
      return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
    }

    await regenerateSession(req);
    req.session.user = {
      id: account.id,
      loginname: account.username,
      name: account.full_name,
      role: account.role,
      channel,
      appUser: true
    };
    return res.json({ user: req.session.user });
  }));

  return router;
}
