import { describe, expect, it } from 'vitest';
import { parseLinkTarget } from './target';

describe('parseLinkTarget', () => {
  describe('有效的绝对 http(s) 地址', () => {
    it('https 地址保留完整路径、查询串和锚点', () => {
      expect(
        parseLinkTarget(
          'https://example-tools.dev/docs/getting-started?ref=readme#install',
        ),
      ).toEqual({
        valid: true,
        url: 'https://example-tools.dev/docs/getting-started?ref=readme#install',
        host: 'example-tools.dev',
        https: true,
      });
    });

    it('http 地址不是 https', () => {
      expect(parseLinkTarget('http://example.com')).toEqual({
        valid: true,
        url: 'http://example.com/',
        host: 'example.com',
        https: false,
      });
    });

    it('按 URL 解析器规整大小写', () => {
      expect(parseLinkTarget('HTTPS://EXAMPLE.COM/Path')).toEqual({
        valid: true,
        url: 'https://example.com/Path',
        host: 'example.com',
        https: true,
      });
    });

    it('host 是 Punycode 形式，url 也随之规整', () => {
      expect(parseLinkTarget('https://例子.测试/文档')).toEqual({
        valid: true,
        url: 'https://xn--fsqu00a.xn--0zwm56d/%E6%96%87%E6%A1%A3',
        host: 'xn--fsqu00a.xn--0zwm56d',
        https: true,
      });
    });

    it('端口保留在 url 里，但不进 host', () => {
      expect(parseLinkTarget('https://example.com:8443/x')).toEqual({
        valid: true,
        url: 'https://example.com:8443/x',
        host: 'example.com',
        https: true,
      });
    });

    it('省略斜杠的 https 地址仍解析成绝对地址', () => {
      expect(parseLinkTarget('https:example.com')).toEqual({
        valid: true,
        url: 'https://example.com/',
        host: 'example.com',
        https: true,
      });
    });
  });

  describe('无效目标', () => {
    it.each([
      ['空字符串', ''],
      ['javascript 协议', 'javascript:alert(document.cookie)'],
      ['data 协议', 'data:text/html,<script>alert(1)</script>'],
      ['mailto 协议', 'mailto:dev@example.com'],
      ['相对路径', '/relative/path'],
      ['页内锚点', '#section'],
      ['协议相对地址（不是绝对地址）', '//evil.example/x'],
      ['没有协议', 'example.com'],
      ['ftp 协议', 'ftp://example.com/file'],
      ['只有协议', 'https://'],
      ['不是地址', 'not a url'],
    ])('%s 被判为无效并原样保留', (_name, raw) => {
      expect(parseLinkTarget(raw)).toEqual({ valid: false, raw });
    });

    it('缺失的 target 参数判为无效，raw 为空串', () => {
      expect(parseLinkTarget(undefined)).toEqual({ valid: false, raw: '' });
      expect(parseLinkTarget(null)).toEqual({ valid: false, raw: '' });
    });

    it('只有空白的值按空值处理', () => {
      expect(parseLinkTarget('   ')).toEqual({ valid: false, raw: '' });
    });

    it('无效值去掉首尾空白后原样保留', () => {
      expect(parseLinkTarget('  javascript:alert(1)  ')).toEqual({
        valid: false,
        raw: 'javascript:alert(1)',
      });
    });
  });
});
