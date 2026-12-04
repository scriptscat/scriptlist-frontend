/** @vitest-environment jsdom */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SystemConfigClient from './SystemConfigClient';
import type { SystemConfigItem } from '@/lib/api/services/admin';
import { APIError } from '@/types/api';

const getSystemConfigs = vi.fn();
const updateSystemConfigs = vi.fn();
const getMigrateAvatarStatus = vi.fn();
const messageError = vi.fn();

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, params?: Record<string, unknown>) =>
    params ? `${key}:${JSON.stringify(params)}` : key,
}));

vi.mock('@/lib/api/services/admin', () => ({
  adminService: {
    getSystemConfigs: (...args: unknown[]) => getSystemConfigs(...args),
    updateSystemConfigs: (...args: unknown[]) => updateSystemConfigs(...args),
    getMigrateAvatarStatus: (...args: unknown[]) =>
      getMigrateAvatarStatus(...args),
  },
}));

vi.mock('@/lib/api/services/scripts', () => ({
  scriptService: { migrateEs: vi.fn() },
}));

vi.mock('antd', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  message: {
    success: vi.fn(),
    error: (...args: unknown[]) => messageError(...args),
    info: vi.fn(),
  },
}));

const externalLinkConfigs = (
  whitelist: string,
  enabled = 'true',
): SystemConfigItem[] => [
  { key: 'external_link.enabled', value: enabled },
  { key: 'external_link.whitelist', value: whitelist },
];

async function renderCard(configs: SystemConfigItem[]) {
  getSystemConfigs.mockResolvedValue({ configs });
  render(<SystemConfigClient />);
  await screen.findByText('external_link_title');
  const title = screen.getByText('external_link_title');
  const card = title.closest('.ant-card');
  if (!card) {
    throw new Error('external link card not found');
  }
  return within(card as HTMLElement);
}

const saveCard = async (card: ReturnType<typeof within>) => {
  fireEvent.click(card.getByRole('button', { name: 'save_button' }));
};

describe('SystemConfigClient 外部链接白名单卡片', () => {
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
    getMigrateAvatarStatus.mockResolvedValue({ running: false });
    updateSystemConfigs.mockResolvedValue(undefined);
  });

  afterEach(cleanup);

  it('开关与多行白名单读取已保存的配置，并带说明文案', async () => {
    const card = await renderCard(externalLinkConfigs('github.com'));

    expect(card.getByRole('switch').getAttribute('aria-checked')).toBe('true');
    expect((card.getByRole('textbox') as HTMLTextAreaElement).value).toBe(
      'github.com',
    );
    expect(card.getByText('external_link_enabled_extra')).toBeTruthy();
    expect(card.getByText('external_link_whitelist_extra')).toBeTruthy();
  });

  it('非法行阻止保存，并在卡片内提示行号与原值', async () => {
    const card = await renderCard(
      externalLinkConfigs('github.com\nhttps://bad entry'),
    );

    await saveCard(card);

    const expected =
      'external_link_invalid_line:{"line":2,"value":"https://bad entry"}';
    await waitFor(() => {
      expect(card.getByText(expected)).toBeTruthy();
    });
    expect(updateSystemConfigs).not.toHaveBeenCalled();
  });

  it('修改白名单后清除上一次的行内错误', async () => {
    const card = await renderCard(externalLinkConfigs('*.github.com'));

    await saveCard(card);
    const expected =
      'external_link_invalid_line:{"line":1,"value":"*.github.com"}';
    await waitFor(() => {
      expect(card.getByText(expected)).toBeTruthy();
    });

    fireEvent.change(card.getByRole('textbox'), {
      target: { value: 'github.com' },
    });

    await waitFor(() => {
      expect(card.queryByText(expected)).toBeNull();
    });
  });

  it('合法名单保存规整后的值（小写、去重、忽略空行）', async () => {
    const card = await renderCard(
      externalLinkConfigs('GitHub.com\n\ngist.github.com\ngithub.com '),
    );

    await saveCard(card);

    await waitFor(() => {
      expect(updateSystemConfigs).toHaveBeenCalledWith([
        { key: 'external_link.enabled', value: 'true' },
        {
          key: 'external_link.whitelist',
          value: 'github.com\ngist.github.com',
        },
      ]);
    });
  });

  it('配置缺失时默认开启、空名单，保存也按默认值提交', async () => {
    const card = await renderCard([]);

    expect(card.getByRole('switch').getAttribute('aria-checked')).toBe('true');
    expect((card.getByRole('textbox') as HTMLTextAreaElement).value).toBe('');

    await saveCard(card);

    await waitFor(() => {
      expect(updateSystemConfigs).toHaveBeenCalledWith([
        { key: 'external_link.enabled', value: 'true' },
        { key: 'external_link.whitelist', value: '' },
      ]);
    });
  });

  it('关闭开关后提交 false', async () => {
    const card = await renderCard(externalLinkConfigs('github.com'));

    fireEvent.click(card.getByRole('switch'));
    await waitFor(() => {
      expect(card.getByRole('switch').getAttribute('aria-checked')).toBe(
        'false',
      );
    });

    await saveCard(card);

    await waitFor(() => {
      expect(updateSystemConfigs).toHaveBeenCalledWith([
        { key: 'external_link.enabled', value: 'false' },
        { key: 'external_link.whitelist', value: 'github.com' },
      ]);
    });
  });

  it('后端拒绝时展示后端返回的错误信息', async () => {
    const card = await renderCard(externalLinkConfigs('github.com'));
    updateSystemConfigs.mockRejectedValue(
      new APIError(400, -1, '第 1 行「bad」不是有效域名'),
    );

    await saveCard(card);

    await waitFor(() => {
      expect(messageError).toHaveBeenCalledWith('第 1 行「bad」不是有效域名');
    });
  });
});
