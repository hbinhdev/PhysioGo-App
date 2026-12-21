export interface HealthCheckResponse {
  status: 'ok' | 'error';
  database: 'up' | 'down';
  timestamp: string;
}

export interface ApiResponse<T> {
  data: T;
  message?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface LoginChallengeResponse {
  challengeId: string;
  expiresIn: number;
  resendAfter: number;
}

export interface AuthUser {
  id: string;
  email: string;
  role: string;
}

export type Gender = 'MALE' | 'FEMALE' | 'OTHER';
export type SpecialtyTier = 'STRETCHING' | 'PHYSIOTHERAPY';
export type ServiceMode = 'HOME' | 'CLINIC' | 'BOTH';
export type VerificationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface ExpertCredentialInput {
  title: string;
  fileKey?: string;
}

export interface ExpertProfileInput {
  specialtyTier: SpecialtyTier;
  yearsOfExperience: number;
  serviceMode: ServiceMode;
  idCardNumber: string;
  idCardFrontKey: string;
  idCardBackKey: string;
  bio?: string;
  credentials: ExpertCredentialInput[];
}

export interface CompleteProfileRequest {
  fullName: string;
  phone: string;
  gender: Gender;
  district?: string;
  careGoals?: string[];
  expertProfile?: ExpertProfileInput;
}

export interface UserProfileResponse {
  id: string;
  email: string;
  role: string;
  fullName: string | null;
  phone: string | null;
  gender: Gender | null;
  district: string | null;
  careGoals: string[];
  profileCompleted: boolean;
  expertProfile:
    | (Omit<ExpertProfileInput, 'credentials'> & {
        id: string;
        verificationStatus: VerificationStatus;
        credentials: Array<ExpertCredentialInput & { id: string }>;
      })
    | null;
}

