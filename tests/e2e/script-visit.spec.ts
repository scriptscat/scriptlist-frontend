import { expect, test } from '@playwright/test';

const API = `http://127.0.0.1:${process.env.E2E_API_PORT || 3101}`;

interface Visit {
  path: string;
  forwardedFor?: string;
  userAgent?: string;
  cookie?: string;
}

// 后端只把「同一 IP 近 1 小时访问过详情页」的下载计入安装量。访问上报失败不影响页面，
// 只能在后端一侧观察；它跑在 Next 的 after() 里，mock 掉运行时的单测测不出来。
test('opening a script detail page reports the visit to the backend', async ({
  request,
}) => {
  const userAgent = `e2e-visit-${Date.now()}`;

  const response = await request.get('/zh-CN/script-show-page/1', {
    headers: {
      'User-Agent': userAgent,
      'X-Forwarded-For': '203.0.113.7',
      Cookie: 'login_id=e2e-login; token=e2e-token; unrelated=secret',
    },
  });
  expect(response.ok()).toBe(true);

  const reported = async () => {
    const visits: Visit[] = await (
      await request.get(`${API}/__e2e__/visits`)
    ).json();
    return visits.filter((visit) => visit.userAgent === userAgent);
  };

  await expect.poll(reported).toHaveLength(1);
  const [visit] = await reported();
  expect(visit.path).toBe('/scripts/1/visit');
  // 与直接下载时后端看到的访客 IP 一致，门控才能对上
  expect(visit.forwardedFor?.split(',')[0].trim()).toBe('203.0.113.7');
  // 私有脚本的访问上报需要登录态；只转发认证 cookie
  expect(visit.cookie).toBe('login_id=e2e-login; token=e2e-token');
});
