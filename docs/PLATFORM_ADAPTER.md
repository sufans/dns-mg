# 新增 DNS 平台开发指南

平台能力的单一事实源是 `shared/platform-registry.ts`。前端凭证表单、平台筛选、记录类型、能力按钮，以及后端 Zod 平台枚举、配置构造、适配器工厂和 SSRF 主机白名单，都从该注册表读取。

## 一次接线清单

1. 在 `shared/platform-registry.ts` 的 `PLATFORM_IDS` 增加平台 ID，并在 `PLATFORMS` 增加 descriptor。
2. 在 `functions/_shared/platforms/<platform>.ts` 实现 `DNSPlatformAdapter`，只把上游响应转换为 `UnifiedDomain` / `UnifiedRecord`。
3. 在 `functions/_shared/platforms/factory.ts` 的 `ADAPTER_FACTORIES` 增加一项。
4. 增加适配器契约测试和注册表测试；若新增主机、记录类型或能力，必须有对应断言。
5. 更新 `docs/API.md` 的能力差异和 `README.md` 的平台表。

不需要再修改 `AccountsPage.tsx`、`DomainsPage.tsx`、`DomainDetailPage.tsx`、`validators.ts`、`fetcher.ts` 或 `types.ts` 的平台字面量；它们由注册表驱动。

## Descriptor 字段

```ts
interface PlatformDescriptor {
  id: PlatformId;
  label: string;
  hosts: readonly string[];              // SSRF 白名单
  rateLimit: {
    accountWindowLimit: number;
    windowSeconds: number;
  };
  credentials: readonly {
    key: string;                         // 任意凭证字段名，新增平台无需改共享类型
    label: string;
    secret: boolean;
    required: boolean;
    placeholder?: string;
  }[];
  maskedCredentialKeys: readonly CredentialKey[];
  recordTypes: readonly string[];        // 前端选项 + 后端平台级校验
  capabilities: {
    domainPagination: boolean;           // 域名列表是否支持分页拉全
    recordName: boolean;                 // 记录主机名是否可编辑
    recordTtl: boolean;                  // TTL 是否可编辑
    recordProxied: boolean;              // 代理开关
    recordPagination: boolean;           // 解析记录列表是否支持分页拉全
    recordStatus: boolean;               // 单条暂停/启用
    officialBatch: boolean;              // 官方批量接口
    recordLine: boolean;                 // 线路字段
    recordPriority: boolean;             // 优先级字段
    recordRemark: boolean;               // 备注字段
    typeLockedOnUpdate: boolean;         // 创建后不可改类型
  };
}
```

## 适配器契约

适配器必须实现：

- `listDomains`
- `getDomain`
- `listRecords`
- `createRecord`
- `updateRecord`
- `deleteRecord`

可选实现：

- `setRecordStatus`
- `batchOperation`

所有方法接收 `AdapterCredentials`，并且只能调用注册表中声明的主机。可选能力未实现时，接口返回 `400 unsupported_operation`，前端应隐藏按钮而不是让每次点击都失败。

## 统一模型

域名与记录必须转换为：

```ts
interface UnifiedDomain {
  id: string;
  name: string;
  platform: PlatformId;
  accountId: number;
  accountName: string;
  groupId: number | null;
  groupName: string | null;
  groupColor: string | null;
  status: string;
  dnsStatus: string;
  createdAt: string | null;
  expiresAt: string | null;
  expired: boolean;
  remainingDays: number | null;
  renewStatus: string;
  recordCount: number | null;
  raw: unknown;
}

interface UnifiedRecord {
  id: string;
  providerRecordId?: string | null;
  domainId: string;
  name: string;
  type: string;
  value: string;
  line: string | null;
  ttl: number;
  priority: number | null;
  remark: string | null;
  proxied: boolean | null;
  status: 'active' | 'paused';
  updatedAt: string | null;
  raw: unknown;
}
```

## 安全与稳定性要求

- API Key/Secret 只允许在 Functions 端解密和使用，任何公开响应必须脱敏。
- 所有上游请求必须走 `fetchJsonWithRetry`，自动获得主机白名单、超时和重试策略。
- 默认只重试 GET/HEAD/OPTIONS；POST/PUT/DELETE 只有在提供幂等键时才允许自动重试，避免重复创建或删除。
- 每次上游调用都要先 `reservePlatformRequest`；一个接口调用多个上游方法时，必须按实际请求次数预占配额。
- 支持分页列表的平台应声明 `recordPagination`/使用 `listAllDomains`、`listAllRecords` 辅助函数。
- 上游 401/403 由 `UpstreamError` 映射为 `502 upstream_error`，不能被前端误判为面板会话失效。
- 所有请求体、路径 ID、分页参数必须校验；未捕获异常由全局中间件统一映射为 JSON。
- 平台能力只能写入 `capabilities`，不要在页面里写 `platform === 'xxx'`。

## 当前平台

- DNSHE：`https://api005.dnshe.com/index.php?m=domain_hub`，`X-API-Key` / `X-API-Secret`。
- DNSNEKO：`https://www.dnsneko.com/api/v1/dns`，`X-DNSNEKO-USERNAME` / `X-DNSNEKO-API-KEY`。
- GLEAM：`https://sld.0n.pub/api/v1/open`，`X-API-Key`；记录类型限 `A / AAAA / CNAME / TXT`，创建后类型锁定，TTL 由平台自动选择，支持代理开关。
