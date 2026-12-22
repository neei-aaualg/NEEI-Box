import { describe, it, expect, vi, beforeEach } from 'vitest';

const prismaMocks = vi.hoisted(() => ({ user: { count: vi.fn() } }));
vi.mock('@/lib/db', () => ({ default: prismaMocks }));

import {
  checkRoleChange,
  parseRole,
  roleLabel,
  serializeUser,
} from '@/lib/users';
import { adminUser, studentUser, IDS } from '@/test/fixtures';

describe('checkRoleChange', () => {
  beforeEach(() => vi.clearAllMocks());

  it('allows changes when there is no existing user', async () => {
    expect(await checkRoleChange(adminUser, null, 'STUDENT')).toEqual({
      ok: true,
    });
  });

  it('allows promotions and changes to students', async () => {
    expect(await checkRoleChange(adminUser, studentUser, 'ADMIN')).toEqual({
      ok: true,
    });
    expect(await checkRoleChange(adminUser, studentUser, 'STUDENT')).toEqual({
      ok: true,
    });
  });

  it('blocks self-demotion', async () => {
    const result = await checkRoleChange(adminUser, adminUser, 'STUDENT');
    expect(result.ok).toBe(false);
    expect(prismaMocks.user.count).not.toHaveBeenCalled();
  });

  it('blocks demoting the last admin', async () => {
    prismaMocks.user.count.mockResolvedValue(1);
    const other = { id: IDS.admin2, role: 'ADMIN' as const };
    const result = await checkRoleChange({ id: IDS.student }, other, 'STUDENT');
    expect(result).toEqual({
      ok: false,
      error: 'Tem de haver pelo menos um administrador.',
    });
  });

  it('allows demoting an admin when others remain', async () => {
    prismaMocks.user.count.mockResolvedValue(2);
    const other = { id: IDS.admin2, role: 'ADMIN' as const };
    expect(await checkRoleChange(adminUser, other, 'STUDENT')).toEqual({
      ok: true,
    });
  });
});

describe('helpers', () => {
  it('parses roles strictly', () => {
    expect(parseRole('ADMIN')).toBe('ADMIN');
    expect(parseRole('STUDENT')).toBe('STUDENT');
    expect(parseRole('admin')).toBeNull();
    expect(parseRole(undefined)).toBeNull();
  });

  it('labels roles in Portuguese', () => {
    expect(roleLabel('ADMIN')).toBe('Administrador');
    expect(roleLabel('STUDENT')).toBe('Estudante');
  });

  it('serializes users with snake_case dates', () => {
    expect(serializeUser(studentUser)).toEqual({
      id: IDS.student,
      email: 'a12345@ualg.pt',
      role: 'STUDENT',
      created_at: '2026-02-01T00:00:00.000Z',
    });
  });
});
