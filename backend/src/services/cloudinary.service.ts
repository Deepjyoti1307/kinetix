import crypto from 'crypto';
import type {
  MediaUploadPurpose,
  SignedMediaUploadRequest,
  SignedMediaUploadResponse,
} from '@kinetix/types';
import { env } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
]);

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

function getFolderForPurpose(userId: string, purpose: MediaUploadPurpose): string {
  const segment = purpose === 'PROGRESS_MEDIA' ? 'progress' : 'food-scans';
  return `kinetix/${userId}/${segment}`;
}

export function signCloudinaryParams(
  params: Record<string, string | number>,
  apiSecret: string
): string {
  const serialized = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');

  return crypto
    .createHash('sha1')
    .update(`${serialized}${apiSecret}`)
    .digest('hex');
}

export class CloudinaryService {
  getConfigOrThrow(): CloudinaryConfig {
    if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
      throw new HttpError(
        503,
        'CLOUDINARY_NOT_CONFIGURED',
        'Cloudinary media storage is not configured'
      );
    }

    return {
      cloudName: env.CLOUDINARY_CLOUD_NAME,
      apiKey: env.CLOUDINARY_API_KEY,
      apiSecret: env.CLOUDINARY_API_SECRET,
    };
  }

  isConfigured(): boolean {
    return Boolean(
      env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET
    );
  }

  createSignedUploadParams(
    userId: string,
    input: SignedMediaUploadRequest
  ): SignedMediaUploadResponse {
    const mimeType = input.mimeType.trim().toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      throw new HttpError(
        400,
        'UNSUPPORTED_MEDIA_TYPE',
        'Only JPEG, PNG, WebP, and HEIC images are supported'
      );
    }

    if (!Number.isFinite(input.fileSizeBytes) || input.fileSizeBytes <= 0 || input.fileSizeBytes > MAX_UPLOAD_BYTES) {
      throw new HttpError(
        400,
        'INVALID_FILE_SIZE',
        'File size must be between 1 byte and 10 MB'
      );
    }

    const config = this.getConfigOrThrow();
    const folder = getFolderForPurpose(userId, input.purpose);
    const assetName = crypto.randomUUID();
    const publicId = `${folder}/${assetName}`;
    const timestamp = Math.floor(Date.now() / 1000);
    const type = 'authenticated' as const;

    const signature = signCloudinaryParams(
      {
        public_id: publicId,
        timestamp,
        type,
      },
      config.apiSecret
    );

    return {
      cloudName: config.cloudName,
      apiKey: config.apiKey,
      uploadUrl: `https://api.cloudinary.com/v1_1/${config.cloudName}/image/upload`,
      publicId,
      folder,
      type,
      timestamp,
      signature,
    };
  }

  validateUploadedAsset(
    userId: string,
    cloudinaryPublicId: string,
    secureUrl: string
  ): { cloudinaryPublicId: string; secureUrl: string } {
    const trimmedId = cloudinaryPublicId.trim();
    const expectedPrefix = `kinetix/${userId}/`;
    if (!trimmedId.startsWith(expectedPrefix) || trimmedId.includes('..')) {
      throw new HttpError(
        400,
        'INVALID_CLOUDINARY_PUBLIC_ID',
        'Cloudinary public ID does not belong to the authenticated user'
      );
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(secureUrl);
    } catch {
      throw new HttpError(400, 'INVALID_MEDIA_URL', 'secureUrl must be a valid HTTPS URL');
    }

    if (parsedUrl.protocol !== 'https:') {
      throw new HttpError(400, 'INVALID_MEDIA_URL', 'secureUrl must use HTTPS');
    }

    if (env.CLOUDINARY_CLOUD_NAME) {
      const expectedPathPrefix = `/${env.CLOUDINARY_CLOUD_NAME}/`;
      if (
        parsedUrl.hostname !== 'res.cloudinary.com' ||
        !parsedUrl.pathname.startsWith(expectedPathPrefix)
      ) {
        throw new HttpError(
          400,
          'INVALID_MEDIA_URL',
          'secureUrl must point to the configured Cloudinary cloud'
        );
      }
    }

    return {
      cloudinaryPublicId: trimmedId,
      secureUrl: parsedUrl.toString(),
    };
  }

  getPrivateDownloadUrl(cloudinaryPublicId: string, ttlSeconds = 300): string {
    const config = this.getConfigOrThrow();
    const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;
    const toSign = `${cloudinaryPublicId}${expiresAt}`;
    const rawDigest = crypto
      .createHash('sha1')
      .update(`${toSign}${config.apiSecret}`)
      .digest('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .slice(0, 8);

    return `https://res.cloudinary.com/${config.cloudName}/image/authenticated/s--${rawDigest}--/v1/${cloudinaryPublicId}?expires_at=${expiresAt}`;
  }

  async destroyAsset(cloudinaryPublicId: string): Promise<void> {
    const config = this.getConfigOrThrow();
    const timestamp = Math.floor(Date.now() / 1000);
    const type = 'authenticated';
    const signature = signCloudinaryParams(
      {
        invalidate: 'true',
        public_id: cloudinaryPublicId,
        timestamp,
        type,
      },
      config.apiSecret
    );

    const body = new URLSearchParams({
      public_id: cloudinaryPublicId,
      type,
      invalidate: 'true',
      timestamp: String(timestamp),
      api_key: config.apiKey,
      signature,
    });

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${config.cloudName}/image/destroy`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      }
    );

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(
        `Cloudinary destroy failed with status ${response.status}: ${errorText}`.trim()
      );
    }

    const payload = (await response.json()) as { result?: string };
    if (payload.result !== 'ok' && payload.result !== 'not found') {
      throw new Error(`Unexpected Cloudinary destroy result: ${payload.result ?? 'unknown'}`);
    }
  }
}

export const cloudinaryService = new CloudinaryService();
