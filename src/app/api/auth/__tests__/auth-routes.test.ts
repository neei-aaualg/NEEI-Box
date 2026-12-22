import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const otpMocks = vi.hoisted(() => ({
  createAndSendOtp: vi.fn(),
  verifyOtpCode: vi.fn(),
}));
const sessionMocks = vi.hoisted(() => ({
  createSession: vi.fn(),
  destroySession: vi.fn(),
}));
const prismaMocks = vi.hoisted(() => ({ user: { upsert: vi.fn() } }));

vi.mock('@/lib/auth/otp', () => otpMocks);
vi.mock('@/lib/auth/session', () => sessionMocks);
vi.mock('@/lib/db', () => ({ default: prismaMocks }));

import { POST as loginPOST } from '@/app/api/auth/login/route';
import { POST as verifyPOST } from '@/app/api/auth/verify/route';
import { POST as logoutPOST } from '@/app/api/auth/logout/route';
import { resetRateLimits } from '@/lib/rate-limit';
import { jsonRequest, studentUser } from '@/test/fixtures';

let ipCounter = 0;
function request(body: unknown, { raw = false, ip = '' } = {}) {
  const req = jsonRequest(body, { raw });
  req.headers.set('x-real-ip', ip || `10.0.0.${++ipCounter}`);
  return req;
}

beforeEach(() => {
  vi.clearAllMocks();
  resetRateLimits();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  delete process.env.ADMIN_EMAILS;
});

afterEach(() => {
  vi.unstubAllEnvs();
  delete process.env.ADMIN_EMAILS;
});

describe('POST /api/auth/login', () => {
  it('asks for an email when it is missing or malformed JSON', async () => {
    expect((await loginPOST(request({}))).status).toBe(400);
    expect((await loginPOST(request('nope', { raw: true }))).status).toBe(400);
  });

  it('rejects addresses outside UAlg', async () => {
    const res = await loginPOST(request({ email: 'x@gmail.com' }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain('aXXXXX@ualg.pt');
  });

  it('sends a code to a normalized UAlg address', async () => {
    otpMocks.createAndSendOtp.mockResolvedValue({ success: true });
    const res = await loginPOST(request({ email: '  A12345@UALG.PT ' }));
    expect(res.status).toBe(200);
    expect(otpMocks.createAndSendOtp).toHaveBeenCalledWith('a12345@ualg.pt');
  });

  it('lets listed admins in with any domain', async () => {
    process.env.ADMIN_EMAILS = 'admin@neei.online';
    otpMocks.createAndSendOtp.mockResolvedValue({ success: true });
    const res = await loginPOST(request({ email: 'admin@neei.online' }));
    expect(res.status).toBe(200);
  });

  it('limits codes per address', async () => {
    otpMocks.createAndSendOtp.mockResolvedValue({ success: true });
    for (let i = 0; i < 5; i++) {
      await loginPOST(request({ email: 'a1@ualg.pt' }));
    }
    const res = await loginPOST(request({ email: 'a1@ualg.pt' }));
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBeTruthy();
  });

  it('limits codes per IP', async () => {
    otpMocks.createAndSendOtp.mockResolvedValue({ success: true });
    for (let i = 0; i < 20; i++) {
      await loginPOST(request({ email: `a${i}@ualg.pt` }, { ip: '1.1.1.1' }));
    }
    const res = await loginPOST(
      request({ email: 'a99@ualg.pt' }, { ip: '1.1.1.1' })
    );
    expect(res.status).toBe(429);
  });

  it('logs and reports a failed send', async () => {
    otpMocks.createAndSendOtp.mockResolvedValue({
      success: false,
      error: 'SMTP down',
    });
    const res = await loginPOST(request({ email: 'a2@ualg.pt' }));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe('SMTP down');
    expect(console.error).toHaveBeenCalledWith('[auth/login] SMTP down');
  });

  it('hides the cause in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    otpMocks.createAndSendOtp.mockResolvedValue({
      success: false,
      error: 'SMTP down',
    });
    const res = await loginPOST(request({ email: 'a3@ualg.pt' }));
    expect((await res.json()).error).toContain('Não conseguimos enviar');
  });

  it('returns 500 when sending throws', async () => {
    otpMocks.createAndSendOtp.mockRejectedValue(new Error('boom'));
    const res = await loginPOST(request({ email: 'a4@ualg.pt' }));
    expect(res.status).toBe(500);
  });
});

describe('POST /api/auth/verify', () => {
  const valid = { email: 'a12345@ualg.pt', token: '123456' };

  it('requires both email and code', async () => {
    expect((await verifyPOST(request({ email: valid.email }))).status).toBe(
      400
    );
    expect((await verifyPOST(request({ token: '123456' }))).status).toBe(400);
    expect((await verifyPOST(request('x', { raw: true }))).status).toBe(400);
  });

  it('rejects malformed codes and foreign addresses without a lookup', async () => {
    expect(
      (await verifyPOST(request({ ...valid, token: '12ab56' }))).status
    ).toBe(400);
    expect(
      (await verifyPOST(request({ ...valid, email: 'x@gmail.com' }))).status
    ).toBe(400);
    expect(otpMocks.verifyOtpCode).not.toHaveBeenCalled();
  });

  it('passes on the verification error', async () => {
    otpMocks.verifyOtpCode.mockResolvedValue({
      success: false,
      error: 'Código incorreto.',
    });
    const res = await verifyPOST(request(valid));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Código incorreto.');
  });

  it('hides unexpected verification errors in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    otpMocks.verifyOtpCode.mockRejectedValue(
      new Error('connect ECONNREFUSED db:5432')
    );
    const res = await verifyPOST(request(valid));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe('Erro na autenticação.');
    vi.unstubAllEnvs();
  });

  it('uses a default message when verification gives none', async () => {
    otpMocks.verifyOtpCode.mockResolvedValue({ success: false });
    const res = await verifyPOST(request(valid));
    expect((await res.json()).error).toContain('Pede um novo');
  });

  it('creates students and opens a session', async () => {
    otpMocks.verifyOtpCode.mockResolvedValue({ success: true });
    prismaMocks.user.upsert.mockResolvedValue(studentUser);
    const res = await verifyPOST(request(valid));
    expect(res.status).toBe(200);
    expect(prismaMocks.user.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: { email: valid.email, role: 'STUDENT' },
      })
    );
    expect(sessionMocks.createSession).toHaveBeenCalledWith(studentUser.id);
  });

  it('creates listed admins as ADMIN', async () => {
    process.env.ADMIN_EMAILS = 'admin@neei.online';
    otpMocks.verifyOtpCode.mockResolvedValue({ success: true });
    prismaMocks.user.upsert.mockResolvedValue(studentUser);
    await verifyPOST(request({ email: 'admin@neei.online', token: '123456' }));
    expect(prismaMocks.user.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: { email: 'admin@neei.online', role: 'ADMIN' },
      })
    );
  });

  it('limits attempts per address', async () => {
    otpMocks.verifyOtpCode.mockResolvedValue({ success: false });
    for (let i = 0; i < 10; i++) await verifyPOST(request(valid));
    expect((await verifyPOST(request(valid))).status).toBe(429);
  });

  it('limits attempts per IP', async () => {
    otpMocks.verifyOtpCode.mockResolvedValue({ success: false });
    for (let i = 0; i < 30; i++) {
      await verifyPOST(
        request({ email: `a${i}@ualg.pt`, token: '123456' }, { ip: '2.2.2.2' })
      );
    }
    expect((await verifyPOST(request(valid, { ip: '2.2.2.2' }))).status).toBe(
      429
    );
  });

  it('returns 500 when the database fails', async () => {
    otpMocks.verifyOtpCode.mockResolvedValue({ success: true });
    prismaMocks.user.upsert.mockRejectedValue(new Error('db'));
    expect((await verifyPOST(request(valid))).status).toBe(500);
  });
});

describe('POST /api/auth/logout', () => {
  it('destroys the session', async () => {
    const res = await logoutPOST();
    expect(res.status).toBe(200);
    expect(sessionMocks.destroySession).toHaveBeenCalled();
  });
});
