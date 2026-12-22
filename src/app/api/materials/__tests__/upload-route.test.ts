import { describe, it, expect, vi, beforeEach } from 'vitest';

const sessionMocks = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));
const prismaMocks = vi.hoisted(() => ({
  course: { findUnique: vi.fn() },
  material: { create: vi.fn() },
  tag: { findMany: vi.fn() },
}));
const storageMocks = vi.hoisted(() => ({
  saveFileStream: vi.fn(),
  checkStorageCapacity: vi.fn(),
  FileSizeLimitError: class FileSizeLimitError extends Error {},
}));

vi.mock('@/lib/auth/session', () => sessionMocks);
vi.mock('@/lib/db', () => ({ default: prismaMocks }));
vi.mock('@/lib/storage', () => ({
  ...storageMocks,
  MAX_FILE_SIZE_MB: 1,
  MAX_FILE_SIZE_BYTES: 1024 * 1024,
}));

import { POST } from '@/app/api/materials/upload/route';
import { resetRateLimits } from '@/lib/rate-limit';
import { IDS, adminUser, studentUser } from '@/test/fixtures';

const baseFields = { course_id: IDS.course, title: '  Resumo  ' };

function upload(
  fields: Record<string, string | string[] | undefined> = baseFields,
  file: File | string | null = pdf(),
  headers: Record<string, string> = {}
) {
  const form = new FormData();
  if (file !== null) form.append('file', file);
  for (const [key, value] of Object.entries(fields)) {
    for (const item of [value ?? []].flat()) form.append(key, item);
  }
  return POST(
    new Request('http://localhost/api/materials/upload', {
      method: 'POST',
      body: form,
      headers,
    })
  );
}

function pdf(name = 'apontamentos.pdf', size = 16): File {
  return new File([new Uint8Array(size).fill(65)], name, {
    type: 'application/pdf',
  });
}

const created = {
  id: IDS.material,
  courseId: IDS.course,
  title: 'Resumo',
  tags: [],
  storagePath: `${IDS.student}/x-apontamentos.pdf`,
  webUrl: `/api/files/${IDS.student}/x-apontamentos.pdf`,
  fileName: 'apontamentos.pdf',
  fileType: 'pdf',
  fileSize: 16,
  reviewStatus: 'pending',
  uploadedById: IDS.student,
  createdAt: new Date('2026-05-01T00:00:00Z'),
};

beforeEach(() => {
  vi.clearAllMocks();
  resetRateLimits();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  sessionMocks.getCurrentUser.mockResolvedValue(studentUser);
  storageMocks.checkStorageCapacity.mockResolvedValue({ allowed: true });
  prismaMocks.course.findUnique.mockResolvedValue({ id: IDS.course });
  storageMocks.saveFileStream.mockImplementation(async (path: string) => ({
    storagePath: path,
    webUrl: `/api/files/${path}`,
  }));
  prismaMocks.material.create.mockResolvedValue(created);
  prismaMocks.tag.findMany.mockResolvedValue([]);
});

function existingTags(...slugs: string[]) {
  prismaMocks.tag.findMany.mockResolvedValue(slugs.map((slug) => ({ slug })));
}

describe('POST /api/materials/upload', () => {
  it('requires a session', async () => {
    sessionMocks.getCurrentUser.mockResolvedValue(null);
    expect((await upload()).status).toBe(401);
  });

  it('refuses bodies whose declared size is too large', async () => {
    const res = await upload(baseFields, pdf(), {
      'content-length': String(3 * 1024 * 1024),
    });
    expect(res.status).toBe(413);
  });

  it('returns 400 when the body is not multipart', async () => {
    const res = await POST(
      new Request('http://localhost/api/materials/upload', {
        method: 'POST',
        body: 'plain',
        headers: { 'content-type': 'text/plain' },
      })
    );
    expect(res.status).toBe(400);
  });

  it.each([
    [{ title: 'T' }, pdf()],
    [{ ...baseFields, course_id: 'nope' }, pdf()],
    [{ course_id: IDS.course }, pdf()],
    [{ ...baseFields, title: 'x'.repeat(161) }, pdf()],
    [baseFields, null],
    [baseFields, 'not-a-file'],
  ])('rejects missing or invalid fields %#', async (fields, file) => {
    expect((await upload(fields, file)).status).toBe(400);
  });

  it('rejects tag names over the limit', async () => {
    const res = await upload({ ...baseFields, tags: ['x'.repeat(41)] });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain('40 caracteres');
  });

  it.each([
    'setup.exe',
    'setup.EXE',
    'setup.exe.',
    'setup.exe  ',
    'setup.exe._',
  ])('rejects executables named %j', async (name) => {
    const res = await upload({ ...baseFields, original_name: name });
    expect(res.status).toBe(415);
  });

  it('rejects executables hidden in the file name when original_name is absent', async () => {
    expect((await upload(baseFields, pdf('setup.exe'))).status).toBe(415);
  });

  it('rejects empty files', async () => {
    expect((await upload(baseFields, pdf('a.pdf', 0))).status).toBe(400);
  });

  it('rejects files over the size limit', async () => {
    const res = await upload(baseFields, pdf('a.pdf', 1024 * 1024 + 1));
    expect(res.status).toBe(413);
  });

  it('returns 507 when the volume is full', async () => {
    storageMocks.checkStorageCapacity.mockResolvedValue({
      allowed: false,
      error: 'Cheio.',
    });
    const res = await upload();
    expect(res.status).toBe(507);
    expect((await res.json()).error).toBe('Cheio.');
  });

  it('uses a default message when the capacity check gives none', async () => {
    storageMocks.checkStorageCapacity.mockResolvedValue({ allowed: false });
    expect((await (await upload()).json()).error).toContain('espaço');
  });

  it('returns 404 for an unknown course', async () => {
    prismaMocks.course.findUnique.mockResolvedValue(null);
    expect((await upload()).status).toBe(404);
  });

  it('stores student uploads as pending under the user folder', async () => {
    existingTags('teorica', 'exame');
    const res = await upload({
      ...baseFields,
      tags: [' Teórica ', 'Exame', 'exame', ''],
    });
    expect(res.status).toBe(200);
    const path = storageMocks.saveFileStream.mock.calls[0][0] as string;
    expect(path).toMatch(
      new RegExp(`^${IDS.student}/[0-9a-f-]{36}-apontamentos\\.pdf$`)
    );
    expect(prismaMocks.material.create.mock.calls[0][0].data).toMatchObject({
      title: 'Resumo',
      reviewStatus: 'pending',
      fileName: 'apontamentos.pdf',
      fileType: 'pdf',
      fileSize: 16,
    });
    expect(prismaMocks.material.create.mock.calls[0][0].data.tags).toEqual({
      create: [
        { position: 0, tag: { connect: { slug: 'teorica' } } },
        { position: 1, tag: { connect: { slug: 'exame' } } },
      ],
    });
    expect(prismaMocks.tag.findMany).toHaveBeenCalledWith({
      where: { slug: { in: ['teorica', 'exame'] } },
      select: { slug: true },
    });
    expect((await res.json()).message).toContain('aprovar');
  });

  it('rejects more tags than allowed', async () => {
    const tags = Array.from({ length: 11 }, (_, i) => `Etiqueta ${i}`);
    expect((await upload({ ...baseFields, tags })).status).toBe(400);
  });

  it('does not let students create new tags', async () => {
    existingTags('exame');
    const res = await upload({ ...baseFields, tags: ['Exame', 'Inventada'] });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain('já existem');
    expect(storageMocks.saveFileStream).not.toHaveBeenCalled();
  });

  it('lets admins create new tags', async () => {
    sessionMocks.getCurrentUser.mockResolvedValue(adminUser);
    existingTags('exame');
    await upload({ ...baseFields, tags: ['Exame', 'Época de recurso'] });
    expect(prismaMocks.material.create.mock.calls[0][0].data.tags).toEqual({
      create: [
        {
          position: 0,
          tag: {
            connectOrCreate: {
              where: { slug: 'exame' },
              create: { name: 'Exame', slug: 'exame' },
            },
          },
        },
        {
          position: 1,
          tag: {
            connectOrCreate: {
              where: { slug: 'epoca de recurso' },
              create: { name: 'Época de recurso', slug: 'epoca de recurso' },
            },
          },
        },
      ],
    });
  });

  it('refuses new tag names with symbols, even from admins', async () => {
    sessionMocks.getCurrentUser.mockResolvedValue(adminUser);
    const res = await upload({ ...baseFields, tags: ['<script>'] });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain('letras, números');
  });

  it('refuses tag names with hidden characters', async () => {
    sessionMocks.getCurrentUser.mockResolvedValue(adminUser);
    const res = await upload({ ...baseFields, tags: ['Exa\u200Bme'] });
    expect(res.status).toBe(400);
  });

  it('skips the tag lookup when there are no tags', async () => {
    await upload();
    expect(prismaMocks.tag.findMany).not.toHaveBeenCalled();
  });

  it('returns the material with its tags', async () => {
    existingTags('exame');
    prismaMocks.material.create.mockResolvedValue({
      ...created,
      tags: [
        {
          tag: { id: 't', name: 'Exame', slug: 'exame', createdAt: new Date() },
        },
      ],
    });
    const body = await (
      await upload({ ...baseFields, tags: ['Exame'] })
    ).json();
    expect(body.material.tags).toEqual([{ name: 'Exame', slug: 'exame' }]);
  });

  it('publishes admin uploads straight away', async () => {
    sessionMocks.getCurrentUser.mockResolvedValue(adminUser);
    const res = await upload();
    expect(prismaMocks.material.create.mock.calls[0][0].data.reviewStatus).toBe(
      'approved'
    );
    expect((await res.json()).message).toBe('Material publicado.');
  });

  it('prefers original_name, then the file name, then a default', async () => {
    await upload({ ...baseFields, original_name: 'Exame 2025.pdf' });
    expect(prismaMocks.material.create.mock.calls[0][0].data.fileName).toBe(
      'Exame 2025.pdf'
    );

    await upload(baseFields, pdf('slides.pptx'));
    expect(prismaMocks.material.create.mock.calls[1][0].data.fileName).toBe(
      'slides.pptx'
    );

    await upload(baseFields, pdf(' '));
    expect(prismaMocks.material.create.mock.calls[2][0].data.fileName).toBe(
      'material'
    );
  });

  it('maps a mid-stream size overflow to 413', async () => {
    storageMocks.saveFileStream.mockRejectedValue(
      new storageMocks.FileSizeLimitError('too big')
    );
    expect((await upload()).status).toBe(413);
  });

  it('returns 500 when saving fails for another reason', async () => {
    storageMocks.saveFileStream.mockRejectedValue(new Error('disk'));
    expect((await upload()).status).toBe(500);
  });

  it('limits uploads per user', async () => {
    for (let i = 0; i < 30; i++) await upload();
    expect((await upload()).status).toBe(429);
  });
});
