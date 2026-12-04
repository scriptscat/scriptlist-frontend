/**
 * 中间页 `/<locale>/link?target=…` 的目标地址解析。
 *
 * 目标地址由 task 2 的链接改写写入（`encodeURIComponent(absoluteUrl)`），但也可能
 * 被直接输入或分享，所以这里不信任它：
 *
 * - 有效：能被 URL 解析器解析的绝对 `http(s)` 地址。`host` 用解析器的结果，即小写、
 *   Punycode 形式，端口不在其中 —— 页面把 `host` 加粗展示，仿冒用的同形字因此骗不过去。
 * - 无效：空值、相对路径、以及 `javascript:` / `data:` / `mailto:` 等其它协议。
 *   无效时只保留收到的原文（去掉首尾空白），页面仅把它当文本展示，不提供打开入口。
 *
 * 纯函数，不读 DOM、不读配置；也不检查白名单或总开关 —— `/link` 不会自动跳转，
 * 因此不会变成开放重定向（见 spec §中间页）。
 */

/** 可以安全展示、并允许「继续访问」的目标。 */
export interface ValidLinkTarget {
  valid: true;
  /** 解析器规整后的完整地址，直接作为「继续访问」的 href。 */
  url: string;
  /** Punycode 主机名，不含端口。 */
  host: string;
  /** 协议是否为 https —— 页面据此显示安全 / 非加密标记。 */
  https: boolean;
}

/** 被拦截的目标，只保留收到的原文。 */
export interface InvalidLinkTarget {
  valid: false;
  raw: string;
}

export type LinkTarget = ValidLinkTarget | InvalidLinkTarget;

/**
 * 解析 `target` 查询参数。
 *
 * 只接受带协议的绝对地址：`//host/…` 单独出现时不是绝对地址，交给解析器会抛错，
 * 按无效处理（task 2 的改写产物总带 `https:` / `http:`）。
 */
export function parseLinkTarget(raw: string | null | undefined): LinkTarget {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) {
    return { valid: false, raw: value };
  }
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return { valid: false, raw: value };
    }
    if (!url.hostname) {
      return { valid: false, raw: value };
    }
    return {
      valid: true,
      url: url.href,
      host: url.hostname,
      https: url.protocol === 'https:',
    };
  } catch {
    return { valid: false, raw: value };
  }
}
