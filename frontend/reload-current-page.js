export function reloadCurrentPage(locationObj, button) {
  if (button.disabled) return false;
  button.disabled = true;
  locationObj.reload();
  return true;
}

export function bindPageReloadButton(button, locationObj) {
  button.addEventListener('click', () => reloadCurrentPage(locationObj, button));
}
