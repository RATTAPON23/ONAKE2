export const ROLES = Object.freeze({
  ADMIN: 'admin',
  STAFF: 'staff'
});

const adminOnlyPages = new Set(['settings', 'admin-users']);

export function isAdmin(user) {
  return user?.role === ROLES.ADMIN;
}

export function canAccessPage(role, page) {
  if (adminOnlyPages.has(page)) return role === ROLES.ADMIN;
  return role === ROLES.ADMIN || role === ROLES.STAFF;
}
