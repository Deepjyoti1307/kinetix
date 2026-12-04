import {
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import {
  WebAuthnChallengePurpose,
  type PasskeyCredential,
  type Session,
  type WebAuthnChallenge,
} from '@prisma/client';
import type { AuthenticationResponseJSON } from '@simplewebauthn/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../src/db/prisma.js';
import { authService } from '../src/services/auth.service.js';
import { verifyPin } from '../src/utils/security.js';

vi.mock('@simplewebauthn/server', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@simplewebauthn/server')>();
  return {
    ...actual,
    generateAuthenticationOptions: vi.fn(),
    verifyAuthenticationResponse: vi.fn(),
  };
});

vi.mock('../src/utils/security.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/utils/security.js')>();
  return {
    ...actual,
    verifyPin: vi.fn(),
  };
});

const ownerId = 'owner-id';
const credentialId = 'credential-id';
const now = new Date('2026-01-01T00:00:00.000Z');

const credential: PasskeyCredential = {
  id: 'passkey-id',
  userId: ownerId,
  credentialId,
  publicKey: Buffer.from('public-key'),
  counter: 0n,
  transports: [],
  deviceType: 'singleDevice',
  backedUp: false,
  createdAt: now,
  lastUsedAt: null,
};

function ownerWithPasskeys(
  passkeys: PasskeyCredential[]
): NonNullable<Awaited<ReturnType<typeof authService.getOwner>>> {
  return {
    id: ownerId,
    email: 'owner@kinetix.local',
    name: 'Owner',
    role: 'OWNER',
    createdAt: now,
    updatedAt: now,
    pinCredential: null,
    passkeys,
    profile: null,
  };
}

function authResponse(challenge: string): AuthenticationResponseJSON {
  return {
    id: credentialId,
    rawId: credentialId,
    response: {
      clientDataJSON: Buffer.from(
        JSON.stringify({
          challenge,
          origin: 'http://localhost:3000',
          type: 'webauthn.get',
        })
      ).toString('base64url'),
      authenticatorData: 'YXV0aGVudGljYXRvci1kYXRh',
      signature: 'c2lnbmF0dXJl',
    },
    type: 'public-key',
    clientExtensionResults: {},
  };
}

function challengeRecord(
  challenge: string,
  expiresAt: Date
): WebAuthnChallenge {
  return {
    id: 'challenge-record-id',
    userId: ownerId,
    purpose: WebAuthnChallengePurpose.AUTHENTICATION,
    challenge,
    expiresAt,
    createdAt: now,
  };
}

const verifiedAuthentication = {
  verified: true,
  authenticationInfo: {
    credentialID: credentialId,
    newCounter: 1,
    userVerified: true,
    credentialDeviceType: 'singleDevice',
    credentialBackedUp: false,
    origin: 'http://localhost:3000',
    rpID: 'localhost',
  },
} satisfies Awaited<ReturnType<typeof verifyAuthenticationResponse>>;

const createdSession: Session = {
  id: 'session-id',
  userId: ownerId,
  tokenHash: 'hashed-token',
  userAgent: null,
  ipAddress: null,
  expiresAt: new Date('2026-01-08T00:00:00.000Z'),
  createdAt: now,
};

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('AuthService WebAuthn challenges', () => {
  it('persists generated authentication challenges with a short expiry', async () => {
    vi.spyOn(authService, 'getOwner').mockResolvedValue(ownerWithPasskeys([]));
    vi.mocked(generateAuthenticationOptions).mockResolvedValue({
      challenge: 'generated-challenge',
      allowCredentials: [],
      userVerification: 'preferred',
    });

    const deleteExpired = vi
      .spyOn(prisma.webAuthnChallenge, 'deleteMany')
      .mockResolvedValue({ count: 0 });
    const createChallenge = vi
      .spyOn(prisma.webAuthnChallenge, 'create')
      .mockResolvedValue(challengeRecord('generated-challenge', new Date(now.getTime() + 300_000)));

    await authService.generatePasskeyAuthOptions();

    expect(deleteExpired).toHaveBeenCalledWith({
      where: { expiresAt: { lte: expect.any(Date) } },
    });
    expect(createChallenge).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: ownerId,
        purpose: WebAuthnChallengePurpose.AUTHENTICATION,
        challenge: 'generated-challenge',
        expiresAt: expect.any(Date),
      }),
    });
  });

  it('verifies and consumes a valid challenge once before creating a session', async () => {
    const validChallenge = challengeRecord('valid-challenge', new Date(Date.now() + 300_000));
    vi.spyOn(authService, 'getOwner').mockResolvedValue(ownerWithPasskeys([credential]));
    vi.spyOn(prisma.webAuthnChallenge, 'findUnique').mockResolvedValue(validChallenge);
    const consumeChallenge = vi
      .spyOn(prisma.webAuthnChallenge, 'deleteMany')
      .mockResolvedValue({ count: 1 });
    vi.mocked(verifyAuthenticationResponse).mockResolvedValue(verifiedAuthentication);
    vi.spyOn(prisma.passkeyCredential, 'update').mockResolvedValue({
      ...credential,
      counter: 1n,
      lastUsedAt: new Date(),
    });
    const createSession = vi
      .spyOn(prisma.session, 'create')
      .mockResolvedValue(createdSession);

    await authService.verifyPasskeyAuthentication(authResponse('valid-challenge'));

    expect(consumeChallenge).toHaveBeenCalledWith({
      where: {
        id: validChallenge.id,
        expiresAt: { gt: expect.any(Date) },
      },
    });
    expect(createSession).toHaveBeenCalledOnce();
  });

  it('rejects expired challenges before attempting cryptographic verification', async () => {
    vi.spyOn(authService, 'getOwner').mockResolvedValue(ownerWithPasskeys([credential]));
    vi.spyOn(prisma.webAuthnChallenge, 'findUnique').mockResolvedValue(
      challengeRecord('expired-challenge', new Date(Date.now() - 1))
    );

    await expect(
      authService.verifyPasskeyAuthentication(authResponse('expired-challenge'))
    ).rejects.toThrow('WebAuthn challenge is invalid, expired, or already used');
    expect(verifyAuthenticationResponse).not.toHaveBeenCalled();
  });

  it('rejects a challenge that another request already consumed', async () => {
    const validChallenge = challengeRecord('replayed-challenge', new Date(Date.now() + 300_000));
    vi.spyOn(authService, 'getOwner').mockResolvedValue(ownerWithPasskeys([credential]));
    vi.spyOn(prisma.webAuthnChallenge, 'findUnique').mockResolvedValue(validChallenge);
    vi.mocked(verifyAuthenticationResponse).mockResolvedValue(verifiedAuthentication);
    vi.spyOn(prisma.webAuthnChallenge, 'deleteMany').mockResolvedValue({ count: 0 });
    const createSession = vi.spyOn(prisma.session, 'create');

    await expect(
      authService.verifyPasskeyAuthentication(authResponse('replayed-challenge'))
    ).rejects.toThrow('WebAuthn challenge is invalid, expired, or already used');
    expect(createSession).not.toHaveBeenCalled();
  });
});

describe('AuthService sessions', () => {
  it('sets an absolute seven-day expiry', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    vi.spyOn(prisma.session, 'create').mockResolvedValue(createdSession);

    const session = await authService.createSession(ownerId);

    expect(session.expiresAt).toEqual(new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000));
  });

  it('caps existing sessions at seven days from their creation time', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-05T00:00:00.000Z'));
    const legacySession = {
      ...createdSession,
      expiresAt: new Date('2026-01-15T00:00:00.000Z'),
      user: ownerWithPasskeys([]),
    } satisfies NonNullable<Awaited<ReturnType<typeof authService.validateSession>>>;
    vi.spyOn(prisma.session, 'findUnique').mockResolvedValue(legacySession);
    const updateSession = vi
      .spyOn(prisma.session, 'update')
      .mockResolvedValue(legacySession);

    const session = await authService.validateSession('legacy-token');

    expect(session?.expiresAt).toEqual(new Date('2026-01-08T00:00:00.000Z'));
    expect(updateSession).toHaveBeenCalledWith({
      where: { id: createdSession.id },
      data: { expiresAt: new Date('2026-01-08T00:00:00.000Z') },
    });
  });
});

describe('AuthService PIN lockout', () => {
  it('verifies a current PIN for a sensitive action without creating a session', async () => {
    const pinCredential = {
      id: 'pin-credential-id',
      userId: ownerId,
      pinHash: 'stored-hash',
      salt: 'stored-salt',
      failedAttempts: 1,
      lockedUntil: null,
      lastAttemptAt: null,
      createdAt: now,
      updatedAt: now,
    };
    vi.spyOn(prisma.pinCredential, 'findUnique').mockResolvedValue(pinCredential);
    vi.spyOn(prisma.pinCredential, 'update').mockResolvedValue(pinCredential);
    vi.mocked(verifyPin).mockResolvedValue(true);
    const createSession = vi.spyOn(authService, 'createSession');

    await authService.verifyPinForSensitiveAction(ownerId, '123456');

    expect(verifyPin).toHaveBeenCalledWith('123456', 'stored-hash', 'stored-salt');
    expect(prisma.pinCredential.update).toHaveBeenCalledWith({
      where: { id: pinCredential.id },
      data: {
        failedAttempts: 0,
        lockedUntil: null,
        lastAttemptAt: expect.any(Date),
      },
    });
    expect(createSession).not.toHaveBeenCalled();
  });

  it('increments failed attempts atomically before applying a lockout', async () => {
    const pinCredential = {
      id: 'pin-credential-id',
      userId: ownerId,
      pinHash: 'stored-hash',
      salt: 'stored-salt',
      failedAttempts: 2,
      lockedUntil: null,
      lastAttemptAt: null,
      createdAt: now,
      updatedAt: now,
    };
    vi.spyOn(authService, 'getOwner').mockResolvedValue({
      ...ownerWithPasskeys([]),
      pinCredential,
    });
    vi.mocked(verifyPin).mockResolvedValue(false);
    const updatePinCredential = vi
      .spyOn(prisma.pinCredential, 'update')
      .mockResolvedValueOnce({ ...pinCredential, failedAttempts: 3 })
      .mockResolvedValue(pinCredential);

    await expect(authService.verifyPinAuthentication('123456')).rejects.toThrow(
      'Gated for 60 seconds'
    );

    expect(updatePinCredential).toHaveBeenNthCalledWith(1, {
      where: { id: pinCredential.id },
      data: {
        failedAttempts: { increment: 1 },
        lastAttemptAt: expect.any(Date),
      },
      select: { failedAttempts: true },
    });
    expect(updatePinCredential).toHaveBeenNthCalledWith(2, {
      where: { id: pinCredential.id },
      data: { lockedUntil: expect.any(Date) },
    });
  });
});
