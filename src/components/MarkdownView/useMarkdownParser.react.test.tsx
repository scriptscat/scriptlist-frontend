/** @vitest-environment jsdom */
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useMarkdownParser } from './useMarkdownParser';
import { GlobalConfigProvider } from '@/contexts/GlobalConfigContext';
import type { GlobalConfig } from '@/lib/api/services/system';

vi.mock('next-intl', () => ({
  useLocale: () => 'zh-CN',
  useTranslations: () =>
    Object.assign((key: string) => key, { raw: (key: string) => key }),
}));

afterEach(cleanup);

// `useMarkdownParser` 是 MarkdownView / MarkdownEditor / 对话页唯一的解析入口，
// 它从 `/global-config` 读开关和白名单。`useMarkdownParser.test.ts` 只能证明
// 规则本身对，证明不了这份配置有没有接进 hook —— 那需要渲染。
//
// 这里渲染的是 hook 本身而不是 MarkdownView：后者会连带引入 prismjs 的样式表，
// vitest 处理这些 CSS 时要加载仓库的 PostCSS 配置（Tailwind 插件），与这个断言
// 无关且会直接加载失败。
//
// 没有 Provider 时走设计决定 10（开关开启、白名单为空）：组件单测和任何意外
// 脱离根布局的场景，都不能因此把外链直接放出去。
// ---------------------------------------------------------------------------

function Parsed({ content }: { content: string }) {
  const parseMarkdown = useMarkdownParser();

  return (
    <div
      data-testid="out"
      dangerouslySetInnerHTML={{ __html: parseMarkdown(content) }}
    />
  );
}

const content = '[x](https://evil.example/y)';
const middlePage = (url: string) =>
  `/zh-CN/link?target=${encodeURIComponent(url)}`;

function config(overrides: Partial<GlobalConfig> = {}): GlobalConfig {
  return {
    turnstile_site_key: '',
    qq_migrate_enabled: false,
    adsense_publisher_id: '',
    external_link_enabled: true,
    external_link_whitelist: [],
    ...overrides,
  };
}

function renderHref(globalConfig?: GlobalConfig) {
  const view = <Parsed content={content} />;

  const { container } = render(
    globalConfig ? (
      <GlobalConfigProvider config={globalConfig}>{view}</GlobalConfigProvider>
    ) : (
      view
    ),
  );

  return container.querySelector('a')?.getAttribute('href') ?? null;
}

describe('useMarkdownParser: /global-config wiring', () => {
  it('sends an external link through the middle page', () => {
    expect(renderHref(config())).toBe(middlePage('https://evil.example/y'));
  });

  it('leaves a whitelisted host opening directly', () => {
    expect(
      renderHref(config({ external_link_whitelist: ['evil.example'] })),
    ).toBe('https://evil.example/y');
  });

  it('changes nothing while the switch is off', () => {
    expect(renderHref(config({ external_link_enabled: false }))).toBe(
      'https://evil.example/y',
    );
  });

  it('falls back to the safe defaults outside a GlobalConfigProvider', () => {
    expect(renderHref()).toBe(middlePage('https://evil.example/y'));
  });
});
