/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import zhCN from '../../public/locales/zh-CN/translations.json';
import UserAuth from './UserAuth';

let mockUser: {
  user_id: number;
  username: string;
  avatar: string;
  is_admin: number;
} | null = null;

const mockPush = vi.fn();
const mockLogout = vi.fn();

vi.mock('@/contexts/UserContext', () => ({
  useUser: () => ({ user: mockUser, logout: mockLogout }),
}));

vi.mock('@/i18n/routing', () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: mockPush }),
}));

beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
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
  mockUser = null;
  mockPush.mockReset();
  mockLogout.mockReset();
});

function renderAndOpenMenu(isAdminLevel: number) {
  mockUser = {
    user_id: 9195,
    username: 'maxzhang',
    avatar: 'https://example.com/avatar.png',
    is_admin: isAdminLevel,
  };
  render(
    <NextIntlClientProvider locale="zh-CN" messages={zhCN}>
      <UserAuth />
    </NextIntlClientProvider>,
  );
  fireEvent.click(screen.getByText('maxzhang'));
}

describe('UserAuth 右上角系统设置入口', () => {
  it('仅管理员（is_admin === 1）展示「系统设置」', async () => {
    renderAndOpenMenu(1);
    expect(await screen.findByText('系统设置')).toBeTruthy();
  });

  it.each([
    ['普通用户', 0],
    ['超级版主', 2],
    ['版主', 3],
    ['历史特殊组(-1)', -1],
  ])('%s（is_admin=%i）不展示「系统设置」', async (_label, level) => {
    renderAndOpenMenu(level);
    expect(await screen.findByText('用户设置')).toBeTruthy();
    expect(screen.queryByText('系统设置')).toBeNull();
  });
});
