'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Alert,
  Button,
  DatePicker,
  Empty,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Progress,
  Segmented,
  Select,
  Spin,
  Switch,
  Table,
  Tag,
  Tooltip,
  Upload,
} from 'antd';
import { PlusOutlined, UploadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useTranslations } from 'next-intl';
import type { ColumnsType, TableProps } from 'antd/es/table';
import { advertiseService, resolveAdType } from '@/lib/api/services/advertise';
import type {
  AdClickItem,
  AdClickStats,
  AdminAdvertise,
  AdminAdvertiseInput,
  AdType,
} from '@/lib/api/services/advertise';
import { resourceService } from '@/lib/api/services/resource';
import { adminService } from '@/lib/api/services/admin';
import { API_CONFIG } from '@/lib/api/config';
import { useAdminAdvertises } from '@/lib/api/hooks/admin';
import { APIError } from '@/types/api';
import { useTableStateLocale } from '../../components/tableState';
import { AdminResponsiveList } from '../../components/AdminResponsiveList';
import type { AdminCardSpec } from '../../components/AdminResponsiveList';
import { AdminListPage } from '../../components/AdminListPage';
import { AdminTable } from '../../components/AdminTable';
import { AD_SLOT_KEYS, getAdSlotMeta } from '@/components/AdSlot/slots';
import {
  crossSlotAggregateCount,
  describeSlotSelection,
  groupSlotOptions,
  parseSlotKeys,
} from '../slotSelection';
import { countUnservableAdsense, getAdFieldRequirements } from '../adTypeRules';
import { ctrUnavailable, formatAdStats } from '../adStats';
import { resolveAdTimeState } from '../adTimeState';

const LANGS = ['en', 'zh-CN', 'zh-TW', 'ru', 'ja', 'de', 'vi'];

/** system_config key holding the AdSense publisher id (design doc §3 / §6.3). */
const PUBLISHER_ID_KEY = 'advertise.adsense_publisher_id';

export default function AdvertiseClient() {
  const t = useTranslations('admin.advertise');
  const [page, setPage] = useState(1);
  const [slotFilter, setSlotFilter] = useState<string | undefined>();
  const [typeFilter, setTypeFilter] = useState<AdType | undefined>();
  const [enabledFilter, setEnabledFilter] = useState<boolean | undefined>();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminAdvertise | null>(null);
  const [lightUrl, setLightUrl] = useState('');
  const [darkUrl, setDarkUrl] = useState('');
  // 上传进度（0-100），undefined 表示未在上传
  const [uploadProgress, setUploadProgress] = useState<{
    light?: number;
    dark?: number;
  }>({});
  const [form] = Form.useForm();
  const selectedSlots =
    (Form.useWatch('slot_keys', form) as string[] | undefined) ?? [];
  const slotSelection = describeSlotSelection(selectedSlots);
  // 多选后推荐尺寸可能不止一个，图片上传处把所选形态的尺寸都列出来。
  const recommendedSizeHint = slotSelection.groups.length
    ? t('recommended_size', {
        size: slotSelection.groups.map((g) => g.size).join(' / '),
      })
    : undefined;
  const selectedAdType =
    (Form.useWatch('ad_type', form) as AdType | undefined) ?? 'image';
  const fieldRequirements = getAdFieldRequirements(selectedAdType);
  const slotName = (key: string) => t(`slots.${key}.name`);
  const slotPosition = (key: string) => t(`slots.${key}.position`);

  // AdSense 发布商 ID：系统配置，读写复用 admin_svc 的通用 key-value 接口。
  const [publisherId, setPublisherId] = useState('');
  const [publisherIdInput, setPublisherIdInput] = useState('');
  const [publisherIdLoading, setPublisherIdLoading] = useState(true);
  const [publisherIdSaving, setPublisherIdSaving] = useState(false);
  // 未配置发布商 ID 时受影响的 AdSense 条目数（全站计数，跨全部分页，见 §6.3）。
  const [adsenseCount, setAdsenseCount] = useState(0);

  const fetchPublisherId = useCallback(async () => {
    setPublisherIdLoading(true);
    try {
      const resp = await adminService.getSystemConfigs('advertise.');
      const value =
        resp.configs.find((c) => c.key === PUBLISHER_ID_KEY)?.value ?? '';
      setPublisherId(value);
      setPublisherIdInput(value);
    } catch (err) {
      if (err instanceof APIError) {
        message.error(err.msg);
      }
    } finally {
      setPublisherIdLoading(false);
    }
  }, []);

  const fetchAdsenseCount = useCallback(async () => {
    try {
      setAdsenseCount(await advertiseService.adminCountByType('adsense'));
    } catch {
      // best-effort only: the warning banner simply omits a count on failure
    }
  }, []);

  useEffect(() => {
    fetchPublisherId();
    fetchAdsenseCount();
  }, []);

  const handleSavePublisherId = async () => {
    setPublisherIdSaving(true);
    try {
      const value = publisherIdInput.trim();
      await adminService.updateSystemConfigs([
        { key: PUBLISHER_ID_KEY, value },
      ]);
      setPublisherId(value);
      setPublisherIdInput(value);
      message.success(t('publisher_id_save_success'));
    } catch (err) {
      if (err instanceof APIError) {
        message.error(err.msg);
      }
    } finally {
      setPublisherIdSaving(false);
    }
  };

  const unservableAdsenseCount = countUnservableAdsense(
    publisherId,
    adsenseCount,
  );

  // 点击详情弹窗状态
  const [detailAd, setDetailAd] = useState<AdminAdvertise | null>(null);
  const [days, setDays] = useState(30);
  const [stats, setStats] = useState<AdClickStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [clicks, setClicks] = useState<AdClickItem[]>([]);
  const [clicksTotal, setClicksTotal] = useState(0);
  const [clicksPage, setClicksPage] = useState(1);
  const [clicksLoading, setClicksLoading] = useState(false);
  const [clicksError, setClicksError] = useState<unknown>(null);
  /** 手动重试用的自增令牌：变化即触发下面的 effect 重新拉取。 */
  const [clicksReload, setClicksReload] = useState(0);

  const {
    list: data,
    total,
    isLoading,
    isRefreshing,
    error,
    refresh: fetchData,
  } = useAdminAdvertises({
    page,
    slot: slotFilter,
    enabled: enabledFilter,
    adType: typeFilter,
  });
  const tableLocale = useTableStateLocale({
    isLoading,
    error,
    onRetry: fetchData,
  });

  const handleTableChange: TableProps<AdminAdvertise>['onChange'] = (
    pagination,
    filters,
  ) => {
    const nextSlot =
      (filters.slot_keys?.[0] as string | undefined) ?? undefined;
    const nextType = (filters.ad_type?.[0] as AdType | undefined) ?? undefined;
    const rawEnabled = filters.enabled?.[0];
    const nextEnabled =
      rawEnabled === undefined ? undefined : rawEnabled === 'true';
    const filterChanged =
      nextSlot !== slotFilter ||
      nextType !== typeFilter ||
      nextEnabled !== enabledFilter;
    setSlotFilter(nextSlot);
    setTypeFilter(nextType);
    setEnabledFilter(nextEnabled);
    setPage(filterChanged ? 1 : pagination.current || 1);
  };

  const openClickDetail = (r: AdminAdvertise) => {
    setDetailAd(r);
    setDays(30);
    setClicksPage(1);
    setStats(null);
    setClicks([]);
    // 数据清空的同一帧就进入加载态，否则先渲染一次 clicks=[] + loading=false 的空表。
    setStatsLoading(true);
    setClicksLoading(true);
  };

  const closeClickDetail = () => setDetailAd(null);

  // 拉取点击日趋势 + 汇总（窗口天数变化时重新拉取）
  useEffect(() => {
    if (!detailAd) return;
    let cancelled = false;
    setStatsLoading(true);
    advertiseService
      .adminClickStats(detailAd.id, days)
      .then((r) => {
        if (!cancelled) setStats(r);
      })
      .catch((err) => {
        if (err instanceof APIError) message.error(err.msg);
      })
      .finally(() => {
        if (!cancelled) setStatsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [detailAd, days]);

  // 拉取原始点击明细（分页）
  useEffect(() => {
    if (!detailAd) return;
    let cancelled = false;
    setClicksLoading(true);
    setClicksError(null);
    advertiseService
      .adminClickList(detailAd.id, clicksPage, 10)
      .then((r) => {
        if (cancelled) return;
        setClicks(r.list || []);
        setClicksTotal(r.total);
      })
      .catch((err) => {
        if (cancelled) return;
        // 断网 / 超时不是 APIError，原来会被整个吞掉，表格永久停在空态。
        setClicksError(err);
        if (err instanceof APIError) message.error(err.msg);
      })
      .finally(() => {
        if (!cancelled) setClicksLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [detailAd, clicksPage, clicksReload]);

  const retryClicks = useCallback(() => setClicksReload((n) => n + 1), []);
  const clicksTableLocale = useTableStateLocale({
    isLoading: clicksLoading,
    error: clicksError,
    onRetry: retryClicks,
  });

  // 按窗口天数把后端返回的稀疏日聚合补齐成连续日期序列（缺失日补 0），便于趋势展示
  const trend = useMemo(() => {
    const map = new Map((stats?.daily ?? []).map((d) => [d.date, d.clicks]));
    const out: { date: string; clicks: number }[] = [];
    const start = dayjs().subtract(days - 1, 'day');
    for (let i = 0; i < days; i++) {
      const date = start.add(i, 'day').format('YYYY-MM-DD');
      out.push({ date, clicks: map.get(date) ?? 0 });
    }
    return out;
  }, [stats, days]);

  const maxTrend = useMemo(
    () => Math.max(1, ...trend.map((d) => d.clicks)),
    [trend],
  );

  const fmtTime = (ts: number) =>
    ts ? dayjs(ts * 1000).format('YYYY-MM-DD HH:mm') : '-';

  const formatSchedule = (r: AdminAdvertise) => {
    if (!r.start_at && !r.end_at) return t('schedule_forever');
    return `${r.start_at ? fmtTime(r.start_at) : t('schedule_unbounded')} ~ ${
      r.end_at ? fmtTime(r.end_at) : t('schedule_unbounded')
    }`;
  };

  // 状态列：排期已过/未到优先于启用标记——过期广告后端不再投放，只显示「启用」
  // 会让人误以为它还在跑。停用的条目同时保留「禁用」，避免丢信息。
  const renderStatusTags = (r: AdminAdvertise) => {
    const timeState = resolveAdTimeState(r);
    const tags: ReactNode[] = [];
    if (timeState === 'expired') {
      tags.push(
        <Tag key="time" color="red">
          {t('status_expired')}
        </Tag>,
      );
    } else if (timeState === 'pending') {
      tags.push(
        <Tag key="time" color="orange">
          {t('status_pending')}
        </Tag>,
      );
    }
    if (timeState === 'live' || !r.enabled) {
      tags.push(
        <Tag key="enabled" color={r.enabled ? 'green' : 'default'}>
          {r.enabled ? t('enabled') : t('disabled')}
        </Tag>,
      );
    }
    return <span className="flex flex-wrap gap-1">{tags}</span>;
  };

  const handleCreate = () => {
    setEditing(null);
    form.resetFields();
    setLightUrl('');
    setDarkUrl('');
    form.setFieldsValue({
      weight: 1,
      enabled: true,
      languages: [],
      ad_type: 'image',
    });
    setModalOpen(true);
  };

  const handleEdit = (r: AdminAdvertise) => {
    setEditing(r);
    setLightUrl(r.image_url_light);
    setDarkUrl(r.image_url_dark);
    form.setFieldsValue({
      slot_keys: parseSlotKeys(r.slot_keys),
      ad_type: resolveAdType(r),
      ad_unit_id: r.ad_unit_id,
      title: r.title,
      languages: r.languages ? r.languages.split(',') : [],
      link_url: r.link_url,
      weight: r.weight,
      enabled: r.enabled,
      range:
        r.start_at || r.end_at
          ? [
              r.start_at ? dayjs(r.start_at * 1000) : null,
              r.end_at ? dayjs(r.end_at * 1000) : null,
            ]
          : undefined,
    });
    setModalOpen(true);
  };

  const handleDelete = async (id: number) => {
    try {
      await advertiseService.adminDelete(id);
      message.success(t('delete_success'));
      fetchData();
      fetchAdsenseCount();
    } catch (err) {
      if (err instanceof APIError) {
        message.error(err.msg);
      }
    }
  };

  const upload = async (
    file: File,
    target: 'light' | 'dark',
    setUrl: (u: string) => void,
  ) => {
    const setProgress = (percent?: number) =>
      setUploadProgress((prev) => ({ ...prev, [target]: percent }));
    setProgress(0);
    try {
      const resp = await resourceService.uploadImage(
        file,
        'advertise',
        0,
        setProgress,
      );
      setUrl(`${API_CONFIG.baseURL}/resource/image/${resp.id}`);
      message.success(t('upload_success'));
    } catch (err) {
      if (err instanceof APIError) {
        message.error(err.msg);
      }
    } finally {
      setProgress(undefined);
    }
  };

  const handleSubmit = async () => {
    try {
      const v = await form.validateFields();
      const adType: AdType = v.ad_type === 'adsense' ? 'adsense' : 'image';
      const requirements = getAdFieldRequirements(adType);
      if (requirements.lightImage && !lightUrl) {
        message.error(t('light_required'));
        return;
      }
      const range = v.range as
        [dayjs.Dayjs | null, dayjs.Dayjs | null] | undefined;
      const input: AdminAdvertiseInput = {
        slot_keys: (v.slot_keys || []).join(','),
        ad_type: adType,
        ad_unit_id: requirements.adUnitId ? v.ad_unit_id : '',
        title: v.title,
        languages: (v.languages || []).join(','),
        image_url_light: requirements.lightImage ? lightUrl : '',
        image_url_dark: requirements.lightImage ? darkUrl : '',
        link_url: requirements.linkUrl ? v.link_url : '',
        weight: v.weight,
        enabled: v.enabled,
        start_at: range?.[0] ? Math.floor(range[0].valueOf() / 1000) : 0,
        end_at: range?.[1] ? Math.floor(range[1].valueOf() / 1000) : 0,
      };
      if (editing) {
        await advertiseService.adminUpdate(editing.id, input);
        message.success(t('update_success'));
      } else {
        await advertiseService.adminCreate(input);
        message.success(t('create_success'));
      }
      setModalOpen(false);
      fetchData();
      fetchAdsenseCount();
    } catch (err) {
      if (err instanceof APIError) {
        message.error(err.msg);
      }
    }
  };

  // 曝光 / 点击单元格（表格与窄屏卡片共用）
  const renderStats = (r: AdminAdvertise) =>
    resolveAdType(r) === 'adsense' ? (
      <Tooltip title={t('stats_adsense_note')}>
        <span className="text-gray-400">{t('stats_adsense_placeholder')}</span>
      </Tooltip>
    ) : (
      <div>
        {/* 文档站广告没有曝光上报（impressions 恒为 0），这时不写 CTR，避免读成 0% 投放失败 */}
        <Tooltip
          title={
            ctrUnavailable(r.impressions) ? t('stats_no_impression_note') : ''
          }
        >
          <div>{formatAdStats(r.impressions, r.clicks)}</div>
        </Tooltip>
        {/* 统计只按 ad_id 累计（spec 决策 1）：多位条目的数字是跨位合计，点明避免被当成单位数据。 */}
        {crossSlotAggregateCount(r.slot_keys) > 0 && (
          <div className="text-xs text-gray-400">
            {t('stats_multi_slot_note', {
              count: crossSlotAggregateCount(r.slot_keys),
            })}
          </div>
        )}
      </div>
    );

  const columns: ColumnsType<AdminAdvertise> = [
    { title: 'ID', dataIndex: 'id', width: 70 },
    {
      title: t('col_slot'),
      dataIndex: 'slot_keys',
      width: 300,
      filters: AD_SLOT_KEYS.map((k) => ({ text: slotName(k), value: k })),
      filterMultiple: false,
      filteredValue: slotFilter ? [slotFilter] : null,
      render: (v: string, r: AdminAdvertise) => {
        // 一条广告可投多个位，全部列出：管理员最主要的判断依据就是「投在哪些位」，
        // 折叠会把它藏起来。曝光/点击是跨位合计，摘要行里写明。
        const keys = parseSlotKeys(v);
        const summary = describeSlotSelection(keys);
        return (
          <div>
            <Button
              type="link"
              className="!p-0 !h-auto !text-left !whitespace-normal"
              onClick={() => openClickDetail(r)}
            >
              <span className="flex flex-wrap gap-1">
                {keys.map((k) => (
                  <Tag key={k} className="!mr-0">
                    {getAdSlotMeta(k) ? slotName(k) : k}
                  </Tag>
                ))}
              </span>
            </Button>
            <div className="text-xs text-gray-400">
              {t('slot_count_summary', {
                count: summary.count,
                sizes: summary.groups.map((g) => g.size).join(' / '),
              })}
            </div>
          </div>
        );
      },
    },
    {
      title: t('col_type'),
      dataIndex: 'ad_type',
      width: 100,
      filters: [
        { text: t('type_image'), value: 'image' },
        { text: t('type_adsense'), value: 'adsense' },
      ],
      filterMultiple: false,
      filteredValue: typeFilter ? [typeFilter] : null,
      render: (_: unknown, r: AdminAdvertise) => (
        <Tag color={resolveAdType(r) === 'adsense' ? 'blue' : 'default'}>
          {resolveAdType(r) === 'adsense' ? t('type_adsense') : t('type_image')}
        </Tag>
      ),
    },
    {
      title: t('col_title'),
      ellipsis: true,
      render: (_: unknown, r: AdminAdvertise) =>
        resolveAdType(r) === 'adsense' ? (
          <div>
            <div className="font-mono text-xs">
              {t('col_ad_unit_value', { id: r.ad_unit_id })}
            </div>
            {r.title && <div className="text-xs text-gray-400">{r.title}</div>}
          </div>
        ) : (
          r.title
        ),
    },
    {
      title: t('col_weight'),
      dataIndex: 'weight',
      width: 80,
    },
    {
      title: t('col_schedule'),
      width: 200,
      render: (_: unknown, r: AdminAdvertise) => (
        <span className="text-xs">{formatSchedule(r)}</span>
      ),
    },
    {
      title: t('col_enabled'),
      dataIndex: 'enabled',
      width: 90,
      filters: [
        { text: t('enabled'), value: 'true' },
        { text: t('disabled'), value: 'false' },
      ],
      filterMultiple: false,
      filteredValue:
        enabledFilter === undefined ? null : [String(enabledFilter)],
      render: (_: unknown, r: AdminAdvertise) => renderStatusTags(r),
    },
    {
      title: t('col_stats'),
      width: 180,
      render: (_: unknown, r: AdminAdvertise) => renderStats(r),
    },
    {
      title: t('col_actions'),
      width: 140,
      render: (_: unknown, r: AdminAdvertise) => (
        <span>
          <Button type="link" size="small" onClick={() => handleEdit(r)}>
            {t('action_edit')}
          </Button>
          <Popconfirm
            title={t('delete_confirm')}
            onConfirm={() => handleDelete(r.id)}
          >
            <Button type="link" size="small" danger>
              {t('action_delete')}
            </Button>
          </Popconfirm>
        </span>
      ),
    },
  ];

  const toCard = (r: AdminAdvertise): AdminCardSpec => {
    const isAdsense = resolveAdType(r) === 'adsense';
    const keys = parseSlotKeys(r.slot_keys);
    return {
      title: isAdsense
        ? [t('col_ad_unit_value', { id: r.ad_unit_id }), r.title]
            .filter(Boolean)
            .join(' · ')
        : r.title,
      subtitle: [`#${r.id}`],
      badges: (
        <>
          {renderStatusTags(r)}
          <Tag color={isAdsense ? 'blue' : 'default'}>
            {isAdsense ? t('type_adsense') : t('type_image')}
          </Tag>
        </>
      ),
      fields: [
        {
          label: t('col_slot'),
          value: (
            <span className="flex flex-wrap gap-1">
              {keys.map((k) => (
                <Tag key={k} className="!mr-0">
                  {getAdSlotMeta(k) ? slotName(k) : k}
                </Tag>
              ))}
            </span>
          ),
        },
        { label: t('col_weight'), value: r.weight },
        { label: t('col_schedule'), value: formatSchedule(r) },
        { label: t('col_stats'), value: renderStats(r) },
      ],
      actions: [
        { key: 'edit', label: t('action_edit'), onClick: () => handleEdit(r) },
        {
          key: 'delete',
          label: t('action_delete'),
          danger: true,
          confirm: { title: t('delete_confirm') },
          onClick: () => handleDelete(r.id),
        },
      ],
    };
  };

  return (
    <div>
      <AdminListPage
        title={t('title')}
        total={total}
        refresh={{
          rows: data,
          isRefreshing,
          onRefresh: fetchData,
          error,
        }}
        actions={
          <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
            {t('action_create')}
          </Button>
        }
      >
        <Alert
          className="!mb-4"
          type={unservableAdsenseCount > 0 ? 'warning' : 'info'}
          showIcon
          message={
            unservableAdsenseCount > 0
              ? t('publisher_id_warning', { count: unservableAdsenseCount })
              : t('publisher_id_hint')
          }
          description={
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Input
                className="!max-w-xs font-mono"
                value={publisherIdInput}
                onChange={(e) => setPublisherIdInput(e.target.value)}
                placeholder={t('publisher_id_placeholder')}
                disabled={publisherIdLoading}
              />
              <Button
                size="small"
                type="primary"
                loading={publisherIdSaving}
                disabled={publisherIdLoading}
                onClick={handleSavePublisherId}
              >
                {t('publisher_id_save')}
              </Button>
            </div>
          }
        />

        <AdminResponsiveList<AdminAdvertise>
          table={
            <AdminTable
              columns={columns}
              dataSource={data}
              rowKey="id"
              loading={isLoading || isRefreshing}
              locale={tableLocale}
              onChange={handleTableChange}
              pagination={{
                current: page,
                total,
                pageSize: 20,
                showSizeChanger: false,
              }}
            />
          }
          rows={data}
          rowKey="id"
          card={toCard}
          isLoading={isLoading}
          isRefreshing={isRefreshing}
          error={error}
          onRetry={fetchData}
          pagination={{
            current: page,
            total,
            pageSize: 20,
            onChange: setPage,
          }}
          mobileToolbar={
            <div className="grid grid-cols-1 gap-2">
              <Select<string>
                allowClear
                aria-label={t('col_slot')}
                placeholder={t('col_slot')}
                className="!w-full"
                value={slotFilter}
                onChange={(v) => {
                  setSlotFilter(v ?? undefined);
                  setPage(1);
                }}
                options={AD_SLOT_KEYS.map((k) => ({
                  value: k,
                  label: slotName(k),
                }))}
              />
              <Select<AdType>
                allowClear
                aria-label={t('col_type')}
                placeholder={t('col_type')}
                className="!w-full"
                value={typeFilter}
                onChange={(v) => {
                  setTypeFilter(v ?? undefined);
                  setPage(1);
                }}
                options={[
                  { value: 'image', label: t('type_image') },
                  { value: 'adsense', label: t('type_adsense') },
                ]}
              />
              <Select<string>
                allowClear
                aria-label={t('col_enabled')}
                placeholder={t('col_enabled')}
                className="!w-full"
                value={
                  enabledFilter === undefined
                    ? undefined
                    : String(enabledFilter)
                }
                onChange={(v) => {
                  setEnabledFilter(v === undefined ? undefined : v === 'true');
                  setPage(1);
                }}
                options={[
                  { value: 'true', label: t('enabled') },
                  { value: 'false', label: t('disabled') },
                ]}
              />
            </div>
          }
        />
      </AdminListPage>

      <Modal
        title={editing ? t('edit_title') : t('create_title')}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => setModalOpen(false)}
        width={680}
        destroyOnClose
      >
        <Form form={form} layout="vertical" preserve={false}>
          <Form.Item
            name="ad_type"
            label={t('field_type')}
            rules={[{ required: true }]}
          >
            <Segmented
              options={[
                { label: t('type_image'), value: 'image' },
                { label: t('type_adsense'), value: 'adsense' },
              ]}
            />
          </Form.Item>
          <Form.Item
            name="slot_keys"
            label={t('field_slot')}
            rules={[{ required: true, message: t('slot_required') }]}
          >
            <Select
              mode="multiple"
              allowClear
              placeholder={t('slot_placeholder')}
              // 按形态分组：同组内推荐尺寸一致，管理员一眼能看出素材配不配。
              // 分组从 AD_SLOT_META 推导，任何一个位都不会从下拉里消失。
              options={groupSlotOptions().map((g) => ({
                label: `${t(`slot_surface.${g.surface}`)} · ${t(`slot_variant.${g.variant}`)} · ${g.size}`,
                options: g.keys.map((key) => ({
                  value: key,
                  label: slotName(key),
                })),
              }))}
            />
          </Form.Item>
          {/* 跨形态不拦截，只提示后果（spec 决策 2）。 */}
          {slotSelection.mixed && (
            <Alert
              type="warning"
              showIcon
              className="!mb-4"
              title={t('slot_mixed_title', {
                count: slotSelection.groups.length,
              })}
              description={
                <div className="text-xs">{t('slot_mixed_desc')}</div>
              }
            />
          )}
          {slotSelection.count > 0 && (
            <Alert
              type="info"
              showIcon
              className="!mb-4"
              title={t('slot_selected_count', { count: slotSelection.count })}
              description={
                <div className="text-xs">
                  {slotSelection.groups.map((g) => (
                    <div key={g.variant} className="mt-1">
                      <span className="font-medium">
                        {t(`slot_variant.${g.variant}`)}
                        {' · '}
                        {t('recommended_size', { size: g.size })}
                      </span>
                      {g.keys.map((k) => (
                        <div key={k} className="text-gray-500">
                          {`${slotName(k)} —— ${slotPosition(k)}`}
                        </div>
                      ))}
                    </div>
                  ))}
                  {slotSelection.unknown.length > 0 && (
                    <div className="mt-1 text-orange-500">
                      {t('slot_unknown', {
                        keys: slotSelection.unknown.join(', '),
                      })}
                    </div>
                  )}
                </div>
              }
            />
          )}
          <Form.Item
            name="title"
            label={
              selectedAdType === 'adsense'
                ? t('field_remark_title')
                : t('field_title')
            }
            rules={[{ required: true }]}
          >
            <Input
              placeholder={
                selectedAdType === 'adsense'
                  ? t('field_remark_title_placeholder')
                  : undefined
              }
            />
          </Form.Item>
          <Form.Item name="languages" label={t('field_languages')}>
            <Select
              mode="multiple"
              allowClear
              options={LANGS.map((l) => ({ value: l, label: l }))}
            />
          </Form.Item>
          {fieldRequirements.adUnitId && (
            <Form.Item
              name="ad_unit_id"
              label={t('field_ad_unit_id')}
              rules={[{ required: true }]}
              extra={t('field_ad_unit_id_hint')}
            >
              <Input
                className="font-mono"
                placeholder={t('field_ad_unit_id_placeholder')}
              />
            </Form.Item>
          )}
          {fieldRequirements.lightImage && (
            <Form.Item
              label={t('field_light')}
              required
              extra={recommendedSizeHint}
            >
              <div className="flex gap-2">
                <Input
                  className="flex-1"
                  value={lightUrl}
                  onChange={(e) => setLightUrl(e.target.value)}
                  placeholder={t('image_url_placeholder')}
                  allowClear
                />
                <Upload
                  accept="image/*"
                  showUploadList={false}
                  maxCount={1}
                  beforeUpload={(file) => {
                    upload(file as File, 'light', setLightUrl);
                    return false;
                  }}
                >
                  <Button
                    icon={<UploadOutlined />}
                    loading={uploadProgress.light !== undefined}
                  >
                    {t('upload')}
                  </Button>
                </Upload>
              </div>
              {uploadProgress.light !== undefined && (
                <Progress percent={uploadProgress.light} size="small" />
              )}
            </Form.Item>
          )}
          {fieldRequirements.lightImage && (
            <Form.Item label={t('field_dark')} extra={recommendedSizeHint}>
              <div className="flex gap-2">
                <Input
                  className="flex-1"
                  value={darkUrl}
                  onChange={(e) => setDarkUrl(e.target.value)}
                  placeholder={t('image_url_placeholder')}
                  allowClear
                />
                <Upload
                  accept="image/*"
                  showUploadList={false}
                  maxCount={1}
                  beforeUpload={(file) => {
                    upload(file as File, 'dark', setDarkUrl);
                    return false;
                  }}
                >
                  <Button
                    icon={<UploadOutlined />}
                    loading={uploadProgress.dark !== undefined}
                  >
                    {t('upload')}
                  </Button>
                </Upload>
              </div>
              {uploadProgress.dark !== undefined && (
                <Progress percent={uploadProgress.dark} size="small" />
              )}
            </Form.Item>
          )}
          {fieldRequirements.linkUrl && (
            <Form.Item
              name="link_url"
              label={t('field_link')}
              rules={[{ required: true }]}
            >
              <Input placeholder="https://" />
            </Form.Item>
          )}
          <Form.Item
            name="weight"
            label={t('field_weight')}
            rules={[{ required: true }]}
          >
            <InputNumber min={1} className="!w-full" />
          </Form.Item>
          <Form.Item name="range" label={t('field_range')}>
            <DatePicker.RangePicker
              showTime
              className="!w-full"
              presets={[
                {
                  label: t('preset_week'),
                  value: [dayjs(), dayjs().add(1, 'week')],
                },
                {
                  label: t('preset_month'),
                  value: [dayjs(), dayjs().add(1, 'month')],
                },
                {
                  label: t('preset_quarter'),
                  value: [dayjs(), dayjs().add(3, 'month')],
                },
              ]}
            />
          </Form.Item>
          <Form.Item
            name="enabled"
            label={t('field_enabled')}
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
          {selectedAdType === 'adsense' && (
            <Alert
              type="info"
              showIcon
              className="!mt-2"
              description={t('adsense_stats_note')}
            />
          )}
        </Form>
      </Modal>

      <Modal
        title={
          detailAd ? t('click_detail_title', { title: detailAd.title }) : ''
        }
        open={detailAd !== null}
        onCancel={closeClickDetail}
        footer={null}
        width={900}
        destroyOnHidden
      >
        {detailAd && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-6">
                <div>
                  <div className="text-xs text-gray-400">
                    {t('stat_total_clicks')}
                  </div>
                  <div className="text-xl font-semibold">
                    {stats?.total_clicks ?? '-'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-gray-400">
                    {t('stat_filtered_empty')}
                  </div>
                  <div className="text-xl font-semibold">
                    {stats?.empty_referer_clicks ?? '-'}
                  </div>
                </div>
              </div>
              <Segmented
                value={days}
                onChange={(v) => setDays(v as number)}
                options={[
                  { label: t('range_7d'), value: 7 },
                  { label: t('range_30d'), value: 30 },
                  { label: t('range_90d'), value: 90 },
                ]}
              />
            </div>

            <div>
              <div className="mb-2 text-sm font-medium">{t('trend_title')}</div>
              <Spin spinning={statsLoading}>
                {stats && stats.total_clicks > 0 ? (
                  <div className="flex h-28 items-end gap-[2px] border-b border-gray-200 pt-2 dark:border-zinc-700">
                    {trend.map((d) => (
                      <div
                        key={d.date}
                        className="flex h-full flex-1 items-end"
                        title={`${d.date}: ${d.clicks}`}
                      >
                        <div
                          className="w-full rounded-t bg-blue-400 dark:bg-blue-500"
                          style={{
                            height: `${(d.clicks / maxTrend) * 100}%`,
                          }}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description={t('trend_empty')}
                  />
                )}
              </Spin>
            </div>

            <div>
              <div className="mb-2 text-sm font-medium">
                {t('clicks_title')}
              </div>
              <Table<AdClickItem>
                rowKey="id"
                size="small"
                loading={clicksLoading}
                locale={clicksTableLocale}
                dataSource={clicks}
                pagination={{
                  current: clicksPage,
                  total: clicksTotal,
                  pageSize: 10,
                  showSizeChanger: false,
                  onChange: setClicksPage,
                }}
                columns={[
                  {
                    title: t('click_col_time'),
                    width: 150,
                    render: (_: unknown, c: AdClickItem) =>
                      fmtTime(c.createtime),
                  },
                  {
                    title: t('click_col_referer'),
                    dataIndex: 'referer',
                    ellipsis: true,
                    render: (v: string) => (
                      <a href={v} target="_blank" rel="noopener noreferrer">
                        {v}
                      </a>
                    ),
                  },
                  {
                    title: t('click_col_locale'),
                    dataIndex: 'locale',
                    width: 80,
                  },
                  {
                    title: t('click_col_theme'),
                    dataIndex: 'theme',
                    width: 80,
                  },
                  { title: t('click_col_ip'), dataIndex: 'ip', width: 130 },
                  {
                    title: t('click_col_uid'),
                    dataIndex: 'uid',
                    width: 80,
                    render: (v: number) => (v ? v : '-'),
                  },
                ]}
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
