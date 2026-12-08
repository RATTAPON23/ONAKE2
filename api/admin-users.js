import { Router } from 'express';
import { createUser, listUsers, updateUser } from '../services/users.js';

const validRole = (role) => role === 'admin' || role === 'staff';

function parseUserId(value) {
  const userId = Number(value);
  return Number.isSafeInteger(userId) && userId > 0 ? userId : null;
}

export function createAdminUsersRouter({ appPool, asyncRoute, requireRole }) {
  const router = Router();
  const requireAdmin = requireRole('admin');

  router.get('/', requireAdmin, asyncRoute(async (_req, res) => {
    res.json({ users: await listUsers(appPool) });
  }));

  router.post('/', requireAdmin, asyncRoute(async (req, res) => {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const { password, role } = req.body || {};
    if (!/^[A-Za-z0-9._-]{3,100}$/.test(username)) {
      return res.status(400).json({ error: 'ชื่อผู้ใช้ต้องมี 3-100 ตัว และใช้ a-z, 0-9, จุด, ขีดกลาง หรือขีดล่าง' });
    }
    if (!fullName || fullName.length > 255) {
      return res.status(400).json({ error: 'กรุณาระบุชื่อ-นามสกุลไม่เกิน 255 ตัวอักษร' });
    }
    if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
      return res.status(400).json({ error: 'รหัสผ่านต้องมีความยาว 12-128 ตัวอักษร' });
    }
    if (!validRole(role)) {
      return res.status(400).json({ error: 'role ต้องเป็น admin หรือ staff' });
    }

    try {
      const id = await createUser(appPool, { username, fullName, password, role });
      return res.status(201).json({ user: { id, username, fullName, role, isActive: true } });
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ error: 'ชื่อผู้ใช้นี้มีอยู่แล้ว' });
      }
      throw error;
    }
  }));

  router.patch('/:id', requireAdmin, asyncRoute(async (req, res) => {
    const userId = parseUserId(req.params.id);
    if (!userId) return res.status(400).json({ error: 'รหัสผู้ใช้ไม่ถูกต้อง' });

    const body = req.body || {};
    const changes = {};
    if (body.fullName !== undefined) {
      if (typeof body.fullName !== 'string' || !body.fullName.trim() || body.fullName.trim().length > 255) {
        return res.status(400).json({ error: 'ชื่อ-นามสกุลต้องมีค่าและไม่เกิน 255 ตัวอักษร' });
      }
      changes.fullName = body.fullName.trim();
    }
    if (body.role !== undefined) {
      if (!validRole(body.role)) return res.status(400).json({ error: 'role ต้องเป็น admin หรือ staff' });
      changes.role = body.role;
    }
    if (body.isActive !== undefined) {
      if (typeof body.isActive !== 'boolean') return res.status(400).json({ error: 'isActive ต้องเป็น boolean' });
      changes.isActive = body.isActive;
    }
    if (body.password !== undefined) {
      if (typeof body.password !== 'string' || body.password.length < 12 || body.password.length > 128) {
        return res.status(400).json({ error: 'รหัสผ่านต้องมีความยาว 12-128 ตัวอักษร' });
      }
      changes.password = body.password;
    }

    const user = await updateUser(appPool, userId, req.session.user.id, changes);
    if (!user) return res.status(404).json({ error: 'ไม่พบบัญชีผู้ใช้' });
    return res.json({ user });
  }));

  return router;
}
