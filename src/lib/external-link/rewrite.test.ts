import { describe, expect, it } from 'vitest';
import {
  createExternalLinkRewriter,
  externalLinkSettings,
  rewriteExternalLink,
} from './rewrite';
import type { ExternalLinkRules } from './rewrite';

// ---------------------------------------------------------------------------
// 哪些链接会被改写 — docs/specs/2026-12-04-external-link-warning.md
//
// 候选：绝对 http(s) 地址，含协议相对的 `//host/…`（按 https 处理）。
// 改写：主机名不在白名单里 → `/<locale>/link?target=<编码后的绝对地址>`。
// 白名单：小写、Punycode、忽略端口；等于条目或以「.」+ 条目结尾算命中。
// ---------------------------------------------------------------------------

const LOCALE = 'zh-CN';

function rules(overrides: Partial<ExternalLinkRules> = {}): ExternalLinkRules {
  return {
    locale: LOCALE,
    enabled: true,
    whitelist: ['scriptcat.org', 'github.com'],
    ...overrides,
  };
}

/** 中间页地址，原地址用 URL 解析器规整后再编码（与实现同一口径）。 */
function middlePage(absoluteUrl: string): string {
  return `/${LOCALE}/link?target=${encodeURIComponent(new URL(absoluteUrl).href)}`;
}

describe('rewriteExternalLink: candidates', () => {
  it('rewrites an absolute http(s) link outside the whitelist', () => {
    expect(rewriteExternalLink('https://evil.example/login', rules())).toBe(
      middlePage('https://evil.example/login'),
    );
    expect(rewriteExternalLink('http://evil.example/', rules())).toBe(
      middlePage('http://evil.example/'),
    );
  });

  it('treats a protocol-relative link as https', () => {
    expect(rewriteExternalLink('//evil.example/x', rules())).toBe(
      middlePage('https://evil.example/x'),
    );
  });

  // 浏览器（WHATWG URL）在 http(s) 页面里把 `\` 当成 `/`，并剔除制表符和换行：
  // `/\host`、`\\host`、`/<tab>/host` 打开的都是 `https://host/`，和 `//host` 一样
  // 离开本站，所以同样是协议相对的候选，不能当相对路径放过。
  it.each([
    ['slash-backslash', '/\\evil.example/x'],
    ['double backslash', '\\\\evil.example/x'],
    ['backslash-slash', '\\/evil.example/x'],
    ['tab between slashes', '/\t/evil.example/x'],
  ])('treats a %s network-path reference as protocol-relative', (_n, href) => {
    expect(rewriteExternalLink(href, rules())).toBe(
      middlePage('https://evil.example/x'),
    );
  });

  it.each([
    ['in-page anchor', '#安装'],
    ['relative path', './other'],
    ['parent-relative path', '../other'],
    ['root-relative path', '/zh-CN/scripts'],
    ['query-only', '?tab=code'],
    ['mailto', 'mailto:someone@example.com'],
    ['other scheme', 'ftp://evil.example/file'],
    ['javascript', 'javascript:alert(1)'],
    ['empty', ''],
  ])('leaves %s alone', (_name, href) => {
    expect(rewriteExternalLink(href, rules())).toBe(href);
  });
});

describe('rewriteExternalLink: whitelist matching', () => {
  it.each([
    'https://github.com/owner/repo',
    'https://GITHUB.COM/owner/repo',
    'https://Gist.GitHub.com/abc',
    'https://gist.github.com/abc',
    'https://github.com:8443/owner/repo',
  ])('keeps %s, which is whitelisted', (href) => {
    expect(rewriteExternalLink(href, rules())).toBe(href);
  });

  it('does not treat a suffix without a dot boundary as a match', () => {
    const href = 'https://evilgithub.com/x';

    expect(rewriteExternalLink(href, rules())).toBe(middlePage(href));
  });

  // bücher.example ⇄ xn--bcher-kva.example
  it.each([
    ['https://bücher.example/x', ['bücher.example']],
    ['https://bücher.example/x', ['xn--bcher-kva.example']],
    ['https://xn--bcher-kva.example/x', ['bücher.example']],
  ])('compares %s with %j in Punycode', (href, whitelist) => {
    expect(rewriteExternalLink(href, rules({ whitelist }))).toBe(href);
  });

  it('does not let a Punycode entry match a look-alike host', () => {
    const href = 'https://xn--bcher-kva-a.example/x';

    expect(
      rewriteExternalLink(href, rules({ whitelist: ['bücher.example'] })),
    ).toBe(middlePage(href));
  });

  it('ignores empty whitelist entries instead of matching every host', () => {
    const href = 'https://evil.example/x';

    expect(rewriteExternalLink(href, rules({ whitelist: [''] }))).toBe(
      middlePage(href),
    );
    expect(rewriteExternalLink(href, rules({ whitelist: [] }))).toBe(
      middlePage(href),
    );
  });

  it('leaves the whitelist untouched and matches case-insensitively', () => {
    const whitelist = ['GitHub.com'];

    expect(
      rewriteExternalLink('https://github.com/x', rules({ whitelist })),
    ).toBe('https://github.com/x');
    expect(whitelist).toEqual(['GitHub.com']);
  });
});

describe('rewriteExternalLink: rewritten shape', () => {
  it('encodes the whole absolute target into the query string', () => {
    expect(
      rewriteExternalLink('https://evil.example/a b?q=1&x=2#frag', rules()),
    ).toBe(
      `/${LOCALE}/link?target=${encodeURIComponent(
        'https://evil.example/a%20b?q=1&x=2#frag',
      )}`,
    );
  });

  it('normalizes the target the same way the URL parser does', () => {
    expect(rewriteExternalLink('HTTPS://Evil.Example', rules())).toBe(
      `/${LOCALE}/link?target=${encodeURIComponent('https://evil.example/')}`,
    );
  });

  it('uses the locale it is given', () => {
    expect(
      rewriteExternalLink('https://evil.example/x', rules({ locale: 'ja' })),
    ).toBe('/ja/link?target=https%3A%2F%2Fevil.example%2Fx');
  });

  it('is idempotent for a value it already produced', () => {
    const once = rewriteExternalLink('https://evil.example/x', rules());

    expect(rewriteExternalLink(once, rules())).toBe(once);
  });
});

describe('rewriteExternalLink: the switch', () => {
  it('rewrites nothing when disabled', () => {
    for (const href of [
      'https://evil.example/x',
      '//evil.example/x',
      'https://github.com/x',
    ]) {
      expect(rewriteExternalLink(href, rules({ enabled: false }))).toBe(href);
    }
  });
});

describe('createExternalLinkRewriter', () => {
  it('applies the same rules as the one-shot function', () => {
    const rewriter = createExternalLinkRewriter(rules());
    const hrefs = [
      'https://evil.example/x',
      'https://github.com/x',
      '#anchor',
      'mailto:a@b.c',
      '//evil.example/y',
    ];

    for (const href of hrefs) {
      expect(rewriter(href)).toBe(rewriteExternalLink(href, rules()));
    }
  });
});

// 线上 /global-config 读取失败时的取值（设计决定 10）：宁可多提示，不能漏放。
describe('externalLinkSettings', () => {
  it('falls back to enabled with an empty whitelist when the config is missing', () => {
    expect(externalLinkSettings(undefined)).toEqual({
      enabled: true,
      whitelist: [],
    });
    expect(externalLinkSettings({})).toEqual({ enabled: true, whitelist: [] });
  });

  it('reads the two fields the backend serves', () => {
    expect(
      externalLinkSettings({
        external_link_enabled: false,
        external_link_whitelist: ['github.com'],
      }),
    ).toEqual({ enabled: false, whitelist: ['github.com'] });
  });
});
