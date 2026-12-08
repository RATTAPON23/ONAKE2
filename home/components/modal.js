export function createModal({ element, body = document.body }) {
  return {
    open() {
      element.classList.remove('hidden');
      body.classList.add('modal-open');
    },
    close() {
      element.classList.add('hidden');
      body.classList.remove('modal-open');
    }
  };
}
