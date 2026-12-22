import crypto from 'crypto';
import { NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { requireUser } from '@/lib/auth/guards';
import { jsonError, limitOrNull, logServerError } from '@/lib/api';
import { clientFacingError } from '@/lib/http';
import { materialTagsInclude, serializeMaterial } from '@/lib/serializers';
import { isValidNewTagName, parseTagNames } from '@/lib/tags';
import {
  getFileExtension,
  getFileType,
  isBlockedUploadExtension,
  sanitizeFileName,
} from '@/lib/file-types';
import {
  FileSizeLimitError,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_MB,
  checkStorageCapacity,
  saveFileStream,
} from '@/lib/storage';
import { LIMITS, cleanText, isUuid } from '@/lib/validation';

// Uploads per user per hour. Generous for normal use, tight enough that one
// account cannot fill the volume.
const USER_UPLOAD_LIMIT = 30;
const USER_UPLOAD_WINDOW_MS = 60 * 60 * 1000;
// Room for multipart boundaries and the text fields around the file.
const MULTIPART_OVERHEAD_BYTES = 1024 * 1024;

const tooLarge = () =>
  jsonError(`O ficheiro passa do limite de ${MAX_FILE_SIZE_MB} MB.`, 413);

export async function POST(request: Request) {
  try {
    const guard = await requireUser();
    if (guard.response) return guard.response;
    const { user } = guard;

    const limited = limitOrNull(
      `upload:${user.id}`,
      USER_UPLOAD_LIMIT,
      USER_UPLOAD_WINDOW_MS
    );
    if (limited) return limited;

    // Refuse oversized bodies before parsing them into memory.
    const declaredLength = Number(request.headers.get('content-length'));
    if (declaredLength > MAX_FILE_SIZE_BYTES + MULTIPART_OVERHEAD_BYTES) {
      return tooLarge();
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return jsonError('Não conseguimos ler o ficheiro. Tenta outra vez.', 400);
    }

    const file = formData.get('file');
    const courseId = formData.get('course_id');
    const title = cleanText(formData.get('title'), LIMITS.materialTitle);
    const tags = parseTagNames(formData.getAll('tags'));

    if (!(file instanceof File) || !isUuid(courseId) || !title) {
      return jsonError('Falta preencher campos obrigatórios.', 400);
    }

    if (tags === null) {
      return jsonError(
        `Escolhe até ${LIMITS.tagsPerMaterial} etiquetas, cada uma com até ${LIMITS.tagName} caracteres.`,
        400
      );
    }

    const originalName =
      cleanText(formData.get('original_name'), LIMITS.fileName) ||
      cleanText(file.name, LIMITS.fileName) ||
      'material';

    // Check both the name the user sent and the one written to disk, so
    // tricks such as "setup.exe." or "setup.exe " cannot slip through.
    const safeName = sanitizeFileName(originalName);
    if (
      isBlockedUploadExtension(
        getFileExtension(originalName.replace(/[.\s]+$/, ''))
      ) ||
      isBlockedUploadExtension(getFileExtension(safeName))
    ) {
      return jsonError('Este tipo de ficheiro não é aceite.', 415);
    }

    if (file.size === 0) {
      return jsonError('O ficheiro está vazio.', 400);
    }

    if (file.size > MAX_FILE_SIZE_BYTES) return tooLarge();

    const capacity = await checkStorageCapacity(file.size);
    if (!capacity.allowed) {
      return jsonError(
        capacity.error || 'O servidor não tem espaço suficiente.',
        507
      );
    }

    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true },
    });
    if (!course) {
      return jsonError('Unidade curricular não encontrada.', 404);
    }

    // Students can only pick tags that already exist, as the upload form
    // offers. Only admins create new ones, so a pending or rejected upload
    // can never define a tag name that everyone else sees.
    const isAdmin = user.role === 'ADMIN';
    if (tags.length > 0) {
      const existing = await prisma.tag.findMany({
        where: { slug: { in: tags.map((tag) => tag.slug) } },
        select: { slug: true },
      });
      const known = new Set(existing.map((tag) => tag.slug));
      const newTags = tags.filter((tag) => !known.has(tag.slug));

      if (newTags.length > 0 && !isAdmin) {
        return jsonError(
          'Escolhe só etiquetas que já existem nesta lista.',
          400
        );
      }
      if (newTags.some((tag) => !isValidNewTagName(tag.name))) {
        return jsonError(
          "As etiquetas novas só podem ter letras, números, espaços e - . ' ( ) + # &.",
          400
        );
      }
    }

    const relativePath = `${user.id}/${crypto.randomUUID()}-${safeName}`;

    let stored: { storagePath: string; webUrl: string };
    try {
      stored = await saveFileStream(relativePath, file.stream());
    } catch (error) {
      if (error instanceof FileSizeLimitError) return tooLarge();
      throw error;
    }

    const material = await prisma.material.create({
      data: {
        courseId,
        title,
        tags: {
          create: tags.map((tag, position) => ({
            position,
            tag: isAdmin
              ? {
                  connectOrCreate: {
                    where: { slug: tag.slug },
                    create: { name: tag.name, slug: tag.slug },
                  },
                }
              : { connect: { slug: tag.slug } },
          })),
        },
        storagePath: stored.storagePath,
        webUrl: stored.webUrl,
        fileName: originalName,
        fileType: getFileType(originalName),
        fileSize: file.size,
        uploadedById: user.id,
        reviewStatus: isAdmin ? 'approved' : 'pending',
      },
      include: materialTagsInclude,
    });

    return NextResponse.json({
      success: true,
      material: serializeMaterial(material),
      message: isAdmin
        ? 'Material publicado.'
        : 'Material enviado. Fica visível assim que a equipa o aprovar.',
    });
  } catch (error) {
    logServerError('materials/upload', error);
    return jsonError(
      clientFacingError(error, 'Erro interno do servidor.'),
      500
    );
  }
}
