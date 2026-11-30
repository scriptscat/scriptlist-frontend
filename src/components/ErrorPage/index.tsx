'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Button, Card, Tag, message } from 'antd';
import {
  BulbOutlined,
  CloudServerOutlined,
  CloudSyncOutlined,
  CopyOutlined,
  DisconnectOutlined,
  ExclamationCircleOutlined,
  FileSearchOutlined,
  GithubOutlined,
  HomeOutlined,
  InfoCircleOutlined,
  LockOutlined,
  MessageOutlined,
  ReloadOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import type { ReactNode } from 'react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useRouter } from '@/i18n/routing';
import { generateErrorId } from '@/lib/error-report/core';
import type { ClientErrorCategory } from '@/lib/error-report/classify';

interface ErrorPageProps {
  /** HTTP 状态码（服务端拿到的接口错误）；未传 `category` 时据此选择展示 */
  statusCode?: number;
  /** 前端错误的分类；error boundary 传入 */
  category?: ClientErrorCategory;
  title?: string;
  subtitle?: string;
  description?: string;
  showErrorDetails?: boolean;
  showFeedback?: boolean;
  error?: Error & { digest?: string };
  /** 已上报的错误 ID；不传则只在本页生成一个用于展示 */
  errorId?: string;
}

type Variant = ClientErrorCategory | '404' | '403' | '401';

interface VariantConfig {
  icon: ReactNode;
  tone: Tone;
  /** 「可以试试」条数，对应 `<variant>_tip_<n>` */
  tips: number;
  /** 主按钮文案 */
  primary: 'reload' | 'refresh_page';
  /** 类型标签后附带的状态码 */
  code?: number;
}

type Tone = 'blue' | 'amber' | 'red' | 'gray';

/** 图标底色（深浅主题都用半透明色） */
const TONE_CLASS: Record<Tone, string> = {
  blue: 'bg-[rgb(var(--primary-500)/0.1)] text-[rgb(var(--primary-500))]',
  amber: 'bg-amber-500/15 text-amber-600',
  red: 'bg-red-500/10 text-red-600',
  gray: 'bg-neutral-500/10 text-app-secondary',
};

const TAG_COLOR: Record<Tone, string> = {
  blue: 'blue',
  amber: 'gold',
  red: 'red',
  gray: 'default',
};

const VARIANTS: Record<Variant, VariantConfig> = {
  network: {
    icon: <DisconnectOutlined />,
    tone: 'blue',
    tips: 3,
    primary: 'reload',
  },
  chunk: {
    icon: <CloudSyncOutlined />,
    tone: 'amber',
    tips: 2,
    primary: 'refresh_page',
  },
  dom: {
    icon: <ToolOutlined />,
    tone: 'amber',
    tips: 3,
    primary: 'refresh_page',
  },
  server: {
    icon: <CloudServerOutlined />,
    tone: 'red',
    tips: 2,
    primary: 'refresh_page',
    code: 500,
  },
  unknown: {
    icon: <ExclamationCircleOutlined />,
    tone: 'gray',
    tips: 2,
    primary: 'refresh_page',
  },
  '404': {
    icon: <FileSearchOutlined />,
    tone: 'gray',
    tips: 0,
    primary: 'refresh_page',
    code: 404,
  },
  '403': {
    icon: <LockOutlined />,
    tone: 'amber',
    tips: 0,
    primary: 'refresh_page',
    code: 403,
  },
  '401': {
    icon: <LockOutlined />,
    tone: 'amber',
    tips: 0,
    primary: 'refresh_page',
    code: 401,
  },
};

const subscribeNever = () => () => {};

function resolveVariant(
  category: ClientErrorCategory | undefined,
  statusCode: number | undefined,
): Variant {
  if (category) {
    return category;
  }
  if (statusCode === 404 || statusCode === 403 || statusCode === 401) {
    return String(statusCode) as Variant;
  }
  if (statusCode !== undefined && statusCode >= 500) {
    return 'server';
  }
  return 'unknown';
}

/** 「<变体>_title」等文案 key：HTTP 状态沿用原有的 404_title 等 */
function textKey(variant: Variant, field: 'title' | 'description' | 'tag') {
  if (variant === '404' || variant === '403' || variant === '401') {
    return `${variant}_${field === 'tag' ? 'title' : field}`;
  }
  return `${variant}_${field}`;
}

export default function ErrorPage({
  statusCode,
  category,
  title,
  description,
  showErrorDetails = true,
  showFeedback = true,
  error,
  errorId: reportedErrorId,
}: ErrorPageProps) {
  const t = useTranslations('error');
  const locale = useLocale();
  const router = useRouter();
  const [generatedErrorId] = useState(generateErrorId);
  const errorId = reportedErrorId ?? generatedErrorId;

  const variant = resolveVariant(category, statusCode);
  const config = VARIANTS[variant];

  // 时间、地址、UA 只在浏览器里取：服务端渲染时没有，且时区不同会造成水合不一致
  const hydrated = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
  const [occurredAt] = useState(() => new Date());
  const env = hydrated
    ? { url: window.location.href, ua: navigator.userAgent }
    : { url: '', ua: '' };

  useEffect(() => {
    if (error) {
      console.error('Error details:', {
        errorId,
        variant,
        statusCode,
        error: error.message,
        stack: error.stack,
        digest: error.digest,
      });
    }
  }, [error, variant, statusCode, errorId]);

  const rawTraceId = (error as { traceId?: unknown } | undefined)?.traceId;
  const traceId = typeof rawTraceId === 'string' ? rawTraceId : undefined;

  const typeLabel = config.code
    ? `${t(textKey(variant, 'tag'))} ${config.code}`
    : t(textKey(variant, 'tag'));

  const techDetails = [
    `error_id: ${errorId}`,
    error?.message ? `message: ${error.message}` : undefined,
    error?.digest ? `digest: ${error.digest}` : undefined,
    // 接口失败时后端返回的 trace id：失败请求必定被采样，可直接在 Jaeger 里打开
    traceId ? `trace_id: ${traceId}` : undefined,
    `category: ${variant}`,
    process.env.NEXT_PUBLIC_BUILD_ID
      ? `build: ${process.env.NEXT_PUBLIC_BUILD_ID}`
      : undefined,
    env.url ? `url: ${env.url}` : undefined,
    hydrated ? `time: ${occurredAt.toISOString()}` : undefined,
    env.ua ? `ua: ${env.ua}` : undefined,
  ]
    .filter(Boolean)
    .join('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(techDetails);
      message.success(t('copy_success'));
    } catch {
      message.error(t('copy_failed'));
    }
  };

  const bold = (chunks: ReactNode) => (
    <b className="font-medium text-app-primary">{chunks}</b>
  );
  const tips = Array.from({ length: config.tips }, (_, i) =>
    t.rich(`${variant}_tip_${i + 1}`, { b: bold }),
  );

  return (
    <div className="flex min-h-[70vh] justify-center px-4 py-16">
      <div className="w-full max-w-[640px]">
        <div className="text-center">
          <div
            className={`mb-5 inline-flex h-[88px] w-[88px] items-center justify-center rounded-full text-[44px] ${TONE_CLASS[config.tone]}`}
          >
            {config.icon}
          </div>
          <h1 className="mb-2 text-2xl font-semibold text-app-primary">
            {title ?? t(textKey(variant, 'title'))}
          </h1>
          <p className="mx-auto mb-6 max-w-[520px] text-[15px] text-app-secondary">
            {description ?? t(textKey(variant, 'description'))}
          </p>
          <div className="mb-9 flex justify-center gap-3">
            <Button
              type="primary"
              icon={<ReloadOutlined />}
              onClick={() => window.location.reload()}
            >
              {t(config.primary)}
            </Button>
            <Button icon={<HomeOutlined />} onClick={() => router.push('/')}>
              {t('back_to_home')}
            </Button>
          </div>
        </div>

        {showErrorDetails && tips.length > 0 && (
          <Card
            className="!mb-4"
            title={
              <span className="flex items-center gap-1.5">
                <BulbOutlined />
                {t('suggestions_title')}
              </span>
            }
          >
            <ul className="m-0 list-disc pl-5 text-app-secondary">
              {tips.map((tip, i) => (
                <li key={i} className="my-1">
                  {tip}
                </li>
              ))}
            </ul>
          </Card>
        )}

        {showErrorDetails && (
          <Card
            className="!mb-4"
            title={
              <span className="flex items-center gap-1.5">
                <InfoCircleOutlined />
                {t('error_info_title')}
              </span>
            }
            extra={
              <Button
                type="link"
                size="small"
                icon={<CopyOutlined />}
                onClick={handleCopy}
              >
                {t('copy_error_info')}
              </Button>
            }
          >
            <dl className="m-0 grid grid-cols-[88px_1fr] gap-y-1.5 text-[13px]">
              <dt className="text-app-tertiary">{t('error_id')}</dt>
              <dd className="m-0 font-mono text-app-primary">{errorId}</dd>
              <dt className="text-app-tertiary">{t('error_type')}</dt>
              <dd className="m-0">
                <Tag color={TAG_COLOR[config.tone]} className="!m-0">
                  {typeLabel}
                </Tag>
              </dd>
              <dt className="text-app-tertiary">{t('error_time')}</dt>
              <dd className="m-0 text-app-primary">
                {hydrated
                  ? new Intl.DateTimeFormat(locale, {
                      dateStyle: 'medium',
                      timeStyle: 'medium',
                    }).format(occurredAt)
                  : ''}
              </dd>
            </dl>
            <details className="mt-3 border-t border-dashed border-app-primary pt-2.5">
              <summary className="cursor-pointer select-none text-[13px] text-app-secondary">
                {t('tech_details')}
              </summary>
              <pre
                data-testid="error-tech-details"
                className="mt-2.5 mb-0 whitespace-pre-wrap break-all rounded-md border border-app-primary bg-app-secondary px-3 py-2.5 font-mono text-xs text-app-primary"
              >
                {techDetails}
              </pre>
            </details>
          </Card>
        )}

        {showFeedback && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3.5 text-[13px] text-app-secondary">
            <span>{t('feedback_inline')}</span>
            <span className="flex gap-4">
              <a
                href="https://bbs.tampermonkey.net.cn"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1"
              >
                <MessageOutlined />
                {t('feedback_forum')}
              </a>
              <a
                href="https://github.com/scriptscat/scriptlist-frontend/issues"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1"
              >
                <GithubOutlined />
                {t('feedback_github')}
              </a>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
