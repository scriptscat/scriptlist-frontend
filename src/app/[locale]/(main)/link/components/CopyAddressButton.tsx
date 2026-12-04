'use client';

import { useState } from 'react';
import { Button } from 'antd';
import { CopyOutlined } from '@ant-design/icons';

type CopyStatus = 'idle' | 'copied' | 'failed';

interface CopyAddressButtonProps {
  /** 要复制的完整地址。 */
  text: string;
  /** 常态文案。 */
  label: string;
  /** 复制成功后的提示。 */
  copiedLabel: string;
  /** 复制失败后的提示。 */
  failedLabel: string;
}

/**
 * 复制完整地址到剪贴板，并把结果就地显示在按钮上。
 *
 * 只负责剪贴板：文案由服务端组件传下来，避免客户端再引入一份翻译；
 * 失败时也要给出可见提示（如非安全上下文下 clipboard 不可用），
 * 不能让按钮点下去毫无反应。
 */
export function CopyAddressButton({
  text,
  label,
  copiedLabel,
  failedLabel,
}: CopyAddressButtonProps) {
  const [status, setStatus] = useState<CopyStatus>('idle');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  };

  const message =
    status === 'copied'
      ? copiedLabel
      : status === 'failed'
        ? failedLabel
        : label;

  return (
    <Button
      type="text"
      size="small"
      className="shrink-0"
      icon={<CopyOutlined aria-hidden />}
      onClick={handleCopy}
    >
      <span aria-live="polite">{message}</span>
    </Button>
  );
}
