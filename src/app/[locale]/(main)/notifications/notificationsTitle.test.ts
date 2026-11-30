import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const LOCALES = [
  'zh-CN',
  'zh-TW',
  'en-US',
  'ja-JP',
  'ru-RU',
  'de-DE',
  'vi-VN',
  'es-ES',
] as const;

/**
 * 后端 scriptlist 仓库 notification_svc/template/template.go 里 InAppSender.Title
 * 写的翻译 key。站内信标题在库里存的是 key 而不是渲染后的文本，前端
 * NotificationsClient 用 `t(item.title, item.params)` 翻译；这里列的 key 必须
 * 在 8 语种里都能查到，否则 next-intl 会把 `notifications.<key>` 原样吐到页面上。
 * 后端新增带 Title 的通知类型时同步加到这里。
 */
const IN_APP_TITLE_KEYS = ['script.score.title'] as const;

const REPO_ROOT = path.resolve(__dirname, '../../../../..');

function messages(locale: string): Record<string, any> {
  const file = path.join(
    REPO_ROOT,
    'public/locales',
    locale,
    'translations.json',
  );
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function resolve(obj: Record<string, any>, path: string): unknown {
  return path.split('.').reduce<any>((acc, part) => acc?.[part], obj);
}

describe('notifications 站内信标题 key', () => {
  const byLocale = Object.fromEntries(
    LOCALES.map((locale) => [locale, messages(locale)]),
  );

  it.each(LOCALES)(
    '%s 的每个 InApp 标题 key 都能解析到非空字符串',
    (locale) => {
      for (const key of IN_APP_TITLE_KEYS) {
        const value = resolve(byLocale[locale].notifications, key);
        expect(value, `${locale}.notifications.${key}`).toBeTypeOf('string');
        expect((value as string).trim().length).toBeGreaterThan(0);
      }
    },
  );

  it.each(LOCALES)('%s 的标题 key 至少插值脚本名 {name}', (locale) => {
    for (const key of IN_APP_TITLE_KEYS) {
      const value = resolve(byLocale[locale].notifications, key) as string;
      // ICU 里单花括号才是插值；`'{name}'` 转义后是字面量，不算
      expect(
        value.includes('{name}'),
        `${locale}.notifications.${key}: ${value}`,
      ).toBe(true);
    }
  });

  it('非英语种不是英文占位（本项目没有 Crowdin，必须直接翻译）', () => {
    const en = resolve(byLocale['en-US'].notifications, IN_APP_TITLE_KEYS[0]);
    for (const locale of LOCALES.filter((l) => l !== 'en-US')) {
      const value = resolve(
        byLocale[locale].notifications,
        IN_APP_TITLE_KEYS[0],
      );
      expect(value, locale).not.toBe(en);
    }
  });
});
