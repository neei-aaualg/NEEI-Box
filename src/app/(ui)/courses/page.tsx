import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getCurrentUser } from '@/lib/auth/session';
import prisma from '@/lib/db';
import { logServerError } from '@/lib/api';
import { serializeCourse } from '@/lib/serializers';
import type { Course } from '@/lib/types';
import CoursesManager from './CoursesManager';

export const metadata: Metadata = {
  title: 'Unidades curriculares',
};

export default async function CoursesPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?expired=1');

  const isAdmin = user.role === 'ADMIN';
  let courses: Course[] = [];
  let fetchError: string | undefined;

  try {
    const rows = await prisma.course.findMany({
      include: {
        _count: {
          select: {
            materials: isAdmin ? true : { where: { reviewStatus: 'approved' } },
          },
        },
      },
      orderBy: { name: 'asc' },
    });
    courses = rows.map((row) => serializeCourse(row, row._count.materials));
  } catch (error) {
    logServerError('courses-page', error);
    fetchError =
      'Não conseguimos carregar as unidades curriculares. Atualiza a página.';
  }

  return (
    <CoursesManager
      initialCourses={courses}
      isAdmin={isAdmin}
      fetchError={fetchError}
    />
  );
}
