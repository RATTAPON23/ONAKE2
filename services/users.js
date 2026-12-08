import { hashPassword } from '../lib/password.js';

function requirePool(pool) {
  if (!pool) {
    throw Object.assign(new Error('ฐานข้อมูลแอปยังไม่ได้ตั้งค่า'), { status: 503 });
  }
}

function mapUsersTableError(error) {
  if (error?.code === 'ER_NO_SUCH_TABLE') {
    return Object.assign(new Error('ยังไม่ได้ติดตั้ง migration ตาราง users'), { status: 503 });
  }
  return error;
}

function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    role: row.role,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export async function findUserByUsername(pool, username) {
  requirePool(pool);
  try {
    const [rows] = await pool.execute(
      'SELECT id, username, password_hash, full_name, role, is_active FROM users WHERE username = ? LIMIT 1',
      [username]
    );
    return rows[0] || null;
  } catch (error) {
    throw mapUsersTableError(error);
  }
}

export async function listUsers(pool) {
  requirePool(pool);
  try {
    const [rows] = await pool.execute(
      'SELECT id, username, full_name, role, is_active, created_at, updated_at FROM users ORDER BY username'
    );
    return rows.map(publicUser);
  } catch (error) {
    throw mapUsersTableError(error);
  }
}

export async function createUser(pool, input) {
  requirePool(pool);
  const passwordHash = await hashPassword(input.password);
  try {
    const [result] = await pool.execute(
      'INSERT INTO users (username, password_hash, full_name, role, is_active) VALUES (?, ?, ?, ?, 1)',
      [input.username, passwordHash, input.fullName, input.role]
    );
    return result.insertId;
  } catch (error) {
    throw mapUsersTableError(error);
  }
}

export async function updateUser(pool, userId, actorId, changes) {
  requirePool(pool);

  const passwordHash = changes.password ? await hashPassword(changes.password) : null;
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      'SELECT id, username, full_name, role, is_active, created_at, updated_at FROM users WHERE id = ? FOR UPDATE',
      [userId]
    );
    const current = rows[0];
    if (!current) {
      await connection.rollback();
      return null;
    }

    const nextRole = changes.role ?? current.role;
    const nextActive = changes.isActive ?? Boolean(current.is_active);
    const changesOwnAccess = Number(actorId) === Number(userId)
      && (nextRole !== current.role || !nextActive);
    if (changesOwnAccess) {
      throw Object.assign(new Error('ไม่สามารถเปลี่ยนหรือลดสิทธิ์บัญชีที่กำลังใช้งานได้'), { status: 409 });
    }

    if (current.role === 'admin' && current.is_active && (nextRole !== 'admin' || !nextActive)) {
      const [activeAdmins] = await connection.execute(
        "SELECT id FROM users WHERE role = 'admin' AND is_active = 1 FOR UPDATE"
      );
      if (activeAdmins.length <= 1) {
        throw Object.assign(new Error('ต้องมีบัญชี admin ที่เปิดใช้งานอย่างน้อยหนึ่งบัญชี'), { status: 409 });
      }
    }

    const fields = [];
    const values = [];
    if (changes.fullName !== undefined) {
      fields.push('full_name = ?');
      values.push(changes.fullName);
    }
    if (changes.role !== undefined) {
      fields.push('role = ?');
      values.push(changes.role);
    }
    if (changes.isActive !== undefined) {
      fields.push('is_active = ?');
      values.push(changes.isActive ? 1 : 0);
    }
    if (passwordHash) {
      fields.push('password_hash = ?');
      values.push(passwordHash);
    }

    if (!fields.length) {
      await connection.rollback();
      throw Object.assign(new Error('ไม่มีข้อมูลสำหรับปรับปรุง'), { status: 400 });
    }

    values.push(userId);
    await connection.execute(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, values);
    const [updatedRows] = await connection.execute(
      'SELECT id, username, full_name, role, is_active, created_at, updated_at FROM users WHERE id = ?',
      [userId]
    );
    await connection.commit();
    return publicUser(updatedRows[0]);
  } catch (error) {
    await connection.rollback();
    throw mapUsersTableError(error);
  } finally {
    connection.release();
  }
}
