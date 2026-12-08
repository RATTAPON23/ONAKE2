export async function request(url, options = {}, onUnauthorized = () => {}) {
  const response = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers
    }
  });
  const contentType = response.headers.get('content-type') || '';
  const result = contentType.includes('application/json')
    ? await response.json()
    : await response.text();

  if (response.status === 401 && !url.endsWith('/auth/login') && !url.endsWith('/auth/app-login')) {
    onUnauthorized();
  }
  if (!response.ok) throw new Error(result?.error || 'ทำรายการไม่สำเร็จ');
  return result;
}
