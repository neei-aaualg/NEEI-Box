import type {
  Course as DbCourse,
  Material as DbMaterial,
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

export function serializeMaterial(material: DbMaterial): Material {
  return {
    id: material.id,
    course_id: material.courseId,
    title: material.title,
    description: material.description,
    storage_path: material.storagePath,
    web_url: material.webUrl,
    file_name: material.fileName,
    review_status: material.reviewStatus as MaterialStatus,
    uploaded_by: material.uploadedById,
    created_at: material.createdAt.toISOString(),
  };
}
