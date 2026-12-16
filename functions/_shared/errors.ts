import { ZodError } from 'zod';
import { errorResponse } from './response';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
    public readonly retryAfterSeconds?: number
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export class RateLimitedError extends ApiError {
  constructor(retryAfterSeconds: number) {
    super(`平台账号限流中，请在 ${retryAfterSeconds} 秒后重试`, 429, 'platform_rate_limited', retryAfterSeconds);
    this.name = 'RateLimitedError';
  }
}

export function mapErrorToResponse(error: unknown): Response {
  if (error instanceof Response) return error;
  if (error instanceof ApiError) {
    const headers: HeadersInit = {};
    if (error.retryAfterSeconds) headers['Retry-After'] = String(Math.max(1, Math.ceil(error.retryAfterSeconds)));
    return errorResponse(error.message, error.status, error.code, headers);
  }
  if (error instanceof ZodError) {
    return errorResponse(`请求参数校验失败: ${error.issues.map((issue) => issue.message).join('; ')}`, 400, 'validation_error');
  }
  if (error instanceof SyntaxError) {
    return errorResponse('请求体不是合法的 JSON', 400, 'invalid_json');
  }
  console.error('[api] unhandled request error', error);
  return errorResponse('服务器内部错误', 500, 'internal_error');
}
