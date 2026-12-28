export type RoleCode =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'INSTRUCTOR'
  | 'STUDENT'
  | 'CONTENT_MODERATOR'
  | 'SUPPORT_ADMIN'
  | 'FINANCE_ADMIN';

export const ADMIN_ROLES: RoleCode[] = [
  'ADMIN',
  'SUPER_ADMIN',
  'CONTENT_MODERATOR',
  'SUPPORT_ADMIN',
  'FINANCE_ADMIN',
];

export type PermissionCode =
  // User Management
  | 'user:view'
  | 'user:create'
  | 'user:update'
  | 'user:ban'
  | 'user:restore'
  // Role & Permission Management
  | 'role:view'
  | 'role:update'
  | 'permission:view'
  | 'permission:manage'
  // Course Management
  | 'course:view'
  | 'course:create'
  | 'course:update'
  | 'course:delete'
  | 'course:approve'
  // Instructor Management
  | 'instructor:manage'
  | 'instructor:view'
  // System Admin Access
  | 'admin:access'
  // Finance & Report
  | 'finance:view'
  | 'finance:manage'
  | 'report:view'
  | 'report:resolve'
  | 'audit:view'
  | (string & {});

export interface JwtPayload {
  sub: string;
  roles?: RoleCode[];
  iat?: number;
  exp?: number;
}

/**
 * Client-side safe JWT decoder (0 external dependencies)
 */
export function decodeJwt<T = any>(token: string): T | null {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
}
