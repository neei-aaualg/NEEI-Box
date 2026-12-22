import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getCurrentUser } from '@/lib/auth/session';
import prisma from '@/lib/db';
import { materialTagsInclude, serializeMaterial } from '@/lib/serializers';
import AdminManager from './AdminManager';
import type { AdminUser, MaterialWithCourse } from '@/lib/types';

export const metadata: Metadata = {
  title: 'Administração',
};

export default async function AdminPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect('/login?expired=1');
  }

  if (user.role !== 'ADMIN') {
    redirect('/courses');
  }

  const [pendingMaterials, approvedMaterials, dbUsers] = await Promise.all([
    prisma.material.findMany({
      where: { reviewStatus: 'pending' },
      include: { course: { select: { name: true } }, ...materialTagsInclude },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.material.findMany({
      where: { reviewStatus: 'approved' },
      include: { course: { select: { name: true } }, ...materialTagsInclude },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.user.findMany({
      orderBy: [{ role: 'asc' }, { createdAt: 'desc' }],
    }),
  ]);

  const toMaterials = (data: typeof pendingMaterials): MaterialWithCourse[] =>
    data.map((m) => ({
      ...serializeMaterial(m),
      courses: { id: m.courseId, name: m.course.name },
    }));

  const initialUsers: AdminUser[] = dbUsers.map((u) => ({
    id: u.id,
    email: u.email,
    role: u.role,
    created_at: u.createdAt.toISOString(),
  }));

  const counts = {
    pending: pendingMaterials.length,
    approved: approvedMaterials.length,
    admins: dbUsers.filter((u) => u.role === 'ADMIN').length,
  };

  return (
    <AdminManager
      initialPending={toMaterials(pendingMaterials)}
      initialApproved={toMaterials(approvedMaterials)}
      initialUsers={initialUsers}
      currentUserId={user.id}
      initialCounts={counts}
    />
  );
}
