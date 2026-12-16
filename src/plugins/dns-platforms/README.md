# DNS 平台接入模板

生产适配器位于 `functions/_shared/platforms/`。平台 ID、凭证字段、主机、限流、记录类型和能力已统一放在 `shared/platform-registry.ts`，本目录只保留前端可参考的统一模型和可选能力签名。

凭证字段使用开放的 `Record<string, string>`，新增平台可以声明新的 key，不需要修改账号表单结构。记录字段能力包括 `recordName`、`recordTtl`、`recordProxied`、`recordPagination`、`recordStatus`、`recordLine`、`recordPriority`、`recordRemark` 和 `typeLockedOnUpdate`。

新增平台时按以下顺序操作：

1. 在 `shared/platform-registry.ts` 增加 `PLATFORM_IDS` 和 descriptor。
2. 在 `functions/_shared/platforms/` 新增适配器。
3. 在 `functions/_shared/platforms/factory.ts` 的 `ADAPTER_FACTORIES` 注册。
4. 增加注册表测试和适配器契约测试。
5. 更新 `docs/PLATFORM_ADAPTER.md`。

不要在前端页面写死 `platform === '...'`。凭证输入、筛选选项和记录能力按钮都应读取 `PLATFORM_OPTIONS`、`getPlatformDescriptor()` 与 `capabilities`。
