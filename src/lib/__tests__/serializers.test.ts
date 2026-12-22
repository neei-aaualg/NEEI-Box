import { describe, it, expect } from 'vitest';
import { serializeCourse, serializeMaterial } from '@/lib/serializers';

const createdAt = new Date('2026-03-01T10:00:00Z');

describe('serializeCourse', () => {
  const course = { id: 'c', name: 'Redes', year: 2, semester: 1, createdAt };

  it('defaults the material count to zero', () => {
    expect(serializeCourse(course)).toEqual({
      id: 'c',
      name: 'Redes',
      year: 2,
      semester: 1,
      created_at: '2026-03-01T10:00:00.000Z',
      materials_count: 0,
    });
  });

  it('uses the given count', () => {
    expect(serializeCourse(course, 7).materials_count).toBe(7);
  });
});

describe('serializeMaterial', () => {
  it('maps database fields to the API shape', () => {
    expect(
      serializeMaterial({
        id: 'm',
        courseId: 'c',
        title: 'Resumo',
        tags: [
          {
            tag: { id: 't1', name: 'Exame', slug: 'exame', createdAt },
          },
          {
            tag: {
              id: 't2',
              name: 'Época normal',
              slug: 'epoca normal',
              createdAt,
            },
          },
        ],
        storagePath: 'u/f.pdf',
        webUrl: '/api/files/u/f.pdf',
        fileName: 'f.pdf',
        fileType: 'pdf',
        fileSize: 10,
        reviewStatus: 'pending',
        uploadedById: 'u',
        createdAt,
      })
    ).toEqual({
      id: 'm',
      course_id: 'c',
      title: 'Resumo',
      tags: [
        { name: 'Exame', slug: 'exame' },
        { name: 'Época normal', slug: 'epoca normal' },
      ],
      storage_path: 'u/f.pdf',
      web_url: '/api/files/u/f.pdf',
      file_name: 'f.pdf',
      review_status: 'pending',
      uploaded_by: 'u',
      created_at: '2026-03-01T10:00:00.000Z',
    });
  });
});
