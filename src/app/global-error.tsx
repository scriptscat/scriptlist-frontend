'use client';

import { useEffect, useState } from 'react';
import { languageMap } from '@/i18n/routing';
import { reportClientError } from '@/lib/error-report/client';
import { classifyClientError } from '@/lib/error-report/classify';
import type { ClientErrorCategory } from '@/lib/error-report/classify';
import {
  generateErrorId,
  localeFromPath,
  requestDetail,
} from '@/lib/error-report/core';

// 根布局崩溃时 next-intl 的 Provider 和全局样式都不在了，这里只能自带文案与内联样式。
// 英文作兜底，再按路径里的语言去取与路由错误页相同的翻译（error.<类别>_title 等）。
const FALLBACK_CATEGORY_TEXT: Record<
  ClientErrorCategory,
  { title: string; description: string }
> = {
  network: {
    title: 'Network connection lost',
    description:
      'The connection dropped while the page was loading. This is usually caused by an unstable network.',
  },
  chunk: {
    title: 'Page resources failed to load',
    description:
      'The site may have just been updated, or an unstable network kept some files from loading. Refreshing the page usually fixes it.',
  },
  dom: {
    title: 'Page display conflict',
    description:
      'The page was modified by browser translation, an extension, or a userscript running on this site, which broke the display.',
  },
  server: {
    title: 'Something went wrong on our server',
    description:
      'The server hit an error while generating this page. We have received the error report automatically.',
  },
  unknown: {
    title: 'Something went wrong',
    description:
      'The page ran into an unexpected error. We have received the error report automatically.',
  },
};

const FALLBACK_COMMON = {
  errorId: 'Error ID',
  home: 'Back to Home',
  refresh: 'Refresh Page',
  reload: 'Reload',
};

type ViewText = typeof FALLBACK_COMMON & { title: string; description: string };

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  const [errorId] = useState(generateErrorId);
  const category = classifyClientError(error);
  // 语言与文案一起在翻译取回后才切换；取不回来就保持英文兜底
  const [view, setView] = useState<{ locale?: string; text: ViewText }>({
    text: { ...FALLBACK_COMMON, ...FALLBACK_CATEGORY_TEXT[category] },
  });
  const { locale, text } = view;

  useEffect(() => {
    console.error('Application error:', error);

    reportClientError({
      kind: 'boundary',
      message: error.message,
      stack: error.stack,
      digest: error.digest,
      errorId,
      detail: [requestDetail(error), `category=${category}`]
        .filter(Boolean)
        .join(' '),
    });
  }, [error, errorId, category]);

  useEffect(() => {
    const current = localeFromPath(window.location.pathname);
    const tag = current && languageMap[current]?.locale;
    if (!current || !tag) {
      return;
    }
    fetch(`/locales/${tag}/translations.json`)
      .then((resp) => resp.json())
      .then((messages) => {
        const e = messages?.error ?? {};
        const fallback = FALLBACK_CATEGORY_TEXT[category];
        setView({
          locale: current,
          text: {
            title: e[`${category}_title`] ?? fallback.title,
            description: e[`${category}_description`] ?? fallback.description,
            errorId: e.error_id ?? FALLBACK_COMMON.errorId,
            home: e.back_to_home ?? FALLBACK_COMMON.home,
            refresh: e.refresh_page ?? FALLBACK_COMMON.refresh,
            reload: e.reload ?? FALLBACK_COMMON.reload,
          },
        });
      })
      .catch(() => {});
  }, [category]);

  return (
    <html lang={locale ?? 'en'}>
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
          colorScheme: 'light dark',
          fontFamily: 'system-ui, sans-serif',
          textAlign: 'center',
        }}
      >
        <main style={{ maxWidth: 560 }}>
          <h1 style={{ fontSize: 24 }}>{text.title}</h1>
          <p style={{ opacity: 0.75 }}>{text.description}</p>
          <p style={{ opacity: 0.75 }}>
            {`${text.errorId}: ${errorId} · ${category}${
              category === 'server' ? ' 500' : ''
            }`}
          </p>
          <p style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
            {/* 根布局已崩溃，客户端路由不可用，只能整页跳转 */}
            <a href={locale ? `/${locale}` : '/'}>{text.home}</a>
            <button type="button" onClick={() => window.location.reload()}>
              {category === 'network' ? text.reload : text.refresh}
            </button>
          </p>
        </main>
      </body>
    </html>
  );
}
