import { describe, it, expect, vi, beforeEach } from 'vitest';

const prismaMocks = vi.hoisted(() => ({
  user: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    upsert: vi.fn(),
    update: vi.fn(),
    count: vi.fn(),
  },
}));
const sessionMocks = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));

vi.mock('@/lib/db', () => ({ default: prismaMocks }));
vi.mock('@/lib/auth/session', () => sessionMocks);

import { GET, POST } from '@/app/api/admin/users/route';
import { PATCH } from '@/app/api/admin/users/[id]/route';
import { resetRateLimits } from '@/lib/rate-limit';
import {
  IDS,
  adminUser,
  jsonRequest,
  params,
  studentUser,
} from '@/test/fixtures';

beforeEach(() => {
  vi.clearAllMocks();
  resetRateLimits();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  sessionMocks.getCurrentUser.mockResolvedValue(adminUser);
});

describe('GET /api/admin/users', () => {
  it('rejects non-admins', async () => {
    sessionMocks.getCurrentUser.mockResolvedValue(studentUser);
    expect((await GET()).status).toBe(403);
    sessionMocks.getCurrentUser.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
  });

  it('lists serialized users', async () => {
    prismaMocks.user.findMany.mockResolvedValue([adminUser]);
    const body = await (await GET()).json();
    expect(body.users[0]).toEqual({
      id: IDS.admin,
      email: adminUser.email,
      role: 'ADMIN',
      created_at: '2026-01-01T00:00:00.000Z',
    });
  });

  it('returns 500 on database errors', async () => {
    prismaMocks.user.findMany.mockRejectedValue(new Error('db'));
    expect((await GET()).status).toBe(500);
  });
});

describe('POST /api/admin/users', () => {
  it('rejects non-admins', async () => {
    sessionMocks.getCurrentUser.mockResolvedValue(studentUser);
    const res = await POST(jsonRequest({ email: 'x@y.pt', role: 'ADMIN' }));
    expect(res.status).toBe(403);
  });

  it('validates the email and requires an explicit role', async () => {
    expect(
      (await POST(jsonRequest({ email: 'bad', role: 'ADMIN' }))).status
    ).toBe(400);
    expect((await POST(jsonRequest({ email: 'x@y.pt' }))).status).toBe(400);
    expect(
      (await POST(jsonRequest({ email: 'x@y.pt', role: 'ROOT' }))).status
    ).toBe(400);
    expect(prismaMocks.user.upsert).not.toHaveBeenCalled();
  });

  it('creates or updates the user with the given role', async () => {
    prismaMocks.user.findUnique.mockResolvedValue(null);
    prismaMocks.user.upsert.mockResolvedValue({
      ...studentUser,
      role: 'ADMIN',
    });
    const res = await POST(
      jsonRequest({ email: ' A12345@ualg.pt ', role: 'ADMIN' })
    );
    expect(res.status).toBe(200);
    expect(prismaMocks.user.upsert).toHaveBeenCalledWith({
      where: { email: 'a12345@ualg.pt' },
      update: { role: 'ADMIN' },
      create: { email: 'a12345@ualg.pt', role: 'ADMIN' },
    });
    expect((await res.json()).message).toContain('Administrador');
  });

  it('refuses to let an admin demote themselves by email', async () => {
    prismaMocks.user.findUnique.mockResolvedValue(adminUser);
    const res = await POST(
      jsonRequest({ email: adminUser.email, role: 'STUDENT' })
    );
    expect(res.status).toBe(400);
    expect(prismaMocks.user.upsert).not.toHaveBeenCalled();
  });

  it('is rate limited per admin', async () => {
    prismaMocks.user.findUnique.mockResolvedValue(null);
    prismaMocks.user.upsert.mockResolvedValue(studentUser);
    for (let i = 0; i < 30; i++) {
      await POST(jsonRequest({ email: 'x@y.pt', role: 'STUDENT' }));
    }
    const res = await POST(jsonRequest({ email: 'x@y.pt', role: 'STUDENT' }));
    expect(res.status).toBe(429);
  });

  it('returns 500 on database errors', async () => {
    prismaMocks.user.findUnique.mockRejectedValue(new Error('db'));
    const res = await POST(jsonRequest({ email: 'x@y.pt', role: 'ADMIN' }));
    expect(res.status).toBe(500);
  });
});

describe('PATCH /api/admin/users/[id]', () => {
  const patch = (id: string, body: unknown) =>
    PATCH(jsonRequest(body, { method: 'PATCH' }), params({ id }));

  it('rejects non-admins', async () => {
    sessionMocks.getCurrentUser.mockResolvedValue(studentUser);
    expect((await patch(IDS.student, { role: 'ADMIN' })).status).toBe(403);
  });

  it('returns 404 for malformed or unknown ids', async () => {
    expect((await patch('nope', { role: 'ADMIN' })).status).toBe(404);
    prismaMocks.user.findUnique.mockResolvedValue(null);
    expect((await patch(IDS.student, { role: 'ADMIN' })).status).toBe(404);
  });

  it('rejects unknown roles', async () => {
    expect((await patch(IDS.student, { role: 'ROOT' })).status).toBe(400);
  });

  it('blocks self-demotion', async () => {
    prismaMocks.user.findUnique.mockResolvedValue(adminUser);
    expect((await patch(IDS.admin, { role: 'STUDENT' })).status).toBe(400);
  });

  it('blocks demoting the last admin', async () => {
    prismaMocks.user.findUnique.mockResolvedValue({
      ...adminUser,
      id: IDS.admin2,
    });
    prismaMocks.user.count.mockResolvedValue(1);
    expect((await patch(IDS.admin2, { role: 'STUDENT' })).status).toBe(400);
  });

  it('updates the role', async () => {
    prismaMocks.user.findUnique.mockResolvedValue(studentUser);
    prismaMocks.user.update.mockResolvedValue({
      ...studentUser,
      role: 'ADMIN',
    });
    const res = await patch(IDS.student, { role: 'ADMIN' });
    expect(res.status).toBe(200);
    expect((await res.json()).user.role).toBe('ADMIN');
  });

  it('is rate limited per admin', async () => {
    prismaMocks.user.findUnique.mockResolvedValue(studentUser);
    prismaMocks.user.update.mockResolvedValue(studentUser);
    for (let i = 0; i < 30; i++) await patch(IDS.student, { role: 'STUDENT' });
    expect((await patch(IDS.student, { role: 'STUDENT' })).status).toBe(429);
  });

  it('returns 500 on database errors', async () => {
    prismaMocks.user.findUnique.mockRejectedValue(new Error('db'));
    expect((await patch(IDS.student, { role: 'ADMIN' })).status).toBe(500);
  });
});
