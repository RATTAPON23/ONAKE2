export function updateRoleNavigation(user) {
  document.querySelectorAll('.nav-link[data-role="admin"]').forEach((link) => {
    link.classList.toggle('hidden', user?.role !== 'admin');
  });
}
