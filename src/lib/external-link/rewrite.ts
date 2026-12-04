/**
 * 白名单外的外链改写到站内中间页 `/<locale>/link?target=…`。
 *
 * 规则见 docs/specs/2026-12-04-external-link-warning.md §哪些链接会被改写:
 *
 * - 候选：绝对 http(s) 地址，以及协议相对的 `//host/…`（按 https 处理）。
 *   页内锚点 `#…`、相对路径、`mailto:` 等其它协议都不是候选，原样返回。
 *   调用方须先把相对链接按渲染基准补全（README 的 resourceBase、baseUrl），
 *   再拿补全后的地址调用本函数 —— 补全后仍相对的才原样返回
 *   （设计决定 11：从外部同步的描述，相对链接按同步源补全后同样受判）。
 * - 命中白名单：主机名（小写、Punycode、忽略端口）等于某条目，或以
 *   「`.` + 条目」结尾。`github.com` 命中 `gist.github.com`，不命中
 *   `evilgithub.com`。
 * - 未命中：返回 `/<locale>/link?target=<编码后的绝对地址>`。
 *
 * 纯函数，不读 DOM、不读配置：调用方把 locale / 开关 / 白名单一起传进来。
 */

/** 开关 + 白名单，即 `/global-config` 下发的那两项配置。 */
export interface ExternalLinkSettings {
  enabled: boolean;
  whitelist: readonly string[];
}

/** 改写一次链接需要的全部输入。 */
export interface ExternalLinkRules extends ExternalLinkSettings {
  /** 中间页地址的语种段，例如 `zh-CN`；不做语言校验。 */
  locale: string;
}

/**
 * `/global-config` 读取失败（或字段缺失）时的取值 —— 设计决定 10：
 * 视为开关开启、白名单为空。宁可多走一次提示页，也不能漏放。
 */
export const EXTERNAL_LINK_FALLBACK: ExternalLinkSettings = {
  enabled: true,
  whitelist: [],
};

/** 协议相对地址的解析基准；命中这个主机名说明链接里根本没有主机名。 */
const PROTOCOL_RELATIVE_HOST = 'protocol-relative.invalid';
const PROTOCOL_RELATIVE_BASE = `https://${PROTOCOL_RELATIVE_HOST}/`;

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** 白名单条目里不允许出现的字符（协议、路径、端口、通配符、空白）。 */
const ILLEGAL_ENTRY_CHARS = /[\s/:?#@*\\]/;

/**
 * 把 href 解析成候选绝对地址；不是候选时返回 `undefined`。
 *
 * 带协议的地址不传 base 解析：传了 base 时 `https:/evil.example`
 * 会被当成相对地址拼到 base 上，而浏览器把它打开成 `https://evil.example/`
 * —— 那样就绕过了中间页。
 *
 * 不带协议的地址借一个 https 基准、按浏览器同一套规则解析：解析出的主机名
 * 不是基准主机，说明它是协议相对的网络路径。除了 `//host`，浏览器把 `\` 当成
 * `/`、并剔除制表符和换行，所以 `/\host`、`\\host`、`/<tab>/host` 也都会离开
 * 本站，不能按字面前缀当成相对路径放过。
 */
function candidateUrl(href: string): URL | undefined {
  const value = href.trim();
  if (!value) {
    return undefined;
  }
  try {
    const url = SCHEME.test(value)
      ? new URL(value)
      : new URL(value, PROTOCOL_RELATIVE_BASE);
    if (url.hostname === PROTOCOL_RELATIVE_HOST) {
      // 相对路径、`#锚点`、`?query` —— 行为保持不变。
      return undefined;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return undefined;
    }
    return url.hostname ? url : undefined;
  } catch {
    return undefined;
  }
}

/** 白名单条目 → 可比较的主机名（小写、Punycode）；不合法时返回 undefined。 */
function whitelistHost(entry: string): string | undefined {
  const value = entry.trim().toLowerCase();
  // 后端保存时已校验；这里再拦一次，避免一条带着路径/端口的脏数据
  // 把它的主机名整段放行（`evil.example/path` 只该匹配它自己）。
  if (!value || ILLEGAL_ENTRY_CHARS.test(value)) {
    return undefined;
  }
  try {
    return new URL(`https://${value}`).hostname;
  } catch {
    return undefined;
  }
}

const isWhitelisted = (
  host: string,
  allowedHosts: readonly string[],
): boolean =>
  allowedHosts.some(
    (allowed) => host === allowed || host.endsWith(`.${allowed}`),
  );

/**
 * 建一个可复用的改写器：白名单只规整一次，随后每个 href 只做解析与比较。
 * `parseMarkdown` 一次解析里有几十上百个链接，走这个而不是每条都调
 * `rewriteExternalLink`。
 */
export function createExternalLinkRewriter(
  rules: ExternalLinkRules,
): (href: string) => string {
  const locale = rules.locale.replace(/^\/+|\/+$/g, '');
  const enabled = rules.enabled;
  // 规整一次，每条链接只做解析与后缀比较；不合法的条目直接丢弃，绝不放宽成
  // 「匹配所有主机」。
  const allowedHosts = rules.whitelist
    .map(whitelistHost)
    .filter((host): host is string => host !== undefined);

  return (href: string): string => {
    if (!enabled) {
      return href;
    }
    const url = candidateUrl(href);
    if (!url || isWhitelisted(url.hostname.toLowerCase(), allowedHosts)) {
      return href;
    }
    return `/${locale}/link?target=${encodeURIComponent(url.href)}`;
  };
}

/** 单次改写：给定 href 与规则，返回改写后的地址（不改写时原样返回）。 */
export function rewriteExternalLink(
  href: string,
  rules: ExternalLinkRules,
): string {
  return createExternalLinkRewriter(rules)(href);
}

/**
 * `/global-config` 的两项 → 改写规则里的开关和白名单，缺字段时用
 * `EXTERNAL_LINK_FALLBACK`（设计决定 10）。配置文件形状在这里结构化声明，
 * 免得这个纯模块依赖 API service 的类型。
 */
export function externalLinkSettings(
  config:
    | {
        external_link_enabled?: boolean;
        external_link_whitelist?: readonly string[];
      }
    | undefined,
): ExternalLinkSettings {
  if (!config) {
    return { ...EXTERNAL_LINK_FALLBACK };
  }
  return {
    enabled: config.external_link_enabled ?? EXTERNAL_LINK_FALLBACK.enabled,
    whitelist:
      config.external_link_whitelist ?? EXTERNAL_LINK_FALLBACK.whitelist,
  };
}
