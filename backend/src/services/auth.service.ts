import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  VerifiedRegistrationResponse,
  VerifiedAuthenticationResponse,
  RegistrationResponseJSON,
  AuthenticationResponseJSON,
  AuthenticatorTransportFuture,
} from '@simplewebauthn/server';
import type { PasskeyCredential, PinCredential } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { env } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';
import {
  verifyPin,
  hashPin,
  generateSessionToken,
  hashSessionToken,
  calculateLockout,
} from '../utils/security.js';

const WEBAUTHN_CHALLENGE_TTL_MS = 5 * 60 * 1000;
const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

function getChallengeFromResponse(
  response: RegistrationResponseJSON | AuthenticationResponseJSON
): string {
  let clientData: unknown;

  try {
    clientData = JSON.parse(
      Buffer.from(response.response.clientDataJSON, 'base64url').toString('utf8')
    );
  } catch {
    throw new Error('Invalid WebAuthn client data');
  }

  if (
    typeof clientData !== 'object' ||
    clientData === null ||
    !('challenge' in clientData) ||
    typeof clientData.challenge !== 'string'
  ) {
    throw new Error('Invalid WebAuthn client data');
  }

  return clientData.challenge;
}

export class AuthService {
  private rpName = 'Kinetix Fitness Telemetry';
  private getRpId(): string {
    return env.WEBAUTHN_RP_ID;
  }

  private getExpectedOrigin(): string[] {
    return env.WEBAUTHN_EXPECTED_ORIGINS;
  }

  private async saveChallenge(
    userId: string,
    purpose: 'REGISTRATION' | 'AUTHENTICATION',
    challenge: string
  ): Promise<void> {
    const now = new Date();
    await prisma.webAuthnChallenge.deleteMany({
      where: { expiresAt: { lte: now } },
    });
    await prisma.webAuthnChallenge.create({
      data: {
        userId,
        purpose,
        challenge,
        expiresAt: new Date(now.getTime() + WEBAUTHN_CHALLENGE_TTL_MS),
      },
    });
  }

  private async getChallenge(
    userId: string,
    purpose: 'REGISTRATION' | 'AUTHENTICATION',
    response: RegistrationResponseJSON | AuthenticationResponseJSON
  ) {
    const challenge = await prisma.webAuthnChallenge.findUnique({
      where: { challenge: getChallengeFromResponse(response) },
    });

    if (
      !challenge ||
      challenge.userId !== userId ||
      challenge.purpose !== purpose ||
      challenge.expiresAt <= new Date()
    ) {
      throw new Error('WebAuthn challenge is invalid, expired, or already used');
    }

    return challenge;
  }

  private async consumeChallenge(id: string): Promise<void> {
    const result = await prisma.webAuthnChallenge.deleteMany({
      where: {
        id,
        expiresAt: { gt: new Date() },
      },
    });

    if (result.count !== 1) {
      throw new Error('WebAuthn challenge is invalid, expired, or already used');
    }
  }

  // --------------------------------------------------------------------------
  // Owner Verification & Lookup
  // --------------------------------------------------------------------------
  async getOwner() {
    return await prisma.user.findFirst({
      where: { role: 'OWNER' },
      include: {
        pinCredential: true,
        passkeys: true,
        profile: true,
      },
    });
  }

  // --------------------------------------------------------------------------
  // WebAuthn Passkey - Registration (Primary)
  // --------------------------------------------------------------------------
  async generatePasskeyRegistrationOptions(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { passkeys: true },
    });

    if (!user) {
      throw new Error('User not found');
    }

    const excludeCredentials = user.passkeys.map((p: PasskeyCredential) => ({
      id: p.credentialId,
      transports: p.transports as AuthenticatorTransportFuture[],
    }));

    const options = await generateRegistrationOptions({
      rpName: this.rpName,
      rpID: this.getRpId(),
      userID: new Uint8Array(Buffer.from(user.id)),
      userName: user.email,
      userDisplayName: user.name,
      attestationType: 'none',
      excludeCredentials,
      authenticatorSelection: {
        residentKey: 'preferred',
        userVerification: 'preferred',
      },
    });

    await this.saveChallenge(user.id, 'REGISTRATION', options.challenge);

    return options;
  }

  async verifyPasskeyRegistration(userId: string, response: RegistrationResponseJSON) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error('User not found');

    const expected = await this.getChallenge(user.id, 'REGISTRATION', response);

    const verification: VerifiedRegistrationResponse = await verifyRegistrationResponse({
      response,
      expectedChallenge: expected.challenge,
      expectedOrigin: this.getExpectedOrigin(),
      expectedRPID: this.getRpId(),
    });

    if (!verification.verified || !verification.registrationInfo) {
      throw new Error('WebAuthn registration verification failed');
    }

    await this.consumeChallenge(expected.id);

    const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;

    // Save Passkey to database
    return await prisma.passkeyCredential.create({
      data: {
        userId: user.id,
        credentialId: credential.id,
        publicKey: Buffer.from(credential.publicKey),
        counter: BigInt(credential.counter),
        deviceType: credentialDeviceType,
        backedUp: credentialBackedUp,
      },
    });
  }

  // --------------------------------------------------------------------------
  // WebAuthn Passkey - Authentication (Primary)
  // --------------------------------------------------------------------------
  async generatePasskeyAuthOptions() {
    const owner = await this.getOwner();
    if (!owner) throw new Error('System owner account not provisioned');

    const allowCredentials = owner.passkeys.map((p: PasskeyCredential) => ({
      id: p.credentialId,
      transports: p.transports as AuthenticatorTransportFuture[],
    }));

    const options = await generateAuthenticationOptions({
      rpID: this.getRpId(),
      allowCredentials,
      userVerification: 'preferred',
    });

    await this.saveChallenge(owner.id, 'AUTHENTICATION', options.challenge);

    return { options, userId: owner.id };
  }

  async verifyPasskeyAuthentication(
    response: AuthenticationResponseJSON,
    userAgent?: string,
    ipAddress?: string
  ) {
    const owner = await this.getOwner();
    if (!owner) throw new Error('System owner account not provisioned');

    const expected = await this.getChallenge(owner.id, 'AUTHENTICATION', response);

    const credential = owner.passkeys.find(
      (p: PasskeyCredential) => p.credentialId === response.id
    );

    if (!credential) {
      throw new Error('Unknown passkey credential');
    }

    const verification: VerifiedAuthenticationResponse = await verifyAuthenticationResponse({
      response,
      expectedChallenge: expected.challenge,
      expectedOrigin: this.getExpectedOrigin(),
      expectedRPID: this.getRpId(),
      credential: {
        id: credential.credentialId,
        publicKey: new Uint8Array(credential.publicKey),
        counter: Number(credential.counter),
        transports: credential.transports as AuthenticatorTransportFuture[],
      },
    });

    if (!verification.verified) {
      throw new Error('Passkey verification failed');
    }

    await this.consumeChallenge(expected.id);

    // Update credential counter
    await prisma.passkeyCredential.update({
      where: { id: credential.id },
      data: {
        counter: BigInt(verification.authenticationInfo.newCounter),
        lastUsedAt: new Date(),
      },
    });

    // Issue session token
    return await this.createSession(owner.id, userAgent, ipAddress);
  }

  // --------------------------------------------------------------------------
  // Secondary Fallback - Recovery PIN
  // --------------------------------------------------------------------------
  async verifyPinAuthentication(pin: string, userAgent?: string, ipAddress?: string) {
    const owner = await this.getOwner();
    if (!owner || !owner.pinCredential) {
      throw new Error('Owner or PIN credential not provisioned');
    }

    await this.verifyPinCredential(owner.pinCredential, pin);

    return await this.createSession(owner.id, userAgent, ipAddress);
  }

  async verifyPinForSensitiveAction(userId: string, pin: string): Promise<void> {
    const pinCredential = await prisma.pinCredential.findUnique({ where: { userId } });
    if (!pinCredential) {
      throw new HttpError(409, 'PIN_NOT_CONFIGURED', 'A current PIN is required for this action');
    }

    await this.verifyPinCredential(pinCredential, pin);
  }

  private async verifyPinCredential(pinCred: PinCredential, pin: string): Promise<void> {
    const now = new Date();

    // Check if account is currently locked out
    if (pinCred.lockedUntil && pinCred.lockedUntil > now) {
      const waitSeconds = Math.ceil((pinCred.lockedUntil.getTime() - now.getTime()) / 1000);
      throw new HttpError(
        429,
        'PIN_LOCKED_OUT',
        `Security lockout active. Try again in ${waitSeconds} seconds.`
      );
    }

    // Verify PIN against salted Argon2id hash
    const isValid = await verifyPin(pin, pinCred.pinHash, pinCred.salt);

    if (!isValid) {
      const failedAttempt = await prisma.pinCredential.update({
        where: { id: pinCred.id },
        data: {
          failedAttempts: { increment: 1 },
          lastAttemptAt: now,
        },
        select: { failedAttempts: true },
      });
      const nextFailures = failedAttempt.failedAttempts;
      const { lockedUntil } = calculateLockout(nextFailures);

      if (lockedUntil) {
        await prisma.pinCredential.update({
          where: { id: pinCred.id },
          data: { lockedUntil },
        });
      }

      if (nextFailures >= 5) {
        throw new HttpError(
          429,
          'PIN_LOCKED_OUT',
          'Maximum attempts exceeded. 15-minute security lockout initiated.'
        );
      } else if (nextFailures >= 3) {
        throw new HttpError(429, 'PIN_LOCKED_OUT', 'Multiple failed attempts. Gated for 60 seconds.');
      } else {
        throw new HttpError(401, 'INVALID_PIN', `Invalid PIN. ${5 - nextFailures} attempts remaining.`);
      }
    }

    await prisma.pinCredential.update({
      where: { id: pinCred.id },
      data: {
        failedAttempts: 0,
        lockedUntil: null,
        lastAttemptAt: now,
      },
    });
  }

  async updatePin(userId: string, newPin: string) {
    const { hash, salt } = await hashPin(newPin);
    return await prisma.pinCredential.upsert({
      where: { userId },
      create: {
        userId,
        pinHash: hash,
        salt,
      },
      update: {
        pinHash: hash,
        salt,
        failedAttempts: 0,
        lockedUntil: null,
      },
    });
  }

  // --------------------------------------------------------------------------
  // Session Lifecycle
  // --------------------------------------------------------------------------
  async createSession(userId: string, userAgent?: string, ipAddress?: string) {
    const rawToken = generateSessionToken();
    const tokenHash = hashSessionToken(rawToken);

    const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS);

    await prisma.session.create({
      data: {
        userId,
        tokenHash,
        userAgent,
        ipAddress,
        expiresAt,
      },
    });

    return { token: rawToken, expiresAt };
  }

  async validateSession(rawToken: string) {
    const tokenHash = hashSessionToken(rawToken);

    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            profile: true,
            passkeys: { select: { id: true, createdAt: true, deviceType: true } },
            pinCredential: { select: { id: true, updatedAt: true } },
          },
        },
      },
    });

    if (!session) {
      return null;
    }

    const now = new Date();
    const maximumExpiry = new Date(session.createdAt.getTime() + SESSION_LIFETIME_MS);
    if (maximumExpiry <= now || session.expiresAt <= now) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
      return null;
    }

    if (session.expiresAt > maximumExpiry) {
      await prisma.session.update({
        where: { id: session.id },
        data: { expiresAt: maximumExpiry },
      });
      session.expiresAt = maximumExpiry;
    }

    return session;
  }

  async revokeSession(rawToken: string) {
    const tokenHash = hashSessionToken(rawToken);
    return await prisma.session.deleteMany({
      where: { tokenHash },
    });
  }
}

export const authService = new AuthService();
