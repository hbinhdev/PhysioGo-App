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
  avatarUrl?: string;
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
  avatarUrl: string | null;
  district: string | null;
  careGoals: string[];
  profileCompleted: boolean;
  expertProfile:
    | (Omit<ExpertProfileInput, 'credentials'> & {
        id: string;
        idCardFrontUrl?: string | null;
        idCardBackUrl?: string | null;
        verificationStatus: VerificationStatus;
        credentials: Array<
          ExpertCredentialInput & { id: string; fileUrl?: string | null }
        >;
      })
    | null;
}

export interface WeeklyScheduleSlot {
  /** 0 = Sunday, 1 = Monday ... 6 = Saturday */
  dayOfWeek: number;
  enabled: boolean;
  /** 24h format HH:mm, e.g. "08:00" */
  startTime: string;
  /** 24h format HH:mm, e.g. "17:30" */
  endTime: string;
  serviceMode: ServiceMode;
}

export interface ExpertAvailabilityConfig {
  acceptsHome: boolean;
  acceptsClinic: boolean;
  maxRadiusKm: number;
  extraKmFeeVnd: number;
  bufferMinutes: number;
  weeklySlots: WeeklyScheduleSlot[];
}

export type UpdateAvailabilityRequest = ExpertAvailabilityConfig;

export interface ExpertServicePackage {
  id: string;
  userId: string;
  name: string;
  description: string | null;
  specialtyTier: SpecialtyTier;
  durationMinutes: number;
  clinicPriceVnd: number | null;
  homePriceVnd: number | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExpertServiceCatalogResponse {
  verificationStatus: VerificationStatus | null;
  approvedSpecialtyTier: SpecialtyTier | null;
  acceptsHome: boolean;
  acceptsClinic: boolean;
  items: ExpertServicePackage[];
}

export interface CreateServicePackageRequest {
  name: string;
  description?: string;
  specialtyTier?: SpecialtyTier;
  durationMinutes: number;
  clinicPriceVnd?: number | null;
  homePriceVnd?: number | null;
  isActive?: boolean;
}

export type UpdateServicePackageRequest = Partial<CreateServicePackageRequest>;


