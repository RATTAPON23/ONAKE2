export function updateNavbar(page, label) {
  document.querySelectorAll('.nav-link[data-page]').forEach((link) => {
    const active = link.dataset.page === page;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });

  const breadcrumb = document.querySelector('#pageCrumb');
  if (breadcrumb) breadcrumb.textContent = label;
}
