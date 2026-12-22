import { describe, it, expect, vi } from 'vitest';

const sessionMocks = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));
vi.mock('@/lib/auth/session', () => sessionMocks);

import { requireAdmin, requireUser } from '@/lib/auth/guards';
import { adminUser, studentUser } from '@/test/fixtures';

describe('requireUser', () => {
  it('returns 401 without a session', async () => {
    sessionMocks.getCurrentUser.mockResolvedValue(null);
    expect((await requireUser()).response?.status).toBe(401);
  });

  it('returns the user with a session', async () => {
    sessionMocks.getCurrentUser.mockResolvedValue(studentUser);
    expect((await requireUser()).user).toBe(studentUser);
  });
});

describe('requireAdmin', () => {
  it('returns 401 without a session', async () => {
    sessionMocks.getCurrentUser.mockResolvedValue(null);
    expect((await requireAdmin()).response?.status).toBe(401);
  });

  it('returns 403 for students', async () => {
    sessionMocks.getCurrentUser.mockResolvedValue(studentUser);
    expect((await requireAdmin()).response?.status).toBe(403);
  });

  it('returns the admin', async () => {
    sessionMocks.getCurrentUser.mockResolvedValue(adminUser);
    expect((await requireAdmin()).user).toBe(adminUser);
  });
});
