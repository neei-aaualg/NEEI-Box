import { describe, it, expect, vi, beforeEach } from 'vitest';

const prismaMocks = vi.hoisted(() => ({
  material: {
    findUnique: vi.fn(),
    delete: vi.fn(),
    update: vi.fn(),
  },
}));
const sessionMocks = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));
const storageMocks = vi.hoisted(() => ({ deleteFile: vi.fn() }));

vi.mock('@/lib/db', () => ({ default: prismaMocks }));
vi.mock('@/lib/auth/session', () => sessionMocks);
vi.mock('@/lib/storage', () => storageMocks);

import { DELETE } from '@/app/api/materials/[id]/route';
import { POST as reviewPOST } from '@/app/api/materials/[id]/review/route';
import { resetRateLimits } from '@/lib/rate-limit';
import {
  IDS,
  adminUser,
  jsonRequest,
  params,
  studentUser,
} from '@/test/fixtures';

const dbMaterial = {
  id: IDS.material,
  courseId: IDS.course,
  title: 'Resumo',
  tags: [],
  storagePath: 'u/a.pdf',
  webUrl: '/api/files/u/a.pdf',
  fileName: 'a.pdf',
  fileType: 'pdf',
  fileSize: 10,
  reviewStatus: 'approved',
  uploadedById: IDS.student,
  createdAt: new Date('2026-04-01T00:00:00Z'),
};

beforeEach(() => {
  vi.clearAllMocks();
  resetRateLimits();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  sessionMocks.getCurrentUser.mockResolvedValue(adminUser);
});

describe('DELETE /api/materials/[id]', () => {
  const del = (id: string = IDS.material) =>
    DELETE(new Request('http://localhost'), params({ id }));

  it('is admin only', async () => {
    sessionMocks.getCurrentUser.mockResolvedValue(studentUser);
    expect((await del()).status).toBe(403);
    sessionMocks.getCurrentUser.mockResolvedValue(null);
    expect((await del()).status).toBe(401);
  });

  it('returns 404 for malformed or unknown ids', async () => {
    expect((await del('nope')).status).toBe(404);
    prismaMocks.material.findUnique.mockResolvedValue(null);
    expect((await del()).status).toBe(404);
  });

  it('deletes the record and then the file', async () => {
    prismaMocks.material.findUnique.mockResolvedValue({
      storagePath: 'u/a.pdf',
    });
    expect((await del()).status).toBe(200);
    expect(prismaMocks.material.delete).toHaveBeenCalled();
    expect(storageMocks.deleteFile).toHaveBeenCalledWith('u/a.pdf');
  });

  it('skips the file when there is none', async () => {
    prismaMocks.material.findUnique.mockResolvedValue({ storagePath: null });
    await del();
    expect(storageMocks.deleteFile).not.toHaveBeenCalled();
  });

  it('is rate limited per admin', async () => {
    prismaMocks.material.findUnique.mockResolvedValue({ storagePath: null });
    for (let i = 0; i < 60; i++) await del();
    expect((await del()).status).toBe(429);
  });

  it('returns 500 on database errors', async () => {
    prismaMocks.material.findUnique.mockRejectedValue(new Error('db'));
    expect((await del()).status).toBe(500);
  });
});

describe('POST /api/materials/[id]/review', () => {
  const review = (body: unknown, id: string = IDS.material) =>
    reviewPOST(jsonRequest(body), params({ id }));

  it('is admin only', async () => {
    sessionMocks.getCurrentUser.mockResolvedValue(studentUser);
    expect((await review({ status: 'approved' })).status).toBe(403);
  });

  it('returns 404 for malformed or unknown ids', async () => {
    expect((await review({ status: 'approved' }, 'nope')).status).toBe(404);
    prismaMocks.material.findUnique.mockResolvedValue(null);
    expect((await review({ status: 'approved' })).status).toBe(404);
  });

  it.each([{}, { status: 'pending' }, { status: 'APPROVED' }])(
    'rejects invalid status %#',
    async (body) => {
      expect((await review(body)).status).toBe(400);
    }
  );

  it('deletes rejected material and its file', async () => {
    prismaMocks.material.findUnique.mockResolvedValue(dbMaterial);
    const res = await review({ status: 'rejected' });
    expect((await res.json()).deleted).toBe(true);
    expect(prismaMocks.material.delete).toHaveBeenCalled();
    expect(storageMocks.deleteFile).toHaveBeenCalledWith('u/a.pdf');
  });

  it('rejects material without a stored file', async () => {
    prismaMocks.material.findUnique.mockResolvedValue({
      ...dbMaterial,
      storagePath: null,
    });
    await review({ status: 'rejected' });
    expect(storageMocks.deleteFile).not.toHaveBeenCalled();
  });

  it('approves material', async () => {
    prismaMocks.material.findUnique.mockResolvedValue(dbMaterial);
    prismaMocks.material.update.mockResolvedValue(dbMaterial);
    const body = await (await review({ status: 'approved' })).json();
    expect(body.material.review_status).toBe('approved');
    expect(prismaMocks.material.update).toHaveBeenCalledWith({
      where: { id: IDS.material },
      data: { reviewStatus: 'approved' },
      include: {
        tags: { include: { tag: true }, orderBy: { position: 'asc' } },
      },
    });
  });

  it('is rate limited per admin', async () => {
    prismaMocks.material.findUnique.mockResolvedValue(null);
    for (let i = 0; i < 60; i++) await review({ status: 'approved' });
    expect((await review({ status: 'approved' })).status).toBe(429);
  });

  it('returns 500 on database errors', async () => {
    prismaMocks.material.findUnique.mockRejectedValue(new Error('db'));
    expect((await review({ status: 'approved' })).status).toBe(500);
  });
});
