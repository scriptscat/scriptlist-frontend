'use client';

import { useState, useTransition } from 'react';
import type { ReactNode } from 'react';
import { Input, Select, Button, Pagination, Space, Card } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/routing';
import { useCategoryList } from '@/lib/api/hooks';
import {
  getScriptSearchPath,
  isCodeSearchCommand,
} from '@/lib/utils/search-command';
import ScriptCard from './ScriptCard';
import PendingResults from './PendingResults';
import type {
  ScriptListItem,
  ScriptSearchRequest,
} from '@/app/[locale]/(main)/script-show-page/[id]/types';

const { Option } = Select;

interface ScriptListProps {
  scripts: ScriptListItem[];
  totalCount: number;
  initialFilters?: ScriptSearchRequest;
  initialPage?: number;
  /** 可选插槽，渲染在筛选卡片与结果列表之间（如广告横幅）。无内容时不占位。 */
  banner?: ReactNode;
}

export default function ScriptList({
  scripts,
  totalCount,
  initialFilters,
  initialPage = 1,
  banner,
}: ScriptListProps) {
  const router = useRouter();
  const t = useTranslations('script');
  const [isPending, startTransition] = useTransition();
  const { data: categoryData, isLoading: isCategoryLoading } =
    useCategoryList();

  const [filters, setFilters] = useState<ScriptSearchRequest>(
    initialFilters || {
      keyword: '',
      sort: undefined,
    },
  );

  const [currentPage, setCurrentPage] = useState(initialPage);
  const pageSize = 20;

  // 更新URL参数
  const updateURL = (newFilters: ScriptSearchRequest, page: number) => {
    startTransition(() => {
      const params = new URLSearchParams();

      if (newFilters.keyword) params.set('keyword', newFilters.keyword);
      if (newFilters.domain) params.set('domain', newFilters.domain);
      if (newFilters.category) params.set('category', newFilters.category);
      if (newFilters.script_type && newFilters.script_type > 0)
        params.set('script_type', newFilters.script_type.toString());
      if (newFilters.sort) params.set('sort', newFilters.sort);
      if (page > 1) params.set('page', page.toString());

      const paramString = params.toString();
      const newURL = `/search${paramString ? `?${paramString}` : ''}`;
      router.push(newURL);
    });
  };

  const handleSearch = (value: string) => {
    if (isCodeSearchCommand(value)) {
      router.push(getScriptSearchPath(value));
      return;
    }

    // 允许空搜索，这样用户可以浏览所有脚本
    const newFilters = { ...filters, keyword: value.trim() || '' };
    setFilters(newFilters);
    setCurrentPage(1);
    updateURL(newFilters, 1);
  };

  const handleCategoryChange = (value: string) => {
    const newFilters = { ...filters, category: value || '' };
    setFilters(newFilters);
    setCurrentPage(1);
    updateURL(newFilters, 1);
  };

  const handleSortChange = (value: ScriptSearchRequest['sort']) => {
    const newFilters = { ...filters, sort: value };
    setFilters(newFilters);
    setCurrentPage(1);
    updateURL(newFilters, 1);
  };

  const handleScriptTypeChange = (
    value: ScriptSearchRequest['script_type'],
  ) => {
    const newFilters = { ...filters, script_type: value };
    setFilters(newFilters);
    setCurrentPage(1);
    updateURL(newFilters, 1);
  };

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    updateURL(filters, page);
  };

  return (
    <>
      {/* 搜索区域 */}
      <Card className="!mb-6" style={{ borderRadius: '16px' }}>
        <Space direction="vertical" size="large" className="w-full mb-6">
          <Input.Search
            placeholder={t('search.placeholder')}
            enterButton={
              <Button
                type="primary"
                icon={<SearchOutlined />}
                loading={isPending}
              >
                {t('search.button')}
              </Button>
            }
            size="large"
            onSearch={handleSearch}
            value={filters.keyword || ''}
            onChange={(e) =>
              setFilters({ ...filters, keyword: e.target.value })
            }
            disabled={isPending}
          />

          <Space wrap>
            <Select
              placeholder={t('search.all_categories')}
              style={{ width: 150 }}
              value={filters.category || undefined}
              onChange={handleCategoryChange}
              allowClear
              disabled={isPending}
              loading={isCategoryLoading}
            >
              {categoryData?.categories?.map((category) => (
                <Option key={category.id} value={category.id.toString()}>
                  {category.name}
                </Option>
              ))}
            </Select>

            <Select
              placeholder={t('search.all_types')}
              style={{ width: 150 }}
              value={filters.script_type || undefined}
              onChange={handleScriptTypeChange}
              allowClear
              disabled={isPending}
            >
              <Option value="1">{t('types.script')}</Option>
              <Option value="2">{t('types.library')}</Option>
              <Option value="3">{t('types.background_script')}</Option>
              <Option value="4">{t('types.scheduled_script')}</Option>
            </Select>

            <Select
              value={filters.sort}
              style={{ width: 150 }}
              onChange={handleSortChange}
              disabled={isPending}
            >
              <Option value="today_download">
                {t('search.sort.today_download')}
              </Option>
              <Option value="createtime">{t('search.sort.createtime')}</Option>
              {/* 后端 search 支持 sort=updatetime（按更新时间倒序）；入口曾在 PR #13 被 daily_pick 顶掉后又随 daily_pick 一起丢失 */}
              <Option value="updatetime">{t('search.sort.updatetime')}</Option>
              <Option value="score">{t('search.sort.score')}</Option>
              <Option value="total_download">
                {t('search.sort.total_download')}
              </Option>
              {/* 首页「可能感兴趣」板块的「更多」指向 /search?sort=long_tail，须在下拉中有对应选项，否则 Select 会直接显示原始值 */}
              <Option value="long_tail">{t('search.sort.long_tail')}</Option>
            </Select>
          </Space>
        </Space>
      </Card>

      {/* 广告等插槽：筛选卡片与结果列表之间，无内容时不占位 */}
      {banner}

      {/* 脚本列表 */}
      <PendingResults pending={isPending} label={t('search.loading')}>
        <Space direction="vertical" size="large" className="w-full">
          {scripts.map((script) => (
            <ScriptCard key={script.id} script={script} />
          ))}
        </Space>
      </PendingResults>

      {/* 分页 */}
      <div className="flex justify-center mt-8">
        <Pagination
          current={currentPage}
          total={totalCount}
          pageSize={pageSize}
          onChange={handlePageChange}
          showSizeChanger={false}
          showQuickJumper
          showTotal={(total, range) =>
            t('search.pagination', {
              start: range[0],
              end: range[1],
              total: total,
            })
          }
          disabled={isPending}
        />
      </div>
    </>
  );
}
