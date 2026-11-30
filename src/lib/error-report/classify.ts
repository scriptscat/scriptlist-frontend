import { isControlFlowError } from './core';

/**
 * 错误页按原因分类展示。生产 error boundary 里绝大多数错误并不是服务器出错：
 * 网络中途断开、发布后旧页面拿不到 chunk、浏览器翻译/扩展改写了 DOM。
 */
export type ClientErrorCategory =
  'network' | 'chunk' | 'dom' | 'server' | 'unknown';

// 动态 import 失败的消息里也带「Failed to fetch」，必须先于网络类匹配
const CHUNK_PATTERNS = [
  /Failed to load chunk/i,
  /Loading (?:CSS )?chunk [\w-]+ failed/i,
  /dynamically imported module/i,
];

const NETWORK_PATTERNS = [
  /^network ?error\b/i,
  /^Load failed$/i,
  /Error in input stream/i,
  /^Failed to fetch$/i,
  /NetworkError when attempting to fetch/i,
  /^网络错误/,
  /^请求超时$/,
  // React #412：RSC 流在传输中被关闭
  /Minified React error #412\b/,
  /^Connection closed\.?$/i,
];

// 浏览器翻译、扩展或用户脚本挪动了 React 管理的节点
const DOM_PATTERNS = [
  /Failed to execute '(?:insertBefore|removeChild)' on 'Node'/,
];

const SERVER_PATTERNS = [
  // React #441：服务端组件渲染出错，生产环境只留 digest
  /Minified React error #441\b/,
  /An error occurred in the Server Components render/i,
];

export function classifyClientError(error: unknown): ClientErrorCategory {
  if (!(error instanceof Error)) {
    return 'unknown';
  }
  const message = error.message ?? '';

  if (
    error.name === 'ChunkLoadError' ||
    CHUNK_PATTERNS.some((p) => p.test(message))
  ) {
    return 'chunk';
  }
  if (NETWORK_PATTERNS.some((p) => p.test(message))) {
    return 'network';
  }
  if (DOM_PATTERNS.some((p) => p.test(message))) {
    return 'dom';
  }
  if (SERVER_PATTERNS.some((p) => p.test(message))) {
    return 'server';
  }

  const { statusCode, digest } = error as {
    statusCode?: unknown;
    digest?: unknown;
  };
  if (typeof statusCode === 'number' && statusCode >= 500) {
    return 'server';
  }
  if (typeof digest === 'string' && digest && !isControlFlowError(error)) {
    return 'server';
  }
  return 'unknown';
}
