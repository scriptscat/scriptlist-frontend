import { describe, expect, it, vi } from 'vitest';
import { createTranslator } from 'next-intl';
import {
  renderNotificationTitle,
  type NotificationTitleTranslator,
} from './renderNotificationTitle';

/** 后端 notification_svc/template/template.go InAppSender.Title 的真实取值 */
const SCORE_TITLE_KEY = 'script.score.title';

/** 后端 WithParams(&template.ScriptScore{...}) 序列化后的 params */
const SCORE_PARAMS = {
  script_id: 88,
  name: 'OpsGitTrees',
  username: 'rating-user',
  score: 5,
};

const zhCN = {
  notifications: {
    script: {
      score: {
        title: '{name} 收到新评分: {score} 分',
        content: '<link>{name}</link> 收到新评分: {score} 分',
      },
    },
  },
};

const enUS = {
  notifications: {
    script: {
      score: {
        title: '{name} received a new rating: {score} points',
        content: '<link>{name}</link> received a new rating: {score} points',
      },
    },
  },
};

type ScoreMessages = {
  notifications: Partial<typeof zhCN.notifications>;
};

function translator(messages: ScoreMessages): NotificationTitleTranslator {
  // 与 NotificationsClient 里 useTranslations('notifications') 等价：直接以
  // notifications 子树为根，key 不带命名空间前缀。
  // 运行时是真实的 next-intl，类型收窄到本函数用到的切片
  // （createTranslator 的 ICU 参数类型会按文案反推，和组件里用的宽松类型不同）
  return createTranslator({
    locale: 'zh-CN',
    messages: messages.notifications,
  }) as unknown as NotificationTitleTranslator;
}

describe('renderNotificationTitle', () => {
  it('标题是翻译 key 且存在：按语言翻译并插值', () => {
    expect(
      renderNotificationTitle(translator(zhCN), SCORE_TITLE_KEY, SCORE_PARAMS),
    ).toBe('OpsGitTrees 收到新评分: 5 分');
    expect(
      renderNotificationTitle(translator(enUS), SCORE_TITLE_KEY, SCORE_PARAMS),
    ).toBe('OpsGitTrees received a new rating: 5 points');
  });

  it('标题是翻译 key 但当前语言缺失：回显 key 本身，不吐 notifications.<key>', () => {
    // 复现线上：后端曾经下发渲染后的中文，前端 t() 查不到
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    try {
      const out = renderNotificationTitle(
        translator({ notifications: {} }),
        SCORE_TITLE_KEY,
        SCORE_PARAMS,
      );
      expect(out).toBe('script.score.title');
      expect(out).not.toContain('notifications.');
    } finally {
      consoleError.mockRestore();
    }
  });

  it('标题是历史数据里渲染后的中文：原样显示，不当 key 去查', () => {
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    try {
      const out = renderNotificationTitle(
        translator({ notifications: {} }),
        '收到评分:[OpsGitTrees]',
        SCORE_PARAMS,
      );
      expect(out).toBe('收到评分:[OpsGitTrees]');
      expect(consoleError).not.toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });

  it('标题为空：返回空串，调用方据此不渲染', () => {
    expect(renderNotificationTitle(translator(zhCN), '', undefined)).toBe('');
  });
});
