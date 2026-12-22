import { describe, it, expect, vi, beforeEach } from 'vitest';

const prismaMocks = vi.hoisted(() => ({
  course: {
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  material: { findMany: vi.fn() },
}));
const sessionMocks = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));
const storageMocks = vi.hoisted(() => ({ deleteFile: vi.fn() }));

vi.mock('@/lib/db', () => ({ default: prismaMocks }));
vi.mock('@/lib/auth/session', () => sessionMocks);
vi.mock('@/lib/storage', () => storageMocks);

import { GET, POST } from '@/app/api/courses/route';
import { PATCH, DELETE } from '@/app/api/courses/[id]/route';
import { resetRateLimits } from '@/lib/rate-limit';
import {
  IDS,
  adminUser,
  jsonRequest,
  params,
  studentUser,
} from '@/test/fixtures';

const dbCourse = {
  id: IDS.course,
  name: 'Redes',
  year: 2,
  semester: 1,
  createdAt: new Date('2026-03-01T00:00:00Z'),
};

beforeEach(() => {
  vi.clearAllMocks();
  resetRateLimits();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  sessionMocks.getCurrentUser.mockResolvedValue(adminUser);
});

describe('GET /api/courses', () => {
  it('requires a session', async () => {
    sessionMocks.getCurrentUser.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
  });

  it('counts every material for admins', async () => {
    prismaMocks.course.findMany.mockResolvedValue([
      { ...dbCourse, _count: { materials: 3 } },
    ]);
    const body = await (await GET()).json();
    expect(body[0].materials_count).toBe(3);
    expect(
      prismaMocks.course.findMany.mock.calls[0][0].include._count.select
        .materials
    ).toBe(true);
  });

  it('counts only approved material for students', async () => {
    sessionMocks.getCurrentUser.mockResolvedValue(studentUser);
    prismaMocks.course.findMany.mockResolvedValue([]);
    await GET();
    expect(
      prismaMocks.course.findMany.mock.calls[0][0].include._count.select
        .materials
    ).toEqual({ where: { reviewStatus: 'approved' } });
  });

  it('returns 500 on database errors', async () => {
    prismaMocks.course.findMany.mockRejectedValue(new Error('db'));
    expect((await GET()).status).toBe(500);
  });
});

describe('POST /api/courses', () => {
  const valid = { name: '  Redes ', year: 2, semester: 1 };

  it('is admin only', async () => {
    sessionMocks.getCurrentUser.mockResolvedValue(studentUser);
    expect((await POST(jsonRequest(valid))).status).toBe(403);
  });

  it.each([
    {},
    { ...valid, name: '' },
    { ...valid, name: 'x'.repeat(121) },
    { ...valid, year: 0 },
    { ...valid, year: 7 },
    { ...valid, semester: 3 },
    { ...valid, semester: '1' },
  ])('rejects invalid data %#', async (body) => {
    expect((await POST(jsonRequest(body))).status).toBe(400);
  });

  it('rejects a non-JSON body', async () => {
    expect((await POST(jsonRequest('x', { raw: true }))).status).toBe(400);
  });

  it('creates a trimmed course', async () => {
    prismaMocks.course.create.mockResolvedValue(dbCourse);
    const res = await POST(jsonRequest(valid));
    expect(res.status).toBe(200);
    expect(prismaMocks.course.create).toHaveBeenCalledWith({
      data: { name: 'Redes', year: 2, semester: 1 },
    });
    expect((await res.json()).materials_count).toBe(0);
  });

  it('is rate limited per admin', async () => {
    prismaMocks.course.create.mockResolvedValue(dbCourse);
    for (let i = 0; i < 30; i++) await POST(jsonRequest(valid));
    expect((await POST(jsonRequest(valid))).status).toBe(429);
  });

  it('returns 500 on database errors', async () => {
    prismaMocks.course.create.mockRejectedValue(new Error('db'));
    expect((await POST(jsonRequest(valid))).status).toBe(500);
  });
});

describe('PATCH /api/courses/[id]', () => {
  const patch = (body: unknown, id: string = IDS.course, raw = false) =>
    PATCH(jsonRequest(body, { method: 'PATCH', raw }), params({ id }));

  it('is admin only', async () => {
    sessionMocks.getCurrentUser.mockResolvedValue(studentUser);
    expect((await patch({ name: 'X' })).status).toBe(403);
  });

  it('returns 404 for malformed ids', async () => {
    expect((await patch({ name: 'X' }, 'nope')).status).toBe(404);
  });

  it.each([{ name: '' }, { name: 5 }, { year: 9 }, { semester: 0 }])(
    'rejects invalid fields %#',
    async (body) => {
      expect((await patch(body)).status).toBe(400);
    }
  );

  it('rejects a non-JSON body', async () => {
    expect((await patch('x', IDS.course, true)).status).toBe(400);
  });

  it('updates only the fields that were sent', async () => {
    prismaMocks.course.update.mockResolvedValue({
      ...dbCourse,
      name: 'Redes II',
      _count: { materials: 4 },
    });
    const res = await patch({ name: ' Redes II ', year: 3, semester: 2 });
    expect(res.status).toBe(200);
    expect(prismaMocks.course.update.mock.calls[0][0].data).toEqual({
      name: 'Redes II',
      year: 3,
      semester: 2,
    });
    expect((await res.json()).materials_count).toBe(4);
  });

  it('accepts an empty update', async () => {
    prismaMocks.course.update.mockResolvedValue({
      ...dbCourse,
      _count: { materials: 0 },
    });
    await patch({});
    expect(prismaMocks.course.update.mock.calls[0][0].data).toEqual({});
  });

  it('is rate limited per admin', async () => {
    prismaMocks.course.update.mockResolvedValue({
      ...dbCourse,
      _count: { materials: 0 },
    });
    for (let i = 0; i < 30; i++) await patch({});
    expect((await patch({})).status).toBe(429);
  });

  it('returns 500 on database errors', async () => {
    prismaMocks.course.update.mockRejectedValue(new Error('db'));
    expect((await patch({ name: 'X' })).status).toBe(500);
  });
});

describe('DELETE /api/courses/[id]', () => {
  const del = (id: string = IDS.course) =>
    DELETE(new Request('http://localhost'), params({ id }));

  it('is admin only', async () => {
    sessionMocks.getCurrentUser.mockResolvedValue(studentUser);
    expect((await del()).status).toBe(403);
  });

  it('returns 404 for malformed ids', async () => {
    expect((await del('nope')).status).toBe(404);
  });

  it('deletes the course, then its stored files', async () => {
    prismaMocks.material.findMany.mockResolvedValue([
      { storagePath: 'u/a.pdf' },
      { storagePath: null },
      { storagePath: 'u/b.pdf' },
    ]);
    const res = await del();
    expect(res.status).toBe(200);
    expect(prismaMocks.course.delete).toHaveBeenCalledWith({
      where: { id: IDS.course },
    });
    expect(storageMocks.deleteFile.mock.calls).toEqual([
      ['u/a.pdf'],
      ['u/b.pdf'],
    ]);
  });

  it('keeps the files when the database delete fails', async () => {
    prismaMocks.material.findMany.mockResolvedValue([
      { storagePath: 'u/a.pdf' },
    ]);
    prismaMocks.course.delete.mockRejectedValue(new Error('db'));
    expect((await del()).status).toBe(500);
    expect(storageMocks.deleteFile).not.toHaveBeenCalled();
  });

  it('is rate limited per admin', async () => {
    prismaMocks.material.findMany.mockResolvedValue([]);
    prismaMocks.course.delete.mockResolvedValue(dbCourse);
    for (let i = 0; i < 30; i++) await del();
    expect((await del()).status).toBe(429);
  });
});
