import SettingsClient from './components/SettingsClient';
import { userService } from '@/lib/api/services/user';
import { redirect } from '@/i18n/routing';
import { PageIntlProvider } from '@/components/PageIntlProvider';
export { noindexMetadata as metadata } from '@/lib/seo/robots';

interface SettingsPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ tab?: string }>;
}

export default async function SettingsPage({
  params,
  searchParams,
}: SettingsPageProps) {
  const { locale } = await params;
  const { tab } = await searchParams;

  // 设置页整页都依赖登录态，先单独判定当前用户：未登录直接跳登录页并带回跳地址。
  // 不能塞进下面的 Promise.all——webhook/config 接口未登录返回 401 会让 SSR 抛错，
  // 用户看到的是 500 错误页而不是登录页。
  const currentUser = await userService.getCurrentUser();
  if (!currentUser) {
    const target = tab
      ? `/users/settings?tab=${encodeURIComponent(tab)}`
      : '/users/settings';
    redirect({ href: `/login?redirect=${encodeURIComponent(target)}`, locale });
    // redirect 内部抛 NEXT_REDIRECT，走不到这里；显式 return 只用于把 currentUser 收窄成非空。
    return null;
  }

  // 在服务端并行获取数据
  const [webhookData, notificationConfig] = await Promise.all([
    userService.getWebhook(),
    userService.getUserConfig(),
  ]);

  return (
    <PageIntlProvider namespaces={['user']}>
      {/* 不放 <Suspense>：三个请求已在上面 Promise.all 完成，
          SettingsClient 是不会挂起的客户端组件，fallback 永远不会渲染。 */}
      <SettingsClient
        initialTab={tab}
        initialWebhookToken={webhookData.token}
        initialNotificationConfig={notificationConfig.notify}
        userStatus={currentUser.status}
        deactivateAt={currentUser.deactivate_at}
      />
    </PageIntlProvider>
  );
}
