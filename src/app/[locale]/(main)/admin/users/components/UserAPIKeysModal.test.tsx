/** @vitest-environment jsdom */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import UserAPIKeysModal from './UserAPIKeysModal';
import type { UserItem } from '@/lib/api/services/admin';
import type { APIKeyItem } from '@/lib/api/services/user';

const listUserAPIKeys = vi.fn();
const revokeUserAPIKey = vi.fn();

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, params?: Record<string, unknown>) =>
    params ? `${key}:${JSON.stringify(params)}` : key,
}));

vi.mock('@/lib/api/services/admin', () => ({
  adminService: {
    listUserAPIKeys: (...args: unknown[]) => listUserAPIKeys(...args),
    revokeUserAPIKey: (...args: unknown[]) => revokeUserAPIKey(...args),
  },
}));

vi.mock('antd', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  message: { success: vi.fn(), error: vi.fn() },
}));

const targetUser: UserItem = {
  id: 42,
  username: 'alice',
  email: 'alice@example.com',
  register_ip: '127.0.0.1',
  ip_location: '',
  avatar: '',
  status: 1,
  admin_level: 0,
  createtime: 1700000000,
};

const sampleKeys: APIKeyItem[] = [
  {
    id: 101,
    name: 'Active Script Bot',
    key_prefix: 'sc_pat_aaaabbbb',
    scopes: ['script:read', 'script:write'],
    status: 'active',
    expires_at: 0,
    last_used_at: 1764000000,
    last_used_ip: '198.51.100.7',
    createtime: 1760000000,
    updatetime: 1760000000,
  },
  {
    id: 102,
    name: 'Revoked Bot',
    key_prefix: 'sc_pat_ccccdddd',
    scopes: ['user:read'],
    status: 'revoked',
    expires_at: 0,
    last_used_at: 0,
    last_used_ip: '',
    createtime: 1750000000,
    updatetime: 1755000000,
  },
];

describe('UserAPIKeysModal', () => {
  beforeEach(() => {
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
    vi.clearAllMocks();
    listUserAPIKeys.mockResolvedValue({ list: sampleKeys });
    revokeUserAPIKey.mockResolvedValue(undefined);
  });

  afterEach(cleanup);

  it('加载用户 API Key 列表，仅启用中的 Key 提供强行吊销按钮并支持吊销', async () => {
    render(<UserAPIKeysModal user={targetUser} onClose={vi.fn()} />);

    await waitFor(() => {
      expect(listUserAPIKeys).toHaveBeenCalledWith(42);
      expect(screen.getByText('Active Script Bot')).toBeTruthy();
    });

    expect(screen.getByText('sc_pat_aaaabbbb••••••••')).toBeTruthy();
    expect(screen.getByText('Revoked Bot')).toBeTruthy();

    // 只有 1 条启用中 Key，因此只有 1 个强行吊销按钮
    const revokeBtns = screen.getAllByRole('button', {
      name: /api_keys_revoke_action/i,
    });
    expect(revokeBtns).toHaveLength(1);

    // 点击强行吊销并填写原因确认
    fireEvent.click(revokeBtns[0]);
    await waitFor(() => {
      expect(
        screen.getByPlaceholderText('api_keys_revoke_reason_placeholder'),
      ).toBeTruthy();
    });
    fireEvent.change(
      screen.getByPlaceholderText('api_keys_revoke_reason_placeholder'),
      { target: { value: 'key leaked publicly' } },
    );

    const confirmButtons = screen.getAllByRole('button', {
      name: /api_keys_revoke_action/i,
    });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(revokeUserAPIKey).toHaveBeenCalledWith(
        42,
        101,
        'key leaked publicly',
      );
    });
  });
});
