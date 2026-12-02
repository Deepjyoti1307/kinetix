import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { authService } from '../../services/auth.service.js';
import {
  getBearerToken,
  getSessionToken,
  requireAuth,
  SESSION_COOKIE_NAME,
} from '../../middleware/auth.js';
import { ApiResponse, SessionStatus } from '@kinetix/types';
import { env } from '../../config/env.js';
import rateLimit from 'express-rate-limit';

const router = Router();

const isProduction = env.NODE_ENV === 'production';
const rateLimitWindowMs = 15 * 60 * 1000;

interface NativeSessionData {
  accessToken: string;
  tokenType: 'Bearer';
  expiresAt: string;
}

function createAuthRateLimiter(limit: number, skipSuccessfulRequests = false) {
  return rateLimit({
    windowMs: rateLimitWindowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests,
    handler: (req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'AUTH_RATE_LIMITED',
          message: 'Too many authentication attempts. Try again later.',
        },
        requestId: req.id,
        timestamp: new Date().toISOString(),
      });
    },
  });
}

const passkeyOptionsRateLimit = createAuthRateLimiter(20);
const passkeyVerifyRateLimit = createAuthRateLimiter(10, true);
const pinVerifyRateLimit = createAuthRateLimiter(5, true);

function setSessionCookie(res: Response, token: string, expiresAt: Date): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'strict' : 'lax',
    expires: expiresAt,
    path: '/',
  });
}

// ----------------------------------------------------------------------------
// Session Status & Logout
// ----------------------------------------------------------------------------
router.get('/session', async (req: Request, res: Response<ApiResponse<SessionStatus>>) => {
  const token = getSessionToken(req);
  if (!token) {
    res.status(200).json({
      success: true,
      data: { authenticated: false },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
    return;
  }

  const session = await authService.validateSession(token);
  if (!session) {
    if (!getBearerToken(req)) {
      res.clearCookie(SESSION_COOKIE_NAME);
    }
    res.status(200).json({
      success: true,
      data: { authenticated: false },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
    return;
  }

  res.status(200).json({
    success: true,
    data: {
      authenticated: true,
      user: {
        id: session.user.id,
        email: session.user.email,
        name: session.user.name,
        hasPasskey: session.user.passkeys.length > 0,
        hasPin: Boolean(session.user.pinCredential),
        createdAt: session.user.createdAt.toISOString(),
      },
      expiresAt: session.expiresAt.toISOString(),
    },
    requestId: req.id,
    timestamp: new Date().toISOString(),
  });
});

router.post('/logout', async (req: Request, res: Response<ApiResponse>) => {
  const token = getSessionToken(req);
  if (token) {
    await authService.revokeSession(token);
  }
  if (req.cookies?.[SESSION_COOKIE_NAME]) {
    res.clearCookie(SESSION_COOKIE_NAME);
  }
  res.status(200).json({
    success: true,
    requestId: req.id,
    timestamp: new Date().toISOString(),
  });
});

// ----------------------------------------------------------------------------
// WebAuthn Passkeys (Primary Flow)
// ----------------------------------------------------------------------------
router.get('/webauthn/auth-options', passkeyOptionsRateLimit, async (req: Request, res: Response<ApiResponse>) => {
  try {
    const { options } = await authService.generatePasskeyAuthOptions();
    res.status(200).json({
      success: true,
      data: options,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    res.status(400).json({
      success: false,
      error: { code: 'WEBAUTHN_OPTIONS_ERROR', message: error.message },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  }
});

router.post('/webauthn/auth-verify', passkeyVerifyRateLimit, async (req: Request, res: Response<ApiResponse>) => {
  try {
    const userAgent = req.headers['user-agent'];
    const ipAddress = req.ip;
    const { token, expiresAt } = await authService.verifyPasskeyAuthentication(
      req.body,
      userAgent,
      ipAddress
    );

    setSessionCookie(res, token, expiresAt);

    res.status(200).json({
      success: true,
      data: { message: 'Biometric Passkey verified successfully' },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    res.status(401).json({
      success: false,
      error: { code: 'WEBAUTHN_VERIFY_FAILED', message: 'Passkey authentication failed' },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  }
});

router.post(
  '/mobile/webauthn/auth-verify',
  passkeyVerifyRateLimit,
  async (req: Request, res: Response<ApiResponse<NativeSessionData>>) => {
    try {
      const { token, expiresAt } = await authService.verifyPasskeyAuthentication(
        req.body,
        req.headers['user-agent'],
        req.ip
      );

      res.status(200).json({
        success: true,
        data: {
          accessToken: token,
          tokenType: 'Bearer',
          expiresAt: expiresAt.toISOString(),
        },
        requestId: req.id,
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(401).json({
        success: false,
        error: { code: 'WEBAUTHN_VERIFY_FAILED', message: 'Passkey authentication failed' },
        requestId: req.id,
        timestamp: new Date().toISOString(),
      });
    }
  }
);

router.get('/webauthn/register-options', requireAuth, async (req: Request, res: Response<ApiResponse>) => {
  try {
    const user = req.user!;
    const options = await authService.generatePasskeyRegistrationOptions(user.id);
    res.status(200).json({
      success: true,
      data: options,
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    res.status(400).json({
      success: false,
      error: { code: 'WEBAUTHN_REG_OPTIONS_ERROR', message: error.message },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  }
});

router.post('/webauthn/register-verify', requireAuth, async (req: Request, res: Response<ApiResponse>) => {
  try {
    const user = req.user!;
    await authService.verifyPasskeyRegistration(user.id, req.body);
    res.status(200).json({
      success: true,
      data: { message: 'Passkey registered to your account successfully' },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    res.status(400).json({
      success: false,
      error: { code: 'WEBAUTHN_REG_FAILED', message: error.message },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  }
});

// ----------------------------------------------------------------------------
// Secondary PIN Fallback (Recovery Flow)
// ----------------------------------------------------------------------------
const pinSchema = z.object({
  pin: z.string().regex(/^\d{4,12}$/),
});

function invalidPinResponse<T>(
  req: Request,
  res: Response<ApiResponse<T>>,
  message: string
): void {
  res.status(400).json({
    success: false,
    error: { code: 'INVALID_PIN_FORMAT', message },
    requestId: req.id,
    timestamp: new Date().toISOString(),
  });
}

function pinAuthenticationFailure(error: unknown): {
  status: number;
  code: string;
  message: string;
} {
  const message = error instanceof Error ? error.message : '';
  if (message.includes('lockout') || message.includes('Gated') || message.includes('Maximum attempts')) {
    return { status: 429, code: 'PIN_LOCKED_OUT', message };
  }
  if (message.startsWith('Invalid PIN')) {
    return { status: 401, code: 'INVALID_PIN', message };
  }
  return { status: 500, code: 'PIN_AUTHENTICATION_FAILED', message: 'PIN authentication failed' };
}

router.post('/pin/verify', pinVerifyRateLimit, async (req: Request, res: Response<ApiResponse>) => {
  const parsed = pinSchema.safeParse(req.body);
  if (!parsed.success) {
    invalidPinResponse(req, res, 'PIN must be between 4 and 12 digits');
    return;
  }

  try {
    const userAgent = req.headers['user-agent'];
    const ipAddress = req.ip;
    const { token, expiresAt } = await authService.verifyPinAuthentication(
      parsed.data.pin,
      userAgent,
      ipAddress
    );

    setSessionCookie(res, token, expiresAt);

    res.status(200).json({
      success: true,
      data: { message: 'PIN verified successfully' },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  } catch (error: unknown) {
    const failure = pinAuthenticationFailure(error);
    res.status(failure.status).json({
      success: false,
      error: {
        code: failure.code,
        message: failure.message,
      },
      requestId: req.id,
      timestamp: new Date().toISOString(),
    });
  }
});

router.post(
  '/mobile/pin/verify',
  pinVerifyRateLimit,
  async (req: Request, res: Response<ApiResponse<NativeSessionData>>) => {
    const parsed = pinSchema.safeParse(req.body);
    if (!parsed.success) {
      invalidPinResponse(req, res, 'PIN must be between 4 and 12 digits');
      return;
    }

    try {
      const { token, expiresAt } = await authService.verifyPinAuthentication(
        parsed.data.pin,
        req.headers['user-agent'],
        req.ip
      );

      res.status(200).json({
        success: true,
        data: {
          accessToken: token,
          tokenType: 'Bearer',
          expiresAt: expiresAt.toISOString(),
        },
        requestId: req.id,
        timestamp: new Date().toISOString(),
      });
    } catch (error: unknown) {
      const failure = pinAuthenticationFailure(error);
      res.status(failure.status).json({
        success: false,
        error: { code: failure.code, message: failure.message },
        requestId: req.id,
        timestamp: new Date().toISOString(),
      });
    }
  }
);
router.post('/pin/change', requireAuth, async (req: Request, res: Response<ApiResponse>) => {
  const parsed = pinSchema.safeParse(req.body);
  if (!parsed.success) {
    invalidPinResponse(req, res, 'New PIN must be between 4 and 12 digits');
    return;
  }

  await authService.updatePin(req.user!.id, parsed.data.pin);

  res.status(200).json({
    success: true,
    data: { message: 'Security PIN updated successfully' },
    requestId: req.id,
    timestamp: new Date().toISOString(),
  });
});

export default router;
