import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getCurrentUser } from '@/lib/auth/session';
import prisma from '@/lib/db';
import { materialTagsInclude, serializeMaterial } from '@/lib/serializers';
import { MAX_FILE_SIZE_MB } from '@/lib/storage';
import { isUuid } from '@/lib/validation';
import MaterialsManager from './MaterialsManager';

interface PageProps {
  params: Promise<{ id: string }>;
}

export const metadata: Metadata = {
  title: 'Materiais',
};

export default async function CourseMaterialsPage({ params }: PageProps) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect('/login?expired=1');
  if (!isUuid(id)) notFound();

  const isAdmin = user.role === 'ADMIN';

  const course = await prisma.course.findUnique({
    where: { id },
    select: { id: true, name: true },
  });
  if (!course) notFound();

  // Students never receive other people's pending uploads, not even hidden
  // in the page payload.
  const materials = await prisma.material.findMany({
    where: isAdmin
      ? { courseId: id }
      : {
          courseId: id,
          OR: [{ reviewStatus: 'approved' }, { uploadedById: user.id }],
        },
    include: materialTagsInclude,
    orderBy: { createdAt: 'desc' },
  });

  return (
    <MaterialsManager
      course={course}
      initialMaterials={materials.map(serializeMaterial)}
      isAdmin={isAdmin}
      maxFileSizeMb={MAX_FILE_SIZE_MB}
    />
  );
}
