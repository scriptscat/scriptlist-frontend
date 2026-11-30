/**
 * 与后端 internal/model/auth.go 中的 AdminLevel 枚举保持一致：
 * 1 = 管理员（Admin）
 * 2 = 超级版主（SuperModerator）
 * 3 = 版主（Moderator）
 * 0 / -1 / 其它 = 非管理角色（含 Discuz 迁移残留的 -1 特殊组）
 */
export const ADMIN_LEVEL_ADMIN = 1;
export const ADMIN_LEVEL_SUPER_MODERATOR = 2;
export const ADMIN_LEVEL_MODERATOR = 3;

export interface AdminLevelHolder {
  is_admin?: number | null;
}

/** 仅管理员（admin_level === 1），对应后端 RequireAdmin / IsAdmin(model.Admin) */
export function isAdmin(user: AdminLevelHolder | null | undefined): boolean {
  return user?.is_admin === ADMIN_LEVEL_ADMIN;
}

/** 管理员、超级版主或版主（1 <= admin_level <= 3），对应后端 RequireModerator / IsAdmin(model.Moderator) */
export function isModerator(
  user: AdminLevelHolder | null | undefined,
): boolean {
  const level = user?.is_admin ?? 0;
  return level >= ADMIN_LEVEL_ADMIN && level <= ADMIN_LEVEL_MODERATOR;
}
