import { renderAdminUserRow } from '../../components/adminUserRow.js';
import { createAdminUser, listAdminUsers, updateAdminUser } from '../../../frontend/services/adminUsers.js';
import { escapeHtml, formData } from '../../../frontend/lib/dom.js';

export function initializeAdminUsers({ request, toast }) {
  const createForm = document.querySelector('#adminUserCreateForm');
  const rows = document.querySelector('#adminUsersRows');
  const message = document.querySelector('#adminUsersMessage');

  async function load() {
    rows.innerHTML = '<tr><td colspan="6" class="loading">กำลังโหลดบัญชีผู้ใช้...</td></tr>';
    message.textContent = '';
    try {
      const users = await listAdminUsers(request);
      rows.innerHTML = users.length
        ? users.map(renderAdminUserRow).join('')
        : '<tr><td colspan="6" class="empty-cell">ยังไม่มีบัญชีผู้ใช้</td></tr>';
    } catch (error) {
      rows.innerHTML = `<tr><td colspan="6" class="empty-cell">${escapeHtml(error.message)}</td></tr>`;
    }
  }

  createForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector('button[type="submit"]');
    const values = formData(form);
    submit.disabled = true;
    message.textContent = '';
    try {
      await createAdminUser(request, {
        username: values.username,
        fullName: values.fullName,
        password: values.password,
        role: values.role
      });
      form.reset();
      toast('เพิ่มบัญชีผู้ใช้แล้ว');
      await load();
    } catch (error) {
      message.textContent = error.message;
      message.classList.add('error-text');
    } finally {
      submit.disabled = false;
    }
  });

  rows.addEventListener('submit', async (event) => {
    const form = event.target.closest('.admin-user-form');
    if (!form) return;
    event.preventDefault();
    const submit = event.submitter;
    const values = formData(form);
    const changes = {
      fullName: values.fullName,
      role: values.role,
      isActive: values.isActive === 'true'
    };
    if (values.password) changes.password = values.password;
    submit.disabled = true;
    try {
      await updateAdminUser(request, form.dataset.userId, changes);
      toast('บันทึกบัญชีผู้ใช้แล้ว');
      await load();
    } catch (error) {
      message.textContent = error.message;
      message.classList.add('error-text');
    } finally {
      submit.disabled = false;
    }
  });

  return { load };
}
