import { describe, expect, it } from 'vitest';
import { validateExternalLinkWhitelist } from './validate';

describe('validateExternalLinkWhitelist', () => {
  describe('合法名单按行规整', () => {
    it('空名单可以清空白名单', () => {
      expect(validateExternalLinkWhitelist('')).toEqual({
        valid: true,
        value: '',
      });
    });

    it('全空白视为空名单', () => {
      expect(validateExternalLinkWhitelist('\n \n\t\n')).toEqual({
        valid: true,
        value: '',
      });
    });

    it('去掉首尾空白、忽略空行、转小写并按出现顺序去重', () => {
      expect(
        validateExternalLinkWhitelist(
          ' ScriptCat.org \n\ngist.github.com\nGitHub.com\ngithub.com\n',
        ),
      ).toEqual({
        valid: true,
        value: 'scriptcat.org\ngist.github.com\ngithub.com',
      });
    });

    it('保留多级域名与子域名', () => {
      expect(
        validateExternalLinkWhitelist(
          'gist.github.com\nraw.githubusercontent.com',
        ),
      ).toEqual({
        valid: true,
        value: 'gist.github.com\nraw.githubusercontent.com',
      });
    });

    it('IDN 与后端一样存为 punycode', () => {
      expect(validateExternalLinkWhitelist('München.de')).toEqual({
        valid: true,
        value: 'xn--mnchen-3ya.de',
      });
    });

    it('CRLF 换行同样按行处理', () => {
      expect(
        validateExternalLinkWhitelist(
          'github.com\r\nbbs.tampermonkey.net.cn\r\n',
        ),
      ).toEqual({
        valid: true,
        value: 'github.com\nbbs.tampermonkey.net.cn',
      });
    });
  });

  describe('不合法时返回第一处错误的 1-based 行号与原值', () => {
    const cases: { name: string; raw: string; line: number; value: string }[] =
      [
        {
          name: '带协议',
          raw: 'https://github.com',
          line: 1,
          value: 'https://github.com',
        },
        {
          name: '带协议与空格',
          raw: 'github.com\nhttps://bad entry',
          line: 2,
          value: 'https://bad entry',
        },
        {
          name: '带路径',
          raw: 'github.com/path',
          line: 1,
          value: 'github.com/path',
        },
        {
          name: '带端口',
          raw: 'github.com:443',
          line: 1,
          value: 'github.com:443',
        },
        {
          name: '带通配符',
          raw: '*.github.com',
          line: 1,
          value: '*.github.com',
        },
        {
          name: '内部含空格',
          raw: 'github com',
          line: 1,
          value: 'github com',
        },
        {
          name: '无点号主机名',
          raw: 'localhost',
          line: 1,
          value: 'localhost',
        },
        {
          name: '标签以连字符开头',
          raw: '-github.com',
          line: 1,
          value: '-github.com',
        },
        {
          name: '连续点号产生空标签',
          raw: 'github..com',
          line: 1,
          value: 'github..com',
        },
      ];

    for (const tt of cases) {
      it(tt.name, () => {
        expect(validateExternalLinkWhitelist(tt.raw)).toEqual({
          valid: false,
          line: tt.line,
          raw: tt.value,
        });
      });
    }

    it('行号按原始输入计算（含空行），原值去掉首尾空白', () => {
      expect(
        validateExternalLinkWhitelist(
          'github.com\n\n\nscriptcat.org\n  https://bad entry  ',
        ),
      ).toEqual({
        valid: false,
        line: 5,
        raw: 'https://bad entry',
      });
    });

    it('第一处错误优先于后面的错误', () => {
      expect(
        validateExternalLinkWhitelist('github.com/path\n*.github.com'),
      ).toEqual({
        valid: false,
        line: 1,
        raw: 'github.com/path',
      });
    });

    it('重复的非法行只报第一次出现的行号', () => {
      expect(validateExternalLinkWhitelist('bad entry\nbad entry')).toEqual({
        valid: false,
        line: 1,
        raw: 'bad entry',
      });
    });

    it('IDN 带上端口不会被当作合法域名', () => {
      expect(validateExternalLinkWhitelist('münchen:443.de')).toEqual({
        valid: false,
        line: 1,
        raw: 'münchen:443.de',
      });
    });

    it('超长标签不合法', () => {
      const label = 'a'.repeat(64);
      expect(validateExternalLinkWhitelist(`${label}.com`)).toEqual({
        valid: false,
        line: 1,
        raw: `${label}.com`,
      });
    });
  });
});
