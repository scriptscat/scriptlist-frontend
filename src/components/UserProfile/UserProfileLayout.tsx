'use client';

import { useState } from 'react';
import type { MenuProps, DescriptionsProps } from 'antd';
import {
  Avatar,
  Card,
  Tabs,
  Tag,
  Button,
  Space,
  Typography,
  message,
  Row,
  Col,
  Badge,
  Tooltip,
  Dropdown,
  Divider,
  Descriptions,
} from 'antd';
import {
  UserOutlined,
  FileTextOutlined,
  HeartOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  CrownOutlined,
  PlusOutlined,
  MessageOutlined,
  ShareAltOutlined,
  ClockCircleOutlined,
  MoreOutlined,
  TeamOutlined,
  TrophyOutlined,
  EnvironmentOutlined,
  EditOutlined,
  MailOutlined,
  LinkOutlined,
  StopOutlined,
} from '@ant-design/icons';
import { useRouter, usePathname, Link } from '@/i18n/routing';
import { useUser } from '@/contexts/UserContext';
import type { GetUserDetailResponse } from '@/lib/api/services/user';
import UserEditModal from './UserEditModal';
import BanUserModal from './BanUserModal';
import BanStatusBar from './BanStatusBar';
import { adminService } from '@/lib/api/services/admin';
import { isAdmin, isModerator } from '@/lib/utils/adminLevel';
import { useSemDateTime } from '@/lib/utils/semdate';
import { useFollowUser } from '@/lib/api/hooks/userClient';
import { useLocale, useTranslations } from 'next-intl';
import { useGlobalConfig } from '@/contexts/GlobalConfigContext';
import {
  externalLinkSettings,
  rewriteExternalLink,
} from '@/lib/external-link/rewrite';

const { Title, Text, Paragraph } = Typography;

interface UserProfileLayoutProps {
  user: GetUserDetailResponse;
  children: React.ReactNode;
}

export default function UserProfileLayout({
  user,
  children,
}: UserProfileLayoutProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user: currentUser } = useUser();
  const activeTab = pathname.includes('/favorites') ? 'favorites' : 'scripts';
  const [isFollowing, setIsFollowing] = useState(user.is_follow);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [banModalVisible, setBanModalVisible] = useState(false);
  const semDateTime = useSemDateTime();
  const { loading: followLoading, followUser } = useFollowUser();
  const t = useTranslations('user.profile');
  const locale = useLocale();
  const globalConfig = useGlobalConfig();

  // 判断是否为当前用户自己
  const isCurrentUser = currentUser?.user_id === user.user_id;

  // 直接使用传入的用户详细数据
  const currentUserData = user;

  // 封禁/解封接口要求管理员（RequireAdmin）；受限资料字段（注册 IP/封禁理由）由后端对版主及以上下发
  const canManageUser = isAdmin(currentUser);
  const canViewStaffFields = isModerator(currentUser);

  // 判断目标用户是否已封禁
  const isBanned = currentUserData.status === 2;

  // 判断是否已注销
  const isDeactivated = currentUserData.status === 4;

  // 「个人网站」和 Markdown 里的外链走同一套规则：白名单外的地址先到中间页，
  // 显示的仍是用户填的原始地址（see docs/specs/2026-12-04-external-link-warning.md）。
  const websiteHref = currentUserData.website
    ? rewriteExternalLink(currentUserData.website, {
        locale,
        ...externalLinkSettings(globalConfig),
      })
    : undefined;

  const tabItems = [
    {
      key: 'scripts',
      label: (
        <Link href={`/users/${user.user_id}`} style={{ color: 'unset' }}>
          <Space>
            <FileTextOutlined />
            <span>{t('my_scripts')}</span>
          </Space>
        </Link>
      ),
      path: '',
    },
    {
      key: 'favorites',
      label: (
        <Link
          href={`/users/${user.user_id}/favorites`}
          style={{ color: 'unset' }}
        >
          <Space>
            <HeartOutlined />
            <span>{t('my_favorites')}</span>
          </Space>
        </Link>
      ),
      path: '/favorites',
    },
  ];

  const handleTabChange = (key: string) => {
    const targetItem = tabItems.find((item) => item.key === key);
    if (targetItem && key !== 'activity') {
      const newPath = `/users/${user.user_id}${targetItem.path}`;
      router.push(newPath);
    }
  };

  const handleFollow = async () => {
    if (!currentUser) {
      message.warning(t('login_required'));
      return;
    }

    try {
      const newFollowStatus = await followUser(user.user_id, isFollowing);
      setIsFollowing(newFollowStatus);
      message.success(
        newFollowStatus ? t('follow_success') : t('unfollow_success'),
      );
    } catch (error: any) {
      console.error('关注操作失败:', error);
      message.error(error.message || t('operation_failed'));
    }
  };

  const handleEditProfile = () => {
    setEditModalVisible(true);
  };

  const handleEditSuccess = (_updatedUser: GetUserDetailResponse) => {
    // 在服务端渲染模式下，需要刷新页面来获取最新数据
    // 或者可以实现客户端状态更新逻辑
    window.location.reload();
    message.success(t('profile_update_success'));
  };

  const handleMessage = () => {
    message.info(t('message_feature_developing'));
  };

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    message.success(t('link_copied'));
  };

  const handleUnban = async () => {
    try {
      await adminService.updateUserStatus(user.user_id, 1);
      message.success(t('unban_success'));
      window.location.reload();
    } catch (error: any) {
      message.error(error?.message || t('operation_failed'));
    }
  };

  const handleBanSuccess = () => {
    setBanModalVisible(false);
    window.location.reload();
  };

  // 更多操作菜单
  const moreMenuItems: MenuProps['items'] = [
    {
      key: 'report',
      label: t('report'),
      icon: <ShareAltOutlined />,
      onClick: () => {
        window.open(
          'https://bbs.tampermonkey.net.cn/forum-75-1.html',
          '_blank',
        );
      },
    },
    // 管理员操作
    ...(canManageUser && !isCurrentUser
      ? [
          { type: 'divider' as const },
          isBanned
            ? {
                key: 'unban',
                label: t('unban_user'),
                icon: <StopOutlined />,
                onClick: handleUnban,
              }
            : {
                key: 'ban',
                label: t('ban_user'),
                icon: <StopOutlined />,
                danger: true,
                onClick: () => setBanModalVisible(true),
              },
        ]
      : []),
  ];

  return (
    <>
      <Row gutter={[24, 24]}>
        {/* 左侧用户信息卡片 */}
        <Col xs={24} lg={8}>
          <Card className="shadow-lg border-0 h-fit sticky">
            {isBanned && !isDeactivated && (
              <BanStatusBar
                expireAt={currentUserData.ban_expire_at ?? 0}
                showDetail={canViewStaffFields}
              />
            )}
            {/* 用户基本信息 */}
            <div className="text-center mb-6">
              <Avatar
                size={100}
                src={isDeactivated ? undefined : currentUserData.avatar}
                icon={<UserOutlined />}
                className={`shadow-lg border-4 border-white mb-4${isBanned ? ' grayscale opacity-85' : ''}`}
              />

              <div className="flex items-center justify-center gap-2 mb-3">
                <Title level={3} className="!mb-0">
                  {isDeactivated ? (
                    <Text type="secondary">{currentUserData.username}</Text>
                  ) : (
                    <Link
                      href={
                        'https://bbs.tampermonkey.net.cn/?' +
                        currentUserData.user_id
                      }
                      target="_blank"
                    >
                      {currentUserData.username}
                    </Link>
                  )}
                </Title>
              </div>

              {isDeactivated ? (
                <Tag color="default" className="mb-4">
                  {t('account_deactivated')}
                </Tag>
              ) : (
                <>
                  {/* 用户描述 */}
                  {currentUserData.description && (
                    <Paragraph className="text-gray-600 dark:text-gray-300 text-sm mb-0">
                      {currentUserData.description}
                    </Paragraph>
                  )}

                  <div className="flex justify-center gap-2 mb-4">
                    {currentUserData.is_admin === 1 && (
                      <Tag color="gold" icon={<CrownOutlined />}>
                        {t('administrator')}
                      </Tag>
                    )}
                  </div>

                  {/* 操作按钮 */}
                  <Space
                    direction="vertical"
                    size="middle"
                    className="w-full mb-6"
                  >
                    {isCurrentUser ? (
                      <Button
                        type="primary"
                        icon={<EditOutlined />}
                        onClick={handleEditProfile}
                        size="large"
                        block
                      >
                        {t('edit_profile')}
                      </Button>
                    ) : (
                      <Button
                        type={isFollowing ? 'default' : 'primary'}
                        icon={
                          isFollowing ? (
                            <CheckCircleOutlined />
                          ) : (
                            <PlusOutlined />
                          )
                        }
                        onClick={handleFollow}
                        loading={followLoading}
                        size="large"
                        block
                      >
                        {isFollowing ? t('followed') : t('follow')}
                      </Button>
                    )}
                    {!isCurrentUser && (
                      <Space.Compact className="w-full">
                        <Button
                          icon={<MessageOutlined />}
                          onClick={handleMessage}
                          className="flex-1"
                          href={`https://bbs.tampermonkey.net.cn/home.php?mod=space&do=pm&subop=view&touid=${user.user_id}#last`}
                          target="_blank"
                        >
                          {t('private_message')}
                        </Button>
                        <Button
                          icon={<ShareAltOutlined />}
                          onClick={handleShare}
                        />
                        <Dropdown
                          menu={{ items: moreMenuItems }}
                          placement="bottomRight"
                        >
                          <Button icon={<MoreOutlined />} />
                        </Dropdown>
                      </Space.Compact>
                    )}
                  </Space>
                </>
              )}
            </div>

            {!isDeactivated && (
              <>
                <Divider />

                {/* 用户详细信息 */}
                <Descriptions
                  column={1}
                  size="small"
                  className="mb-6"
                  items={
                    [
                      {
                        key: 'join_time',
                        label: (
                          <Text type="secondary">
                            <CalendarOutlined className="mr-1" />
                            {t('join_time')}
                          </Text>
                        ),
                        children: semDateTime(currentUserData.join_time),
                      },
                      ...(currentUserData.last_active
                        ? [
                            {
                              key: 'last_active',
                              label: (
                                <Text type="secondary">
                                  <ClockCircleOutlined className="mr-1" />
                                  {t('last_active')}
                                </Text>
                              ),
                              children: semDateTime(
                                currentUserData.last_active,
                              ),
                            },
                          ]
                        : []),
                      ...(currentUserData.email
                        ? [
                            {
                              key: 'email',
                              label: (
                                <Text type="secondary">
                                  <MailOutlined className="mr-1" />
                                  {t('email')}
                                </Text>
                              ),
                              children: currentUserData.email,
                            },
                          ]
                        : []),
                      ...(currentUserData.location
                        ? [
                            {
                              key: 'location',
                              label: (
                                <Text type="secondary">
                                  <EnvironmentOutlined className="mr-1" />
                                  {t('location')}
                                </Text>
                              ),
                              children: currentUserData.location,
                            },
                          ]
                        : []),
                      ...(currentUserData.website
                        ? [
                            {
                              key: 'website',
                              label: (
                                <Text type="secondary">
                                  <LinkOutlined className="mr-1" />
                                  {t('personal_website')}
                                </Text>
                              ),
                              children: (
                                <a
                                  href={websiteHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  {currentUserData.website}
                                </a>
                              ),
                            },
                          ]
                        : []),
                      {
                        key: 'followers',
                        label: (
                          <Text type="secondary">
                            <TeamOutlined className="mr-1" />
                            {t('follow_section')}
                          </Text>
                        ),
                        children: t('followers_following', {
                          followers: currentUserData.followers,
                          following: currentUserData.following,
                        }),
                      },
                      // 管理员/版主可见信息（与后端 fillViewerScopedFields 口径一致）
                      ...(canViewStaffFields && currentUserData.register_ip
                        ? [
                            {
                              key: 'register_ip',
                              label: (
                                <Text type="secondary">{t('register_ip')}</Text>
                              ),
                              children: (
                                <span>
                                  {currentUserData.register_ip}
                                  {currentUserData.register_ip_location && (
                                    <Text
                                      type="secondary"
                                      className="ml-1 text-xs"
                                    >
                                      {'('}
                                      {currentUserData.register_ip_location}
                                      {')'}
                                    </Text>
                                  )}
                                </span>
                              ),
                            },
                          ]
                        : []),
                      ...(canViewStaffFields &&
                      isBanned &&
                      currentUserData.ban_reason
                        ? [
                            {
                              key: 'ban_reason',
                              label: (
                                <Text type="danger">{t('ban_reason')}</Text>
                              ),
                              children: currentUserData.ban_reason,
                            },
                          ]
                        : []),
                      ...(currentUserData.register_email
                        ? [
                            {
                              key: 'register_email',
                              label: (
                                <Text type="secondary">
                                  {t('register_email')}
                                </Text>
                              ),
                              children: currentUserData.register_email,
                            },
                          ]
                        : []),
                    ] satisfies DescriptionsProps['items']
                  }
                />

                {/* 成就徽章 */}
                <Divider />
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <TrophyOutlined className="text-yellow-500" />
                    <Text strong>{t('achievement_badges')}</Text>
                    <Badge
                      count={currentUserData.badge.length}
                      color="#faad14"
                    />
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {currentUserData.badge.slice(0, 6).map((badge, index) => (
                      <Tooltip
                        key={index}
                        title={badge.description}
                        placement="top"
                      >
                        <Tag color="blue" className="mb-1 cursor-help text-xs">
                          {'🏆'} {badge.name}
                        </Tag>
                      </Tooltip>
                    ))}
                    {currentUserData.badge.length > 6 && (
                      <Tag className="mb-1 text-xs">
                        {'+'}
                        {currentUserData.badge.length - 6}
                      </Tag>
                    )}
                  </div>
                </div>
              </>
            )}
          </Card>
        </Col>

        {/* 右侧主要内容区域 */}
        <Col xs={24} lg={16}>
          <Card
            data-testid="user-profile-content-card"
            className="shadow-lg border-0 max-md:!border-0 max-md:!bg-transparent max-md:!shadow-none"
            classNames={{ body: 'max-md:!p-0' }}
          >
            <Tabs
              activeKey={activeTab}
              onChange={handleTabChange}
              size="large"
              items={tabItems.map((item) => ({
                key: item.key,
                label: item.label,
              }))}
            />
            <div>{children}</div>
          </Card>
        </Col>
      </Row>

      {/* 编辑个人信息模态框 */}
      <UserEditModal
        visible={editModalVisible}
        user={currentUserData}
        onCancel={() => setEditModalVisible(false)}
        onSuccess={handleEditSuccess}
      />

      {/* 封禁用户模态框 */}
      <BanUserModal
        visible={banModalVisible}
        userId={user.user_id}
        username={user.username}
        onCancel={() => setBanModalVisible(false)}
        onSuccess={handleBanSuccess}
      />
    </>
  );
}
