import { NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { requireAdmin } from '@/lib/auth/guards';
import { jsonError, limitOrNull, logServerError } from '@/lib/api';
import { clientFacingError } from '@/lib/http';
import { deleteFile } from '@/lib/storage';
import { isUuid } from '@/lib/validation';

const WRITE_LIMIT = 60;
const WRITE_WINDOW_MS = 60_000;

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const guard = await requireAdmin();
    if (guard.response) return guard.response;

    const limited = limitOrNull(
      `materials:${guard.user.id}`,
      WRITE_LIMIT,
      WRITE_WINDOW_MS
    );
    if (limited) return limited;

    const { id } = await params;
    if (!isUuid(id)) return jsonError('Material não encontrado.', 404);

    const material = await prisma.material.findUnique({
      where: { id },
      select: { storagePath: true },
    });
    if (!material) return jsonError('Material não encontrado.', 404);

    await prisma.material.delete({ where: { id } });
    if (material.storagePath) await deleteFile(material.storagePath);

    return NextResponse.json({ success: true });
  } catch (error) {
    logServerError('materials/[id]', error);
    return jsonError(
      clientFacingError(error, 'Erro ao eliminar o material.'),
      500
    );
  }
}
