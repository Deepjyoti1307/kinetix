import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { authService } from '../src/services/auth.service.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('native authentication routes', () => {
  it('returns a bearer session token without setting a browser cookie', async () => {
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    vi.spyOn(authService, 'verifyPinAuthentication').mockResolvedValue({
      token: 'native-session-token',
      expiresAt,
    });

    const response = await request(createApp())
      .post('/api/v1/auth/mobile/pin/verify')
      .send({ pin: '123456' });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
      accessToken: 'native-session-token',
      tokenType: 'Bearer',
      expiresAt: expiresAt.toISOString(),
    });
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('returns passkey sessions through the native bearer response path', async () => {
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    vi.spyOn(authService, 'verifyPasskeyAuthentication').mockResolvedValue({
      token: 'passkey-session-token',
      expiresAt,
    });

    const response = await request(createApp())
      .post('/api/v1/auth/mobile/webauthn/auth-verify')
      .send({ id: 'credential-id' });

    expect(response.status).toBe(200);
    expect(response.body.data.accessToken).toBe('passkey-session-token');
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('keeps browser PIN verification cookie-based and does not return the token', async () => {
    vi.spyOn(authService, 'verifyPinAuthentication').mockResolvedValue({
      token: 'browser-session-token',
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    const response = await request(createApp())
      .post('/api/v1/auth/pin/verify')
      .send({ pin: '123456' });

    expect(response.status).toBe(200);
    expect(response.body.data.accessToken).toBeUndefined();
    expect(response.headers['set-cookie'][0]).toContain('HttpOnly');
  });

  it('rejects non-numeric PIN values before calling the auth service', async () => {
    const verifyPin = vi.spyOn(authService, 'verifyPinAuthentication');

    const response = await request(createApp())
      .post('/api/v1/auth/mobile/pin/verify')
      .send({ pin: '12ab' });

    expect(response.status).toBe(400);
    expect(verifyPin).not.toHaveBeenCalled();
  });
});

describe('bearer sessions and CSRF protection', () => {
  it('authenticates session status using a bearer token', async () => {
    const now = new Date();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const session = {
      id: 'session-id',
      userId: 'owner-id',
      tokenHash: 'hashed-token',
      userAgent: null,
      ipAddress: null,
      expiresAt,
      createdAt: now,
      user: {
        id: 'owner-id',
        email: 'owner@kinetix.local',
        name: 'Owner',
        role: 'OWNER',
        createdAt: now,
        updatedAt: now,
        profile: null,
        passkeys: [],
        pinCredential: null,
      },
    } satisfies NonNullable<Awaited<ReturnType<typeof authService.validateSession>>>;
    const validateSession = vi
      .spyOn(authService, 'validateSession')
      .mockResolvedValue(session);

    const response = await request(createApp())
      .get('/api/v1/auth/session')
      .set('Authorization', 'Bearer native-session-token');

    expect(response.status).toBe(200);
    expect(response.body.data.authenticated).toBe(true);
    expect(validateSession).toHaveBeenCalledWith('native-session-token');
  });

  it('does not clear a browser cookie when a bearer session is invalid', async () => {
    vi.spyOn(authService, 'validateSession').mockResolvedValue(null);

    const response = await request(createApp())
      .post('/api/v1/auth/pin/change')
      .set('Authorization', 'Bearer invalid-native-token')
      .set('Cookie', 'kinetix_session=valid-browser-token')
      .set('Origin', 'http://localhost:3000')
      .send({ pin: '123456' });

    expect(response.status).toBe(401);
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('rejects unsafe cookie-authenticated requests without an allowed origin', async () => {
    const revokeSession = vi.spyOn(authService, 'revokeSession');

    const response = await request(createApp())
      .post('/api/v1/auth/logout')
      .set('Cookie', 'kinetix_session=browser-session-token');

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('CSRF_VALIDATION_FAILED');
    expect(revokeSession).not.toHaveBeenCalled();
  });

  it('allows bearer logout without a CSRF cookie or browser cookie response', async () => {
    const revokeSession = vi
      .spyOn(authService, 'revokeSession')
      .mockResolvedValue({ count: 1 });

    const response = await request(createApp())
      .post('/api/v1/auth/logout')
      .set('Authorization', 'Bearer native-session-token');

    expect(response.status).toBe(200);
    expect(revokeSession).toHaveBeenCalledWith('native-session-token');
    expect(response.headers['set-cookie']).toBeUndefined();
  });
});
