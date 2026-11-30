import { describe, expect, it } from 'vitest';
import {
  ADMIN_LEVEL_ADMIN,
  ADMIN_LEVEL_MODERATOR,
  ADMIN_LEVEL_SUPER_MODERATOR,
  isAdmin,
  isModerator,
} from './adminLevel';

describe('adminLevel 权限判断', () => {
  it('isAdmin 仅对 admin_level === 1 返回 true', () => {
    expect(isAdmin({ is_admin: ADMIN_LEVEL_ADMIN })).toBe(true);
    expect(isAdmin({ is_admin: ADMIN_LEVEL_SUPER_MODERATOR })).toBe(false);
    expect(isAdmin({ is_admin: ADMIN_LEVEL_MODERATOR })).toBe(false);
    expect(isAdmin({ is_admin: 0 })).toBe(false);
    expect(isAdmin({ is_admin: -1 })).toBe(false);
    expect(isAdmin({ is_admin: 4 })).toBe(false);
    expect(isAdmin(null)).toBe(false);
    expect(isAdmin(undefined)).toBe(false);
  });

  it('isModerator 对 1..3 返回 true，排除 0 / -1 / >3', () => {
    expect(isModerator({ is_admin: ADMIN_LEVEL_ADMIN })).toBe(true);
    expect(isModerator({ is_admin: ADMIN_LEVEL_SUPER_MODERATOR })).toBe(true);
    expect(isModerator({ is_admin: ADMIN_LEVEL_MODERATOR })).toBe(true);
    expect(isModerator({ is_admin: 0 })).toBe(false);
    expect(isModerator({ is_admin: -1 })).toBe(false);
    expect(isModerator({ is_admin: 4 })).toBe(false);
    expect(isModerator(null)).toBe(false);
    expect(isModerator(undefined)).toBe(false);
  });
});
