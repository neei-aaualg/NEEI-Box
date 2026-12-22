import { NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { requireAdmin } from '@/lib/auth/guards';
import {
  jsonError,
  limitOrNull,
  logServerError,
  readJsonObject,
} from '@/lib/api';
import { clientFacingError } from '@/lib/http';
import { materialTagsInclude, serializeMaterial } from '@/lib/serializers';
import { deleteFile } from '@/lib/storage';
import { isUuid } from '@/lib/validation';

const WRITE_LIMIT = 60;
const WRITE_WINDOW_MS = 60_000;

export async function POST(
  request: Request,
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

    const body = await readJsonObject(request);
    const status = body?.status;
    if (status !== 'approved' && status !== 'rejected') {
      return jsonError('Estado inválido. Usa approved ou rejected.', 400);
    }

    const material = await prisma.material.findUnique({
      where: { id },
      select: { id: true, storagePath: true },
    });
    if (!material) return jsonError('Material não encontrado.', 404);

    if (status === 'rejected') {
      await prisma.material.delete({ where: { id } });
      if (material.storagePath) await deleteFile(material.storagePath);

      return NextResponse.json({
        success: true,
        deleted: true,
        message: 'Material rejeitado e apagado.',
      });
    }

    const updated = await prisma.material.update({
      where: { id },
      data: { reviewStatus: 'approved' },
      include: materialTagsInclude,
    });

    return NextResponse.json({
      material: serializeMaterial(updated),
      message: 'Material aprovado.',
    });
  } catch (error) {
    logServerError('materials/[id]/review', error);
    return jsonError(
      clientFacingError(error, 'Erro ao rever o material.'),
      500
    );
  }
}
