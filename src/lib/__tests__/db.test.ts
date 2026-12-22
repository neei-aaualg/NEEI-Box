import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@prisma/client', () => ({
  PrismaClient: class {
    readonly marker = Math.random();
  },
}));

const globalForPrisma = globalThis as unknown as { prisma?: unknown };

describe('db client', () => {
  const originalEnv = process.env.NODE_ENV;

  beforeEach(() => {
    vi.resetModules();
    delete globalForPrisma.prisma;
  });

  afterEach(() => {
    vi.stubEnv('NODE_ENV', originalEnv);
    delete globalForPrisma.prisma;
  });

  it('reuses one client across reloads outside production', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    const first = (await import('@/lib/db')).default;
    vi.resetModules();
    const second = (await import('@/lib/db')).default;
    expect(second).toBe(first);
  });

  it('does not cache the client on globalThis in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    await import('@/lib/db');
    expect(globalForPrisma.prisma).toBeUndefined();
  });
});
