/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mockGetCurrentUser = vi.fn();

vi.mock('@/lib/api', () => ({
  userService: {
    getCurrentUser: () => mockGetCurrentUser(),
  },
}));

vi.mock('next-intl/server', () => ({
  getTranslations: async () => (key: string) => key,
}));

vi.mock('@/components/PageIntlProvider', () => ({
  PageIntlProvider: ({ children }: { children: React.ReactNode }) => (
    <>{children}</>
  ),
}));

vi.mock('./components/AdminLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="admin-layout">{children}</div>
  ),
}));

import AdminRootLayout from './layout';

afterEach(() => {
  cleanup();
  mockGetCurrentUser.mockReset();
});

describe('AdminRootLayout 路由权限边界', () => {
  it('管理员（is_admin === 1）可进入管理后台', async () => {
    mockGetCurrentUser.mockResolvedValue({ user_id: 4, is_admin: 1 });
    const element = await AdminRootLayout({
      children: <div>{'admin-body'}</div>,
    });
    render(element);
    expect(screen.getByTestId('admin-layout')).toBeTruthy();
    expect(screen.getByText('admin-body')).toBeTruthy();
  });

  it.each([
    ['未登录', null],
    ['普通用户', { user_id: 100, is_admin: 0 }],
    ['超级版主', { user_id: 9195, is_admin: 2 }],
    ['版主', { user_id: 159, is_admin: 3 }],
    ['历史特殊组(-1)', { user_id: 4769, is_admin: -1 }],
  ])('%s 访问 /admin 返回 403', async (_label, currentUser) => {
    mockGetCurrentUser.mockResolvedValue(currentUser);
    const element = await AdminRootLayout({
      children: <div>{'admin-body'}</div>,
    });
    render(element);
    expect(screen.queryByTestId('admin-layout')).toBeNull();
    expect(screen.getByText('403')).toBeTruthy();
    expect(screen.getByText('no_permission')).toBeTruthy();
  });
});
