import path from 'path';
import { Readable } from 'stream';
import { NextResponse, type NextRequest } from 'next/server';
import prisma from '@/lib/db';
import { getCurrentUser } from '@/lib/auth/session';
import { logServerError } from '@/lib/api';
import { canServeInline, isActiveContentExtension } from '@/lib/file-types';
import { getFileStats, getFileStream } from '@/lib/storage';

const MIME_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  bmp: 'image/bmp',
  zip: 'application/zip',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

// Applied to every served file so a malicious upload (SVG, HTML, XML) can
// never run script in the browser, even when opened directly in a new tab.
const FILE_RESPONSE_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; sandbox",
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Referrer-Policy': 'no-referrer',
  // Each URL embeds a per-upload UUID, so its content never changes. Keep it
  // out of shared caches because the endpoint needs a session.
  'Cache-Control': 'private, max-age=31536000, immutable',
};

function textResponse(message: string, status: number) {
  return new NextResponse(message, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return textResponse('Não autorizado.', 401);

    const { path: parts = [] } = await params;
    const relativePath = parts.join('/');

    // Students only see approved material and their own uploads. Pending
    // files from other people stay private until an admin approves them.
    const material = await prisma.material.findFirst({
      where: { storagePath: relativePath },
      select: { reviewStatus: true, uploadedById: true },
    });
    const canRead =
      material &&
      (user.role === 'ADMIN' ||
        material.reviewStatus === 'approved' ||
        material.uploadedById === user.id);
    if (!canRead) return textResponse('Ficheiro não encontrado.', 404);

    const stats = await getFileStats(relativePath);
    if (!stats) return textResponse('Ficheiro não encontrado.', 404);

    const ext = path.extname(stats.fullPath).toLowerCase().replace(/^\./, '');
    const isActive = isActiveContentExtension(ext);
    const contentType = isActive
      ? 'application/octet-stream'
      : MIME_TYPES[ext] || 'application/octet-stream';

    // Only raster images render inline; everything else downloads.
    const disposition =
      !isActive && canServeInline(ext) ? 'inline' : 'attachment';
    const fileName = path.basename(stats.fullPath).replace(/[^\w.-]/g, '_');

    const body = Readable.toWeb(
      getFileStream(stats.fullPath)
    ) as ReadableStream<Uint8Array>;

    return new NextResponse(body, {
      status: 200,
      headers: {
        ...FILE_RESPONSE_HEADERS,
        'Content-Type': contentType,
        'Content-Disposition': `${disposition}; filename="${fileName}"`,
        'Content-Length': stats.size.toString(),
      },
    });
  } catch (error) {
    logServerError('files', error);
    return textResponse('Ficheiro não encontrado.', 404);
  }
}
