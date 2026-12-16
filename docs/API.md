# 内部 API 文档

所有 `/api/*` 接口默认返回统一结构：

```json
{
  "ok": true,
  "data": {},
  "error": null,
  "code": null,
  "requestId": "uuid"
}
```

鉴权使用 HttpOnly Cookie：HTTPS 环境为 `__Host-dns_session`，本地 HTTP 开发为 `dns_session`（`__Host-` 前缀要求 Secure，HTTP 下浏览器会直接丢弃）。所有非 GET 请求必须携带 `X-CSRF-Token`，值来自非 HttpOnly Cookie `dns_csrf`。

错误响应同样使用统一结构，`ok=false` 并带上 `code`：

| HTTP | 典型 `code` | 含义 |
|------|-------------|------|
| 400 | `validation_error` / `invalid_json` / `invalid_id` / `invalid_credentials` | 输入、JSON、ID 或凭证格式不合法 |
| 400 | `unsupported_operation` / `unsupported_batch_operation` / `unsupported_record_type` | 当前平台不支持该能力或记录类型 |
| 401 | `unauthorized` | 会话失效，需要重新登录 |
| 403 | `csrf_failed` / `csrf_origin_failed` / `second_verification_failed` | CSRF 或二次密码校验失败 |
| 409 | `group_name_conflict` / `account_name_conflict` | 分组或同平台账号名称重复 |
| 429 | `login_locked` / `platform_rate_limited` | 登录锁定或平台账号配额耗尽；后者带 `Retry-After` |
| 502 | `connection_check_failed` / `upstream_error` | 上游连接或凭证失败，不会被误判为面板会话 401 |
| 500 | `internal_error` | 未预期异常；中间件统一返回 JSON，响应含 `requestId` |

所有请求体都由 Zod 或显式分支校验。未捕获的 `ZodError`、非法 JSON、平台限流和通用内部异常由 `functions/_middleware.ts` 统一转换，接口不再返回 HTML 形式的 500。

## Auth

| Method | Path | 说明 |
| --- | --- | --- |
| POST | `/api/auth/login` | 登录，服务端 bcrypt 校验 |
| GET | `/api/auth/me` | 当前登录状态 |
| POST | `/api/auth/refresh` | 刷新 24 小时 JWT |
| POST | `/api/auth/logout` | 退出登录 |

## API 账号

| Method | Path | 说明 |
| --- | --- | --- |
| GET | `/api/accounts` | 列出账号，凭证脱敏 |
| POST | `/api/accounts` | 添加账号，需二次密码验证 |
| GET | `/api/accounts/:id` | 查看账号 |
| PUT | `/api/accounts/:id` | 更新账号，修改敏感字段需二次验证 |
| DELETE | `/api/accounts/:id` | 删除账号，需二次验证 |
| POST | `/api/accounts/:id/check` | 连接性检测 |
| GET | `/api/accounts/export` | 导出加密账号配置 |
| POST | `/api/accounts/import` | 导入加密账号配置 |

## 分组

| Method | Path | 说明 |
| --- | --- | --- |
| GET | `/api/groups` | 列出分组 |
| POST | `/api/groups` | 新增分组 |
| PUT | `/api/groups/:id` | 更新分组 |
| DELETE | `/api/groups/:id` | 删除分组 |

## 域名

| Method | Path | 说明 |
| --- | --- | --- |
| GET | `/api/domains` | 跨平台聚合域名列表 |
| POST | `/api/domains/refresh` | 清空域名缓存 |
| GET | `/api/domains/export` | 导出 CSV |
| GET | `/api/domains/:accountId/:domainId` | 域名详情与解析记录；DNSNEKO 会自动拉全分页记录 |

`/api/domains` 支持查询参数：`platform`、`groupId`、`keyword`、`status`、`expiresFrom`、`expiresTo`、`refresh=1`。

## 解析记录

| Method | Path | 说明 |
| --- | --- | --- |
| GET | `/api/records/:accountId/:domainId` | 查询解析记录 |
| POST | `/api/records/:accountId/:domainId` | 新增记录 |
| PUT | `/api/records/:accountId/:domainId/:recordId` | 修改记录 |
| DELETE | `/api/records/:accountId/:domainId/:recordId` | 删除记录 |
| POST | `/api/records/:accountId/:domainId/:recordId/status` | 暂停/启用，仅 DNSNEKO 支持；其他平台返回 `400 unsupported_operation` |
| POST | `/api/records/batch` | 批量操作，仅 DNSNEKO 支持官方批量接口 |

记录字段按平台能力生效：GLEAM 不接收自定义主机名和 TTL，只接收记录类型、值与代理开关；批量 TTL/线路/状态操作在能力不匹配时返回 `400 unsupported_operation`。

## 系统

| Method | Path | 说明 |
| --- | --- | --- |
| GET/PUT | `/api/settings` | 系统设置 |
| GET/DELETE | `/api/logs` | 日志查询/过期清理 |
| GET | `/api/backup/export` | 全量加密备份 |
| POST | `/api/backup/import` | 全量恢复，需二次验证 |
| POST | `/api/automation/check-expiry` | 到期检查与邮件提醒 |
