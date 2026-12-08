export function initializeLogin({ form, request, onAuthenticated }) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const submit = form.querySelector('button[type="submit"]');
    const errorNode = form.querySelector('#loginError');
    submit.disabled = true;
    errorNode.textContent = '';

    try {
      const values = Object.fromEntries(new FormData(form).entries());
      const loginType = values.loginType;
      delete values.loginType;
      const endpoint = loginType === 'app' ? '/api/auth/app-login' : '/api/auth/login';
      const result = await request(endpoint, {
        method: 'POST',
        body: JSON.stringify(values)
      });
      form.reset();
      onAuthenticated(result.user);
    } catch (error) {
      errorNode.textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  });
}
