import { apiClient } from '../client';
import type { RequestOptions } from '../client';
import type { ClientErrorPayload } from '@/lib/error-report/core';

export interface GlobalConfig {
  turnstile_site_key: string;
  qq_migrate_enabled: boolean;
  /** AdSense 发布商 ID（ca-pub-…）；未配置时为空字符串，此时全站不加载 AdSense 脚本。 */
  adsense_publisher_id: string;
  /**
   * 白名单外的外链是否改写到 `/<locale>/link` 中间页。
   *
   * 后端总会下发这两项；声明成可选是为了让「读到旧后端 / 字段缺失」这条路
   * 也走设计决定 10 的兜底（视为开启、白名单为空），而不是静默关掉提示。
   */
  external_link_enabled?: boolean;
  /** 可直接打开的域名（小写、Punycode、已去重）；子域名同时放行。 */
  external_link_whitelist?: string[];
}

class SystemService {
  private readonly basePath = '/system';

  async getGlobalConfig() {
    return apiClient.get<GlobalConfig>('/global-config');
  }

  /** 上报一次前端错误（浏览器端或服务端渲染）；后端只写日志。 */
  async reportClientError(
    payload: ClientErrorPayload,
    options?: RequestOptions,
  ) {
    return apiClient.post<Record<string, never>>(
      `${this.basePath}/client-errors`,
      payload,
      options,
    );
  }
}

export const systemService = new SystemService();
