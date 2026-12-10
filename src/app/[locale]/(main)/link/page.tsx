import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import ExportOutlined from '@ant-design/icons/ExportOutlined';
import LockOutlined from '@ant-design/icons/LockOutlined';
import StopOutlined from '@ant-design/icons/StopOutlined';
import UnlockOutlined from '@ant-design/icons/UnlockOutlined';
import { parseLinkTarget } from '@/lib/external-link/target';
import { noindexRobots } from '@/lib/seo/robots';
import { BackButton } from './components/BackButton';
import { CopyAddressButton } from './components/CopyAddressButton';

interface LinkPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ target?: string | string[] }>;
}

export async function generateMetadata({
  params,
}: Pick<LinkPageProps, 'params'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'link' });
  return {
    title: `${t('title')} | ScriptCat`,
    robots: noindexRobots,
  };
}

/**
 * 完整地址拆成「协议（含账号）」「主机名」「端口 + 路径 + 查询串 + 锚点」，
 * 让主机名单独加粗。用 URL 解析器重建而不是在字符串里找子串：
 * 带账号的地址（`https://user:pass@host/`）里主机名可能先出现在账号段。
 */
function splitTargetUrl(url: string): {
  prefix: string;
  host: string;
  suffix: string;
} {
  const parsed = new URL(url);
  const credentials = parsed.username
    ? `${parsed.username}${parsed.password ? `:${parsed.password}` : ''}@`
    : '';
  return {
    prefix: `${parsed.protocol}//${credentials}`,
    host: parsed.hostname,
    suffix: `${parsed.port ? `:${parsed.port}` : ''}${parsed.pathname}${parsed.search}${parsed.hash}`,
  };
}

/** 页面外框：图标徽标 + 标题 + 副标题，正常态与无效态共用。 */
function LinkCard({
  tone,
  icon,
  title,
  subtitle,
  children,
}: {
  tone: 'blue' | 'red';
  icon: ReactNode;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-[560px] px-4 py-10 md:py-16">
      <section className="rounded-xl border border-app-primary bg-app-elevated p-5 md:p-8">
        <header className="mb-5 flex items-start gap-3.5">
          <span
            aria-hidden
            className={`inline-flex h-11 w-11 flex-none items-center justify-center rounded-full text-lg ${
              tone === 'blue'
                ? 'bg-[rgb(var(--primary-500)/0.1)] text-[rgb(var(--primary-500))]'
                : 'bg-red-500/10 text-red-600 dark:text-red-400'
            }`}
          >
            {icon}
          </span>
          <div className="min-w-0">
            <h1 className="text-lg font-semibold text-app-primary md:text-xl">
              {title}
            </h1>
            <p className="mt-1 text-sm text-app-secondary">{subtitle}</p>
          </div>
        </header>
        {children}
      </section>
    </div>
  );
}

/**
 * 外链跳转中间页。链接改写（task 2）把白名单外的外链指向这里；
 * 页面不读白名单也不读总开关，永远先展示提示，不做自动跳转 —— `/link`
 * 因此不会成为开放重定向。
 *
 * 「继续访问」在服务端渲染成一个普通 `<a>`，不依赖 JS 就能用；
 * 只有「复制」和「返回」需要客户端组件。
 */
export default async function LinkPage({ searchParams }: LinkPageProps) {
  const t = await getTranslations('link');
  const { target } = await searchParams;
  const parsed = parseLinkTarget(Array.isArray(target) ? target[0] : target);

  if (!parsed.valid) {
    return (
      <LinkCard
        tone="red"
        icon={<StopOutlined />}
        title={t('invalid_title')}
        subtitle={t('invalid_subtitle')}
      >
        {/* 原始内容只作为文本展示：React 会转义，页面没有任何打开它的入口。 */}
        <div className="rounded-lg border border-app-primary bg-app-secondary p-3.5 font-mono text-xs break-all text-app-primary">
          {parsed.raw}
        </div>
        <div className="mt-5 flex md:justify-end">
          <BackButton label={t('invalid_back')} className="w-full md:w-auto" />
        </div>
      </LinkCard>
    );
  }

  const { prefix, host, suffix } = splitTargetUrl(parsed.url);

  return (
    <LinkCard
      tone="blue"
      icon={<ExportOutlined />}
      title={t('title')}
      subtitle={t('subtitle')}
    >
      <div className="rounded-lg border border-app-primary bg-app-secondary p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-base font-semibold text-app-primary">
            <span
              className="inline-flex items-center text-app-secondary"
              title={parsed.https ? t('https_label') : t('http_label')}
            >
              {parsed.https ? (
                <LockOutlined aria-hidden />
              ) : (
                <UnlockOutlined aria-hidden />
              )}
              <span className="sr-only">
                {parsed.https ? t('https_label') : t('http_label')}
              </span>
            </span>
            <strong className="break-all">{parsed.host}</strong>
          </div>
          <CopyAddressButton
            text={parsed.url}
            label={t('copy')}
            copiedLabel={t('copied')}
            failedLabel={t('copy_failed')}
          />
        </div>
        <div
          data-testid="link-target-url"
          className="mt-1.5 font-mono text-xs break-all text-app-secondary"
        >
          {prefix}
          <strong className="font-semibold text-app-primary">{host}</strong>
          {suffix}
        </div>
      </div>

      <p className="mt-4 mb-5 text-xs text-app-tertiary">{t('disclaimer')}</p>

      <div
        data-testid="link-actions"
        className="flex flex-col-reverse gap-2.5 md:flex-row md:justify-end"
      >
        <BackButton label={t('back')} className="w-full md:w-auto" />
        {/*
          颜色和焦点环（含 offset）带 `!`：antd 的全局 `a` 规则（`antd.generated.css` 里
          `:where(.css-…) a { color: …; background-color: transparent; outline: none }`，
          以及 `a:focus-visible { outline-offset: 1px }`）没有放进 `@layer`，而未分层声明
          优先于 Tailwind 的 `@layer utilities`（与选择器权重无关）。不加 `!` 这个链接会
          退化成普通文字链接、焦点环也不可见或贴边。
        */}
        <a
          href={parsed.url}
          rel="noopener noreferrer nofollow"
          className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-transparent !bg-[rgb(var(--primary-500))] px-4 text-sm font-medium !text-[rgb(var(--text-inverse))] hover:!bg-[rgb(var(--primary-600))] focus-visible:!outline-2 focus-visible:!outline-offset-2 focus-visible:!outline-[rgb(var(--border-focus))] md:w-auto"
        >
          {t('continue')}
          <ExportOutlined aria-hidden />
        </a>
      </div>
    </LinkCard>
  );
}
