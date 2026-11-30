/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const redirectState = vi.hoisted(() => ({ called: null as unknown }));

vi.mock('@/i18n/routing', () => ({
  redirect: (args: unknown) => {
    redirectState.called = args;
    throw new Error('NEXT_REDIRECT');
  },
}));

vi.mock('@/lib/seo/robots', () => ({ noindexMetadata: {} }));

vi.mock('@/components/PageIntlProvider', () => ({
  PageIntlProvider: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('./components/SettingsClient', () => ({
  default: () => null,
}));

const userServiceMock = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  getWebhook: vi.fn(),
  getUserConfig: vi.fn(),
}));

vi.mock('@/lib/api/services/user', () => ({ userService: userServiceMock }));

import SettingsPage from './page';

function renderPage(searchParams: { tab?: string } = {}) {
  return SettingsPage({
    params: Promise.resolve({ locale: 'zh-CN' }),
    searchParams: Promise.resolve(searchParams),
  });
}

describe('用户设置页登录态处理', () => {
  beforeEach(() => {
    redirectState.called = null;
    userServiceMock.getCurrentUser.mockReset();
    userServiceMock.getWebhook.mockReset();
    userServiceMock.getUserConfig.mockReset();
  });

  it('未登录时跳登录页并带回跳地址，而不是抛 500', async () => {
    userServiceMock.getCurrentUser.mockResolvedValue(null);

    await expect(renderPage({ tab: 'webhook' })).rejects.toThrow(
      'NEXT_REDIRECT',
    );

    expect(redirectState.called).toEqual({
      href: '/login?redirect=%2Fusers%2Fsettings%3Ftab%3Dwebhook',
      locale: 'zh-CN',
    });
    // 未登录时不应再打需要鉴权的接口
    expect(userServiceMock.getWebhook).not.toHaveBeenCalled();
    expect(userServiceMock.getUserConfig).not.toHaveBeenCalled();
  });

  it('已登录时正常取数据并渲染', async () => {
    userServiceMock.getCurrentUser.mockResolvedValue({
      status: 1,
      deactivate_at: 0,
    });
    userServiceMock.getWebhook.mockResolvedValue({ token: 'secret' });
    userServiceMock.getUserConfig.mockResolvedValue({ notify: {} });

    await expect(renderPage()).resolves.toBeTruthy();
    expect(redirectState.called).toBeNull();
  });
});
