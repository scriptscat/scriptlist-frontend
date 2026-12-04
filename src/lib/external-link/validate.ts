/**
 * 后台「外部链接白名单」的逐行校验，镜像后端
 * `system_svc.NormalizeExternalLinkWhitelist`：去掉首尾空白、忽略空行、转小写、
 * IDN 转 punycode、按出现顺序去重；剩下的每一行都必须是合法主机名 —— 至少两段，
 * 每段 1-63 个字母、数字或连字符，且不以连字符开头或结尾。协议、路径、端口、
 * 通配符、空白因此都不合法。
 *
 * 后端保存时同样校验并拒绝，这里只是提前拦截，错误里带 1-based 行号与原始值
 * （去掉首尾空白，和后端一致）。纯函数，不读 DOM、不读配置。
 */

/** 校验结果：合法时给出可提交的规整文本，不合法时给出第一处错误的行号与原值。 */
export type ExternalLinkWhitelistValidation =
  { valid: true; value: string } | { valid: false; line: number; raw: string };

/**
 * 单行里不允许出现的字符：协议、路径、端口、通配符、`@`、反斜杠与空白。
 * 带这些字符的标签不尝试 IDN 转换 —— `new URL()` 会把端口和路径吃掉，
 * 那样 `münchen:443.de` 会被误判成合法域名。
 */
const ILLEGAL_LINE_CHARS = /[\s/:?#@*\\]/;

/** 标签里出现非 ASCII 字符时转成 punycode；转换失败则保留小写原值，交给校验拒绝。 */
function toAsciiLabel(label: string): string {
  if (ILLEGAL_LINE_CHARS.test(label) || !/[^\x00-\x7F]/.test(label)) {
    return label;
  }
  try {
    return new URL(`https://${label}`).hostname;
  } catch {
    return label;
  }
}

/** 单行域名规整为可比较、可入库的形式：小写 + punycode。不校验合法性。 */
function normalizeDomain(line: string): string {
  return line.trim().toLowerCase().split('.').map(toAsciiLabel).join('.');
}

/** 是否合法主机名（与后端 `isValidExternalLinkDomain` 同规则）。 */
function isValidHostname(domain: string): boolean {
  if (!domain || domain.length > 253) {
    return false;
  }
  const labels = domain.split('.');
  if (labels.length < 2) {
    return false;
  }
  return labels.every(
    (label) =>
      label.length > 0 &&
      label.length <= 63 &&
      !label.startsWith('-') &&
      !label.endsWith('-') &&
      /^[a-z0-9-]+$/.test(label),
  );
}

/**
 * 校验并规整后台提交的域名名单。
 *
 * 规整与校验都先于去重检查：重复的非法行只报第一次出现的行号（后端同样先按
 * 规整后的值去重再校验）。
 */
export function validateExternalLinkWhitelist(
  raw: string,
): ExternalLinkWhitelistValidation {
  const seen = new Set<string>();
  const domains: string[] = [];
  const lines = raw.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {
      continue;
    }
    const domain = normalizeDomain(line);
    if (seen.has(domain)) {
      continue;
    }
    seen.add(domain);
    if (!isValidHostname(domain)) {
      return { valid: false, line: i + 1, raw: line };
    }
    domains.push(domain);
  }
  return { valid: true, value: domains.join('\n') };
}
