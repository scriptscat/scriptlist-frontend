/**
 * 站内信标题渲染。
 *
 * 后端 notification_svc/template/template.go 里 InAppSender.Title 存的是翻译 key
 * （如 `script.score.title`），前端按用户语言翻译。但 2026-06 到修复前，
 * ScriptScore 类型的 Title 被渲染成了中文文本落库（`收到评分:[xxx]`），
 * 这批历史数据不走翻译，原样显示。
 *
 * 判定规则：只有形如 `a.b.c`（全小写字母/数字/下划线，至少一个点）的才当 key。
 * - key 存在 → 翻译 + 插值
 * - key 不存在 → 回显 key 本身（next-intl 默认兜底会拼成 `namespace.key`，更难看）
 * - 不是 key 格式 → 原样返回，不进 t()
 */
const TITLE_KEY_RE = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;

/** next-intl `useTranslations` 返回值里本函数用到的切片 */
export interface NotificationTitleTranslator {
  (key: string, values?: Record<string, any>): string;
  has(key: string): boolean;
}

export function isNotificationTitleKey(title: string): boolean {
  return TITLE_KEY_RE.test(title);
}

export function renderNotificationTitle(
  t: NotificationTitleTranslator,
  title: string | undefined,
  params?: Record<string, any>,
): string {
  const raw = (title ?? '').trim();
  if (!raw) {
    return '';
  }
  if (!isNotificationTitleKey(raw) || !t.has(raw)) {
    return raw;
  }
  return t(raw, params);
}
