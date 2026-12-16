import { secureHeaders } from './_shared/response';
import { mapErrorToResponse } from './_shared/errors';
import type { Env } from './_shared/types';

export const onRequest: PagesFunction<Env> = async (context) => {
  if (context.request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: secureHeaders() });
  }
  let response: Response;
  try {
    response = await context.next();
  } catch (error) {
    response = mapErrorToResponse(error);
  }
  const headers = new Headers(response.headers);
  Object.entries(secureHeaders()).forEach(([key, value]) => headers.set(key, String(value)));
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
};
