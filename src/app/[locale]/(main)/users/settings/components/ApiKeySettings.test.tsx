/** @vitest-environment jsdom */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ApiKeySettings from './ApiKeySettings';
import type { APIKeyItem } from '@/lib/api/services/user';

const listAPIKeys = vi.fn();
const createAPIKey = vi.fn();
const updateAPIKey = vi.fn();
const deleteAPIKey = vi.fn();

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, params?: Record<string, unknown>) =>
    params ? `${key}:${JSON.stringify(params)}` : key,
}));

vi.mock('@/lib/api/services/user', () => ({
  userService: {
    listAPIKeys: (...args: unknown[]) => listAPIKeys(...args),
    createAPIKey: (...args: unknown[]) => createAPIKey(...args),
    updateAPIKey: (...args: unknown[]) => updateAPIKey(...args),
    deleteAPIKey: (...args: unknown[]) => deleteAPIKey(...args),
  },
}));

vi.mock('antd', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  message: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

const sampleKeys: APIKeyItem[] = [
  {
    id: 1,
    name: 'CI Publish Bot',
    key_prefix: 'sc_pat_7k9m2p4q',
    scopes: ['script:read', 'script:write'],
    status: 'active',
    expires_at: 0,
    last_used_at: 1764000000,
    last_used_ip: '203.0.113.10',
    createtime: 1760000000,
    updatetime: 1760000000,
  },
  {
    id: 2,
    name: 'Old Revoked Key',
    key_prefix: 'sc_pat_11223344',
    scopes: ['user:read'],
    status: 'revoked',
    expires_at: 0,
    last_used_at: 0,
    last_used_ip: '',
    createtime: 1750000000,
    updatetime: 1755000000,
  },
];

describe('ApiKeySettings', () => {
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
    listAPIKeys.mockResolvedValue({
      list: sampleKeys,
      available_scopes: [
        'user:read',
        'script:read',
        'script:write',
        'issue:read',
        'issue:write',
      ],
    });
  });

  afterEach(cleanup);

  it('加载并展示 API Key 列表，普通用户创建弹窗不暴露管理权限', async () => {
    render(<ApiKeySettings />);

    await waitFor(() => {
      expect(screen.getByText('CI Publish Bot')).toBeTruthy();
    });
    expect(screen.getByText('sc_pat_7k9m2p4q••••••••')).toBeTruthy();
    expect(screen.getByText('Old Revoked Key')).toBeTruthy();

    // 打开创建弹窗
    fireEvent.click(screen.getByRole('button', { name: /create_button/i }));
    await waitFor(() => {
      expect(screen.getByText('create_modal_title')).toBeTruthy();
    });

    // 普通用户能看到基础权限，但绝不能看到 admin / moderation 权限
    expect(screen.getByText('scope_group_basic')).toBeTruthy();
    expect(screen.queryByText('scope_group_privileged')).toBeNull();
    expect(screen.queryByText('admin:write')).toBeNull();
    expect(screen.queryByText('moderation:write')).toBeNull();
  });

  it('支持创建永不过期 API Key，一次性展示明文并在关闭后清除', async () => {
    const newSecret = 'sc_pat_newpref1_1234567890abcdef1234567890abcdef';
    createAPIKey.mockResolvedValue({
      item: {
        id: 3,
        name: 'Permanent CLI',
        key_prefix: 'sc_pat_newpref1',
        scopes: ['user:read', 'script:read'],
        status: 'active',
        expires_at: 0,
        last_used_at: 0,
        last_used_ip: '',
        createtime: 1764100000,
        updatetime: 1764100000,
      },
      api_key: newSecret,
    });

    render(<ApiKeySettings />);
    await waitFor(() => {
      expect(screen.getByText('CI Publish Bot')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /create_button/i }));
    await waitFor(() => {
      expect(
        screen.getByPlaceholderText('field_name_placeholder'),
      ).toBeTruthy();
    });

    fireEvent.change(screen.getByPlaceholderText('field_name_placeholder'), {
      target: { value: 'Permanent CLI' },
    });
    // 点击永不过期按钮
    fireEvent.click(screen.getByRole('button', { name: 'expiry_never' }));
    fireEvent.click(screen.getByRole('button', { name: 'create_submit' }));

    await waitFor(() => {
      expect(createAPIKey).toHaveBeenCalledWith({
        name: 'Permanent CLI',
        scopes: ['user:read', 'script:read'],
        expires_in_days: 0,
      });
    });

    // 一次性明文展示弹窗显示完整 key
    await waitFor(() => {
      expect(screen.getByText(newSecret)).toBeTruthy();
    });

    // 关闭弹窗后明文从 DOM 移除
    fireEvent.click(screen.getByRole('button', { name: 'reveal_done' }));
    await waitFor(() => {
      expect(screen.queryByText(newSecret)).toBeNull();
    });
  });

  it('管理员视角在创建弹窗中可见审核与管理权限分组', async () => {
    listAPIKeys.mockResolvedValue({
      list: [],
      available_scopes: [
        'user:read',
        'script:read',
        'script:write',
        'issue:read',
        'issue:write',
        'moderation:read',
        'moderation:write',
        'admin:read',
        'admin:write',
      ],
    });

    render(<ApiKeySettings />);
    await waitFor(() => {
      expect(screen.getByText('empty_initial')).toBeTruthy();
    });

    fireEvent.click(
      screen.getAllByRole('button', { name: /create_button/i })[0],
    );
    await waitFor(() => {
      expect(screen.getByText('scope_group_privileged')).toBeTruthy();
    });
    expect(screen.getByText('admin:read')).toBeTruthy();
    expect(screen.getByText('admin:write')).toBeTruthy();
    expect(screen.getByText('moderation:read')).toBeTruthy();
    expect(screen.getByText('moderation:write')).toBeTruthy();
  });
});
