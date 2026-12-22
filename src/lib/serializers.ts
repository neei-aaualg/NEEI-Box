import type {
  Course as DbCourse,
  Material as DbMaterial,
  Prisma,
  Tag as DbTag,
} from '@prisma/client';
import type { Course, Material, MaterialStatus } from '@/lib/types';

export function serializeCourse(course: DbCourse, materialsCount = 0): Course {
  return {
    id: course.id,
    name: course.name,
    year: course.year,
    semester: course.semester,
    created_at: course.createdAt.toISOString(),
    materials_count: materialsCount,
  };
}

// Include this in material queries so serializeMaterial gets the tags in the
// order the uploader chose.
export const materialTagsInclude = {
  tags: {
    include: { tag: true },
    orderBy: { position: 'asc' },
  },
} satisfies Prisma.MaterialInclude;

export type MaterialWithTags = DbMaterial & {
  tags: { tag: DbTag }[];
};

export function serializeMaterial(material: MaterialWithTags): Material {
  return {
    id: material.id,
    course_id: material.courseId,
    title: material.title,
    tags: material.tags.map(({ tag }) => ({ name: tag.name, slug: tag.slug })),
    storage_path: material.storagePath,
    web_url: material.webUrl,
    file_name: material.fileName,
    review_status: material.reviewStatus as MaterialStatus,
    uploaded_by: material.uploadedById,
    created_at: material.createdAt.toISOString(),
  };
}
