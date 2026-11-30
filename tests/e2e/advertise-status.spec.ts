import { expect, test } from '@playwright/test';
import { addLoginCookies } from './mobile';

// mock-api 的广告列表里有一半条目 end_at 取 `now - 3600`（排期已过），
// 另有一部分 enabled=false。这里只验证管理端「状态」列把这两种情况分开显示。
test.describe('admin advertise 状态列', () => {
  test.beforeEach(async ({ context }) => {
    await addLoginCookies(context);
  });

  test('排期已过的条目标记为已过期，不再显示为启用', async ({ page }) => {
    await page.goto('/zh-CN/admin/advertise', {
      waitUntil: 'domcontentloaded',
    });

    const rows = page.locator('.ant-table-row');
    await expect(rows).toHaveCount(8);

    // 至少有一条过期条目
    await expect(
      page.locator('.ant-table-row', { hasText: '已过期' }).first(),
    ).toBeVisible();

    // 显示「已过期」的条目不应再出现「启用」——启用标记会让人误以为还在投放
    for (const row of await page
      .locator('.ant-table-row', { hasText: '已过期' })
      .all()) {
      await expect(row.getByText('启用', { exact: true })).toHaveCount(0);
    }

    // 停用但未过期的条目仍然显示「禁用」
    await expect(
      page.locator('.ant-table-row', { hasText: '禁用' }).first(),
    ).toBeVisible();
  });
});
