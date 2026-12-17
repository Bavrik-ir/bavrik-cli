/** The server explains most failures in `message`; control characters never reach the terminal. */
async function reason(response) {
  try {
    const { message } = await response.json();
    return typeof message === 'string' ? ' ' + message.replace(/[\x00-\x1f\x7f-\x9f]/g, ' ').slice(0, 300) : '';
  } catch {
    return '';
  }
}

/** @param {string} origin @param {string} [token] */
export function client(origin, token) {
  /** @param {string} path @param {{method?: string, body?: object, timeout?: number, raw?: boolean}} [options] */
  return async (path, { method = 'GET', body, timeout = 30_000, raw = false } = {}) => {
    const headers = { Accept: 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body) headers['Content-Type'] = 'application/json';
    const response = await fetch(origin + path, {
      method, headers, body: body && JSON.stringify(body),
      redirect: 'error', signal: AbortSignal.timeout(timeout),
    });
    if (!response.ok) {
      throw new Error(method + ' ' + path + ' returned HTTP ' + response.status +
        (response.status === 401 ? '. Check your API token.' : '.') + await reason(response));
    }
    return raw ? response : response.json();
  };
}

/** @param {string} value */
export function segment(value) {
  if (value === '.' || value === '..') throw new Error('Invalid identifier.');
  return encodeURIComponent(value);
}
