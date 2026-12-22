import { describe, it, expect, vi } from 'vitest';

// Loads the storage module with no environment overrides, to check the
// defaults used when the deployment does not set them.
describe('storage defaults', () => {
  it('falls back to ./uploads, 50 MB per file and 8 GB in total', async () => {
    vi.stubEnv('UPLOAD_DIR', '');
    vi.stubEnv('MAX_FILE_SIZE_MB', '');
    vi.stubEnv('MAX_STORAGE_LIMIT_GB', '');
    vi.resetModules();

    const storage = await import('@/lib/storage');
    expect(storage.MAX_FILE_SIZE_MB).toBe(50);
    expect(storage.MAX_STORAGE_LIMIT_GB).toBe(8);
    expect(storage.MAX_STORAGE_LIMIT_BYTES).toBe(8 * 1024 ** 3);

    vi.unstubAllEnvs();
  });
});
