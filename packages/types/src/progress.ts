export interface WeightEntrySummary {
  id: string;
  date: string;
  weightKg: number;
  notes?: string;
  createdAt?: string;
}

export interface CreateWeightEntryInput {
  date?: string;
  weightKg: number;
  notes?: string;
}

export interface UpdateWeightEntryInput {
  date?: string;
  weightKg?: number;
  notes?: string | null;
}

export interface WeightHistoryQuery {
  from?: string;
  to?: string;
}

export interface WeightTrendPoint {
  date: string;
  actualKg: number;
  movingAverageKg?: number;
}

export interface WeightProgressSummary {
  entries: WeightEntrySummary[];
  trends: WeightTrendPoint[];
  latestWeightKg: number | null;
  startWeightKg: number | null;
  minWeightKg: number | null;
  maxWeightKg: number | null;
  changeKg: number | null;
  targetWeightKg: number | null;
  remainingToTargetKg: number | null;
}

export interface ProgressMediaSummary {
  id: string;
  date: string;
  mediaType: 'FRONT' | 'SIDE' | 'BACK' | 'OTHER';
  secureUrl: string;
  notes?: string;
}

export type MediaUploadPurpose = 'PROGRESS_MEDIA' | 'FOOD_SCAN';

export interface SignedMediaUploadRequest {
  purpose: MediaUploadPurpose;
  mimeType: string;
  fileSizeBytes: number;
}

export interface SignedMediaUploadResponse {
  cloudName: string;
  apiKey: string;
  uploadUrl: string;
  publicId: string;
  folder: string;
  type: 'authenticated';
  timestamp: number;
  signature: string;
}

export interface CreateProgressMediaInput {
  date?: string;
  mediaType?: 'FRONT' | 'SIDE' | 'BACK' | 'OTHER';
  cloudinaryPublicId: string;
  secureUrl: string;
  notes?: string;
}

export interface ProgressMediaDetail extends ProgressMediaSummary {
  cloudinaryPublicId: string;
  signedUrl?: string;
  createdAt: string;
}
