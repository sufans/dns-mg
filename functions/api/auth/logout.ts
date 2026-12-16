import { requireAuth } from '../../_shared/auth';
import { clearCookie, CSRF_COOKIE, SESSION_COOKIE_HOST, SESSION_COOKIE_INSECURE } from '../../_shared/cookies';
import { jsonResponse } from '../../_shared/response';
import { logOperation } from '../../_shared/logger';
import type { Env } from '../../_shared/types';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await requireAuth(request, env);
  const user = auth instanceof Response ? null : auth;
  if (!(auth instanceof Response)) await logOperation(env, request, user, { action: 'auth.logout', success: true });
  const headers = new Headers();
  const secure = new URL(request.url).protocol === 'https:';
  // Clear both names on HTTPS. A stale plain cookie must not survive the
  // hardened cookie being removed, otherwise readSessionToken would revive it.
  if (secure) headers.append('Set-Cookie', clearCookie(SESSION_COOKIE_HOST, true));
  headers.append('Set-Cookie', clearCookie(SESSION_COOKIE_INSECURE, secure));
  headers.append('Set-Cookie', clearCookie(CSRF_COOKIE, secure));
  return jsonResponse({ ok: true }, { headers });
};
