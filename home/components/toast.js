export function createToast(element, duration = 3200) {
  let timer;

  return function toast(message, type = 'success') {
    element.textContent = message;
    element.className = `toast visible ${type}`;
    clearTimeout(timer);
    timer = setTimeout(() => {
      element.className = 'toast';
    }, duration);
  };
}
