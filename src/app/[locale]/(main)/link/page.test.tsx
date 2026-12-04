/** @vitest-environment jsdom */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * 中间页的静态结构由服务端组件渲染，这里直接调用页面函数拿到 JSX 再渲染，
 * 和 `users/settings/page.test.tsx` 的做法一致。文案统一以翻译 key 返回，
 * 这样断言不受具体语种文本影响。
 */
const routerMock = vi.hoisted(() => ({
  push: vi.fn(),
  back: vi.fn(),
  replace: vi.fn(),
}));

vi.mock('@/i18n/routing', () => ({
  useRouter: () => routerMock,
}));

vi.mock('next-intl/server', () => ({
  getTranslations: async () => {
    const t = (key: string) => `link.${key}`;
    t.has = () => true;
    return t;
  },
}));

import LinkPage, { generateMetadata } from './page';

const params = Promise.resolve({ locale: 'zh-CN' });

async function renderLinkPage(target?: string) {
  const element = await LinkPage({
    params,
    searchParams: Promise.resolve(target === undefined ? {} : { target }),
  });
  return render(element);
}

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  cleanup();
  routerMock.push.mockReset();
  routerMock.back.mockReset();
});

const URL_WITH_PATH =
  'https://example-tools.dev/docs/getting-started?ref=readme#install';

describe('中间页 · 目标地址有效', () => {
  it('展示标题、副标题和目标主机名（加粗）', async () => {
    await renderLinkPage(URL_WITH_PATH);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'link.title',
    );
    expect(screen.getByText('link.subtitle')).toBeInTheDocument();
    for (const host of screen.getAllByText('example-tools.dev')) {
      expect(host.tagName).toBe('STRONG');
    }
  });

  it('完整地址等宽显示，主机名部分加粗', async () => {
    await renderLinkPage(URL_WITH_PATH);

    const line = screen.getByTestId('link-target-url');
    expect(line).toHaveTextContent(URL_WITH_PATH);
    expect(line.className).toContain('font-mono');
    expect(line.querySelector('strong')).toHaveTextContent('example-tools.dev');
  });

  it('https 目标显示安全连接的标记，http 目标显示非加密标记', async () => {
    await renderLinkPage('https://example.com/');
    expect(screen.getByText('link.https_label')).toBeInTheDocument();
    expect(screen.queryByText('link.http_label')).toBeNull();

    cleanup();

    await renderLinkPage('http://example.com/');
    expect(screen.getByText('link.http_label')).toBeInTheDocument();
    expect(screen.queryByText('link.https_label')).toBeNull();
  });

  it('展示免责提示和复制按钮', async () => {
    await renderLinkPage(URL_WITH_PATH);

    expect(screen.getByText('link.disclaimer')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /link\.copy/ }),
    ).toBeInTheDocument();
  });

  it('继续访问是普通链接，同标签页打开，带 noopener noreferrer nofollow', async () => {
    await renderLinkPage(URL_WITH_PATH);

    const continueLink = screen.getByRole('link', { name: /link\.continue/ });
    expect(continueLink.tagName).toBe('A');
    expect(continueLink).toHaveAttribute('href', URL_WITH_PATH);
    expect(continueLink).toHaveAttribute('rel', 'noopener noreferrer nofollow');
    expect(continueLink).not.toHaveAttribute('target');
  });

  it('窄屏下按钮纵排、占满宽度，继续访问在上', async () => {
    await renderLinkPage(URL_WITH_PATH);

    const actions = screen.getByTestId('link-actions');
    expect(actions.className).toContain('flex-col-reverse');
    expect(actions.className).toContain('md:flex-row');

    const continueLink = screen.getByRole('link', { name: /link\.continue/ });
    const backButton = screen.getByRole('button', { name: /link\.back/ });
    expect(continueLink.className).toContain('w-full');
    expect(continueLink.className).toContain('md:w-auto');
    expect(backButton.className).toContain('w-full');
    expect(backButton.className).toContain('md:w-auto');
    // DOM 顺序是「返回、继续访问」；纵排用 column-reverse 让继续访问出现在上方。
    expect(
      backButton.compareDocumentPosition(continueLink) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('复制完整地址后提示已复制', async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    await renderLinkPage(URL_WITH_PATH);
    fireEvent.click(screen.getByRole('button', { name: /link\.copy/ }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(URL_WITH_PATH));
    expect(screen.getByText('link.copied')).toBeInTheDocument();
  });

  it('复制失败时提示失败', async () => {
    const writeText = vi.fn(async () => {
      throw new Error('denied');
    });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    await renderLinkPage(URL_WITH_PATH);
    fireEvent.click(screen.getByRole('button', { name: /link\.copy/ }));

    await waitFor(() =>
      expect(screen.getByText('link.copy_failed')).toBeInTheDocument(),
    );
  });
});

describe('中间页 · 返回', () => {
  it('没有上一页时回到当前语种首页', async () => {
    Object.defineProperty(window.history, 'length', {
      configurable: true,
      value: 1,
    });
    const historyBack = vi
      .spyOn(window.history, 'back')
      .mockImplementation(() => {});

    await renderLinkPage(URL_WITH_PATH);
    fireEvent.click(screen.getByRole('button', { name: /link\.back/ }));

    expect(routerMock.push).toHaveBeenCalledWith('/');
    expect(historyBack).not.toHaveBeenCalled();
    historyBack.mockRestore();
  });

  it('有上一页时后退', async () => {
    Object.defineProperty(window.history, 'length', {
      configurable: true,
      value: 2,
    });
    const historyBack = vi
      .spyOn(window.history, 'back')
      .mockImplementation(() => {});

    await renderLinkPage(URL_WITH_PATH);
    fireEvent.click(screen.getByRole('button', { name: /link\.back/ }));

    expect(historyBack).toHaveBeenCalledTimes(1);
    expect(routerMock.push).not.toHaveBeenCalled();
    historyBack.mockRestore();
  });
});

describe('中间页 · 目标地址无效', () => {
  it('展示无效标题，原始内容只作为文本显示，没有打开目标的入口', async () => {
    const { container } = await renderLinkPage(
      'javascript:alert(document.cookie)',
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'link.invalid_title',
    );
    expect(screen.getByText('link.invalid_subtitle')).toBeInTheDocument();
    expect(
      screen.getByText('javascript:alert(document.cookie)'),
    ).toBeInTheDocument();
    expect(container.querySelector('a')).toBeNull();
    expect(screen.queryByText('link.copy')).toBeNull();
    expect(screen.queryByText('link.continue')).toBeNull();
    expect(
      screen.getByRole('button', { name: /link\.invalid_back/ }),
    ).toBeInTheDocument();
  });

  it('缺少 target 时也进入无效态', async () => {
    const { container } = await renderLinkPage();

    expect(screen.getByText('link.invalid_title')).toBeInTheDocument();
    expect(container.querySelector('a')).toBeNull();
  });
});

describe('中间页元信息', () => {
  it('声明 noindex', async () => {
    const metadata = await generateMetadata({ params });

    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.title).toContain('link.title');
  });
});
