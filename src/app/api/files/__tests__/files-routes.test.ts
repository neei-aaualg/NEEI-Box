import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { Readable } from 'stream';

const sessionMocks = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));
const storageMocks = vi.hoisted(() => ({
  getFileStats: vi.fn(),
  getFileStream: vi.fn(),
}));
const prismaMocks = vi.hoisted(() => ({ material: { findFirst: vi.fn() } }));

vi.mock('@/lib/auth/session', () => sessionMocks);
vi.mock('@/lib/storage', () => storageMocks);
vi.mock('@/lib/db', () => ({ default: prismaMocks }));

import { GET } from '@/app/api/files/[...path]/route';
import { GET as healthGET } from '@/app/api/health/route';
import { IDS, adminUser, params, studentUser } from '@/test/fixtures';

const request = () => new NextRequest('http://localhost/api/files/u/a.pdf');
const get = (parts: string[]) => GET(request(), params({ path: parts }));

function serve(fileName: string, size = 3) {
  storageMocks.getFileStats.mockResolvedValue({
    fullPath: `/uploads/u/${fileName}`,
    size,
  });
  storageMocks.getFileStream.mockImplementation(() =>
    Readable.from(Buffer.from('abc'))
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  sessionMocks.getCurrentUser.mockResolvedValue(studentUser);
  prismaMocks.material.findFirst.mockResolvedValue({
    reviewStatus: 'approved',
    uploadedById: IDS.student2,
  });
});

describe('GET /api/files/[...path]', () => {
  it('requires a session', async () => {
    sessionMocks.getCurrentUser.mockResolvedValue(null);
    expect((await get(['u', 'a.pdf'])).status).toBe(401);
  });

  it('returns 404 for files that belong to no material', async () => {
    prismaMocks.material.findFirst.mockResolvedValue(null);
    expect((await get(['u', 'a.pdf'])).status).toBe(404);
    expect(storageMocks.getFileStats).not.toHaveBeenCalled();
  });

  it("hides other people's pending uploads from students", async () => {
    prismaMocks.material.findFirst.mockResolvedValue({
      reviewStatus: 'pending',
      uploadedById: IDS.student2,
    });
    expect((await get(['u', 'a.pdf'])).status).toBe(404);
  });

  it('lets students read their own pending uploads', async () => {
    prismaMocks.material.findFirst.mockResolvedValue({
      reviewStatus: 'pending',
      uploadedById: IDS.student,
    });
    serve('a.pdf');
    expect((await get(['u', 'a.pdf'])).status).toBe(200);
  });

  it('lets admins read pending uploads', async () => {
    sessionMocks.getCurrentUser.mockResolvedValue(adminUser);
    prismaMocks.material.findFirst.mockResolvedValue({
      reviewStatus: 'pending',
      uploadedById: IDS.student2,
    });
    serve('a.pdf');
    expect((await get(['u', 'a.pdf'])).status).toBe(200);
  });

  it('returns 404 when the file is missing on disk', async () => {
    storageMocks.getFileStats.mockResolvedValue(null);
    expect((await get(['u', 'a.pdf'])).status).toBe(404);
  });

  it('returns 404 when storage throws (e.g. path traversal)', async () => {
    storageMocks.getFileStats.mockRejectedValue(new Error('invalid'));
    expect((await get(['..', 'etc', 'passwd'])).status).toBe(404);
  });

  it('serves PDFs as attachments with security headers', async () => {
    serve('a.pdf');
    const res = await get(['u', 'a.pdf']);
    expect(prismaMocks.material.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { storagePath: 'u/a.pdf' } })
    );
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(res.headers.get('content-disposition')).toBe(
      'attachment; filename="a.pdf"'
    );
    expect(res.headers.get('content-security-policy')).toContain('sandbox');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('cross-origin-resource-policy')).toBe('same-origin');
    expect(res.headers.get('content-length')).toBe('3');
    expect(await res.text()).toBe('abc');
  });

  it('serves raster images inline', async () => {
    serve('foto.png');
    const res = await get(['u', 'foto.png']);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(res.headers.get('content-disposition')).toMatch(/^inline/);
  });

  it('neutralizes active content such as SVG', async () => {
    serve('x.svg');
    const res = await get(['u', 'x.svg']);
    expect(res.headers.get('content-type')).toBe('application/octet-stream');
    expect(res.headers.get('content-disposition')).toMatch(/^attachment/);
  });

  it('falls back to octet-stream and sanitizes the file name', async () => {
    serve('we"ird name.xyz');
    const res = await get(['u', 'x']);
    expect(res.headers.get('content-type')).toBe('application/octet-stream');
    expect(res.headers.get('content-disposition')).toBe(
      'attachment; filename="we_ird_name.xyz"'
    );
  });

  it('treats a missing path as empty', async () => {
    prismaMocks.material.findFirst.mockResolvedValue(null);
    await GET(request(), params({} as { path: string[] }));
    expect(prismaMocks.material.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { storagePath: '' } })
    );
  });
});

describe('GET /api/health', () => {
  it('reports ok', async () => {
    const res = await healthGET();
    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe('ok');
  });
});
