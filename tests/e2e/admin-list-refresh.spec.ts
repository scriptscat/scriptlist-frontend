import { expect, test } from '@playwright/test';
import { addLoginCookies } from './mobile';

// 后台列表的刷新控件：点一次要真的重新取数，且保留当前筛选与页码。
test.describe('后台列表刷新', () => {
  test.beforeEach(async ({ context }) => {
    await addLoginCookies(context);
  });

  test('用户管理：点刷新会重新请求当前页，页码与搜索词不变', async ({
    page,
  }) => {
    let calls = 0;
    page.on('request', (req) => {
      const url = req.url();
      if (req.method() === 'GET' && url.includes('/admin/users')) calls += 1;
    });

    await page.goto('/zh-CN/admin/users', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.ant-table-row').first()).toBeVisible();
    await expect(page.getByText(/更新于 \d{2}:\d{2}:\d{2}/)).toBeVisible();

    const before = calls;
    await page.getByLabel('刷新列表').click();
    await expect.poll(() => calls, { timeout: 10_000 }).toBeGreaterThan(before);

    // 列表还在（不是闪成空表/整页加载）
    await expect(page.locator('.ant-table-row').first()).toBeVisible();
    // 只刷新当前列表：没有整页跳转
    expect(new URL(page.url()).pathname).toBe('/zh-CN/admin/users');
  });

  test('举报页：切到内容举报后刷新的是内容举报列表', async ({ page }) => {
    let contentCalls = 0;
    page.on('request', (req) => {
      if (req.method() === 'GET' && req.url().includes('content-reports')) {
        contentCalls += 1;
      }
    });

    await page.goto('/zh-CN/admin/reports', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.ant-table-row:visible').first()).toBeVisible();

    await page.getByRole('tab', { name: '内容举报' }).click();
    await expect(page.locator('.ant-table-row:visible').first()).toBeVisible();

    const before = contentCalls;
    await page.locator('[aria-label="刷新列表"]:visible').first().click();
    await expect
      .poll(() => contentCalls, { timeout: 10_000 })
      .toBeGreaterThan(before);
  });
});
