import { allowedUpstreamHosts } from '../../shared/platform-registry';
import { ApiError } from './errors';

export class UpstreamError extends ApiError {
  constructor(
    message: string,
    status: number,
    code = 'upstream_error',
    retryAfter?: number
  ) {
    // Upstream 401/403 means the stored credential is invalid. It must not be
    // passed through as a panel-session 401, or the browser would sign out.
    super(message, status === 401 || status === 403 ? 502 : status, code, retryAfter);
    this.name = 'UpstreamError';
  }
}

// Hosts come from the single platform registry. Together with the hard-coded
// BASE constants in each adapter, this blocks SSRF to internal or arbitrary hosts.
const ALLOWED_UPSTREAM_HOSTS = new Set(allowedUpstreamHosts());

function assertAllowedHost(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new UpstreamError(`无效的请求地址: ${url}`, 502, 'invalid_url');
  }
  const host = parsed.hostname.toLowerCase();
  if (parsed.protocol !== 'https:') {
    throw new UpstreamError(`上游请求必须使用 HTTPS: ${host}`, 502, 'insecure_upstream_url');
  }
  if (!ALLOWED_UPSTREAM_HOSTS.has(host)) {
    throw new UpstreamError(`请求目标不在允许列表: ${host}`, 502, 'disallowed_host');
  }
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const REQUEST_TIMEOUT_MS = 12_000;

export async function fetchJsonWithRetry<T>(url: string, init: RequestInit, retries = 2): Promise<T> {
  assertAllowedHost(url);
  let attempt = 0;
  while (true) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetch(url, {
        ...init,
        redirect: init.redirect ?? 'manual',
        cache: init.cache ?? 'no-store',
        signal: controller.signal
      });
    } catch (error) {
      if (attempt < retries) {
        await sleep(Math.min(250 * 2 ** attempt, 1500));
        attempt += 1;
        continue;
      }
      const timedOut = controller.signal.aborted;
      throw new UpstreamError(
        timedOut ? '上游请求超时' : (error instanceof Error ? error.message : '上游网络请求失败'),
        timedOut ? 504 : 502,
        timedOut ? 'upstream_timeout' : 'upstream_network_error'
      );
    } finally {
      clearTimeout(timeout);
    }
    if (response.status >= 300 && response.status < 400) {
      throw new UpstreamError('上游返回重定向，已拒绝跟随', 502, 'upstream_redirect');
    }
    const retryAfterHeader = response.headers.get('Retry-After');
    const retryAfter = retryAfterHeader ? Number(retryAfterHeader) : undefined;
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    if (response.ok) return payload as T;
    if ((response.status === 429 || response.status >= 500) && attempt < retries) {
      const wait = retryAfter ? retryAfter * 1000 : Math.min(250 * 2 ** attempt, 1500);
      await sleep(wait);
      attempt += 1;
      continue;
    }
    const message = typeof payload === 'object' && payload && 'message' in payload ? String((payload as { message?: string }).message) : `HTTP ${response.status}`;
    throw new UpstreamError(message, response.status, undefined, retryAfter);
  }
}
