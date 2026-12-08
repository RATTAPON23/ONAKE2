import { escapeHtml } from '../../frontend/lib/dom.js';

export function renderAdminUserRow(user) {
  const activeOptions = [
    `<option value="true"${user.isActive ? ' selected' : ''}>ใช้งาน</option>`,
    `<option value="false"${user.isActive ? '' : ' selected'}>ปิดใช้งาน</option>`
  ].join('');
  const roleOptions = ['admin', 'staff'].map((role) => (
    `<option value="${role}"${user.role === role ? ' selected' : ''}>${role}</option>`
  )).join('');

  return `<tr>
    <td class="mono">${escapeHtml(user.username)}</td>
    <td>
      <label class="sr-only" for="fullName-${escapeHtml(user.id)}">ชื่อ-นามสกุล</label>
      <input form="user-form-${escapeHtml(user.id)}" id="fullName-${escapeHtml(user.id)}" name="fullName" value="${escapeHtml(user.fullName)}" maxlength="255" required>
    </td>
    <td><select form="user-form-${escapeHtml(user.id)}" name="role">${roleOptions}</select></td>
    <td><select form="user-form-${escapeHtml(user.id)}" name="isActive">${activeOptions}</select></td>
    <td><input form="user-form-${escapeHtml(user.id)}" type="password" name="password" minlength="12" maxlength="128" autocomplete="new-password" placeholder="รหัสใหม่ (ถ้าต้องการ)"></td>
    <td><form id="user-form-${escapeHtml(user.id)}" class="admin-user-form" data-user-id="${escapeHtml(user.id)}"></form><button class="button secondary" type="submit" form="user-form-${escapeHtml(user.id)}">บันทึก</button></td>
  </tr>`;
}
