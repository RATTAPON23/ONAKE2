export async function listAdminUsers(request) {
  const result = await request('/api/admin/users');
  return result.users;
}

export async function createAdminUser(request, user) {
  return request('/api/admin/users', {
    method: 'POST',
    body: JSON.stringify(user)
  });
}

export async function updateAdminUser(request, id, changes) {
  return request(`/api/admin/users/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(changes)
  });
}
