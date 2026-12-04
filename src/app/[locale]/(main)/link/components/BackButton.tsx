'use client';

import { Button } from 'antd';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { useRouter } from '@/i18n/routing';

interface BackButtonProps {
  label: string;
  className?: string;
}

/**
 * 「返回」：有上一页就后退；中间页是新标签页打开的时候 `history.length` 只有 1，
 * 这时回当前语种的首页，而不是把用户留在原地。
 */
export function BackButton({ label, className }: BackButtonProps) {
  const router = useRouter();

  const handleBack = () => {
    if (window.history.length > 1) {
      window.history.back();
      return;
    }
    router.push('/');
  };

  return (
    <Button
      size="large"
      className={className}
      icon={<ArrowLeftOutlined aria-hidden />}
      onClick={handleBack}
    >
      {label}
    </Button>
  );
}
