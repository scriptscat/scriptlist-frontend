/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { parseMarkdown } from './parseMarkdown';
import type { ResourceBase } from './parseMarkdown';

// ---------------------------------------------------------------------------
// 外链改写判断的必须是「浏览器最终打开的地址」，而不是 js-xss 交回来的属性
// 原文：属性值里的字符引用（`&sol;` `&Tab;` `&amp;` …）由浏览器解码，js-xss
// 只解码数字引用和极少数命名引用。这里把输出交给 jsdom 的 HTML 解析器读出
// 解码后的 href，再按当前页面地址解析，断言的是用户点下去真正去的地方。
// ---------------------------------------------------------------------------
const PAGE = 'https://scriptcat.org/zh-CN/script-show-page/1';
const options = {
  externalLinks: { locale: 'zh-CN', enabled: true, whitelist: ['github.com'] },
};

/** 渲染后每个 `<a>` 在浏览器里实际打开的地址。 */
function openedUrls(markdown: string, resourceBase?: ResourceBase): URL[] {
  const container = document.createElement('div');
  container.innerHTML = parseMarkdown(
    markdown,
    '',
    resourceBase,
    undefined,
    options,
  );
  return Array.from(container.querySelectorAll('a')).map(
    (a) => new URL(a.getAttribute('href') ?? '', PAGE),
  );
}

const isAllowedHost = (host: string) =>
  host === 'scriptcat.org' ||
  host === 'github.com' ||
  host.endsWith('.github.com');

describe('parseMarkdown: rewrite decisions match the href the browser opens', () => {
  it.each([
    [
      '`&sol;` turning `/x` into `//host`',
      '<a href="/&sol;evil.example/y">x</a>',
    ],
    [
      '`&bsol;` turning `/x` into `/\\host`',
      '<a href="/&bsol;evil.example/y">x</a>',
    ],
    [
      '`&Tab;` stripped between two slashes',
      '<a href="/&Tab;/evil.example/y">x</a>',
    ],
    [
      'a numeric reference left behind by js-xss decoding `&#38;` first',
      '<a href="/&#38;#47;evil.example/y">x</a>',
    ],
    [
      '`&sol;` ending the host before a whitelisted-looking suffix',
      '<a href="https://evil.example&sol;.github.com/">x</a>',
    ],
    [
      '`&num;` ending the host before a whitelisted-looking suffix',
      '<a href="https://evil.example&num;.github.com">x</a>',
    ],
  ])('never opens a non-whitelisted host directly: %s', (_name, markdown) => {
    const [url] = openedUrls(markdown);
    expect(isAllowedHost(url.hostname)).toBe(true);
    if (url.pathname === '/zh-CN/link') {
      // 走中间页时，目标必须就是浏览器原本会打开的地址
      expect(new URL(url.searchParams.get('target') ?? '').hostname).toBe(
        'evil.example',
      );
    }
  });

  // 同步自外部 README 时相对链接先按 resourceBase 补全再判断。补全基准在
  // 白名单里不代表补全结果也在：`/\/host` 这类写法补全后离开基准主机，
  // 必须按补全后的主机判断，而不是按基准主机放行。
  it.each([
    [
      '`/\\/host` resolved against the root',
      '<a href="/\\/evil.example/y">x</a>',
    ],
    [
      '`&#92;` spelling that backslash',
      '<a href="/&#92;/evil.example/y">x</a>',
    ],
    [
      '`&bsol;` spelling that backslash',
      '<a href="/&bsol;/evil.example/y">x</a>',
    ],
    ['`&Tab;` between two slashes', '<a href="/&Tab;/evil.example/y">x</a>'],
    ['a Markdown link to `/\\/host`', '[x](/\\/evil.example/y)'],
  ])(
    'never opens a non-whitelisted host directly under a whitelisted resourceBase: %s',
    (_name, markdown) => {
      const [url] = openedUrls(markdown, {
        base: 'https://github.com/o/r/raw/main/docs/',
        root: 'https://github.com/o/r/raw/main/',
      });
      expect(isAllowedHost(url.hostname)).toBe(true);
      if (url.pathname === '/zh-CN/link') {
        expect(new URL(url.searchParams.get('target') ?? '').hostname).toBe(
          'evil.example',
        );
      }
    },
  );

  it('carries a Markdown link’s query string to the middle page as written', () => {
    const [url] = openedUrls('[x](https://evil.example/?a=1&b=2)');
    expect(url.pathname).toBe('/zh-CN/link');
    expect(url.searchParams.get('target')).toBe(
      'https://evil.example/?a=1&b=2',
    );
  });

  it('carries a raw HTML `&amp;` query string to the middle page decoded', () => {
    const [url] = openedUrls(
      '<a href="https://evil.example/?a=1&amp;b=2">x</a>',
    );
    expect(url.searchParams.get('target')).toBe(
      'https://evil.example/?a=1&b=2',
    );
  });

  it('still opens a whitelisted link with its query string intact', () => {
    const [url] = openedUrls('[x](https://github.com/o/r?a=1&b=2)');
    expect(url.href).toBe('https://github.com/o/r?a=1&b=2');
  });
});
