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
  baseLat?: number;
  baseLng?: number;
  baseAddress?: string;
  clinicAddress?: string;
  clinicDistrict?: string;
  district?: string;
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
  freeTravelRadiusKm?: number;
  baseLat?: number | null;
  baseLng?: number | null;
  baseAddress?: string | null;
  clinicAddress?: string | null;
  clinicDistrict?: string | null;
  district?: string | null;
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

export type BookingServiceMode = 'HOME' | 'CLINIC';
export type DistanceSource =
  | 'HAVERSINE'
  | 'GOOGLE_DISTANCE_MATRIX'
  | 'HAVERSINE_FALLBACK';
export type ExpertSortBy =
  | 'DISTANCE'
  | 'PRICE_ASC'
  | 'PRICE_DESC'
  | 'RATING_DESC';

export interface SearchExpertsQuery {
  serviceMode: BookingServiceMode;
  specialtyTier?: SpecialtyTier;
  gender?: Gender;
  minPrice?: number;
  maxPrice?: number;
  lat?: number;
  lng?: number;
  district?: string;
  q?: string;
  sortBy?: ExpertSortBy;
  page?: number;
  limit?: number;
}

export interface PublicExpertSummary {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  gender: Gender | null;
  specialtyTier: SpecialtyTier;
  yearsOfExperience: number;
  bio: string | null;
  district: string | null;
  acceptsHome: boolean;
  acceptsClinic: boolean;
  maxRadiusKm: number;
  ratingAvg: number;
  ratingCount: number;
  verifiedBadge: true;
  minPriceVnd: number;
  distanceKm: number | null;
  distanceSource: DistanceSource | null;
  estimatedTravelFeeVnd: number | null;
}

export interface PublicExpertCredential {
  id: string;
  title: string;
  verified: true;
}

export interface PublicServicePackage {
  id: string;
  name: string;
  description: string | null;
  specialtyTier: SpecialtyTier;
  durationMinutes: number;
  priceVnd: number;
}

export interface PublicExpertDetail {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  gender: Gender | null;
  specialtyTier: SpecialtyTier;
  yearsOfExperience: number;
  bio: string | null;
  district: string | null;
  clinicAddress: string | null;
  clinicDistrict?: string | null;
  acceptsHome: boolean;
  acceptsClinic: boolean;
  maxRadiusKm: number;
  freeTravelRadiusKm: number;
  extraKmFeeVnd: number;
  bufferMinutes: number;
  ratingAvg: number;
  ratingCount: number;
  verifiedBadge: true;
  distanceKm: number | null;
  withinServiceRadius: boolean | null;
  estimatedTravelFeeVnd: number | null;
  credentials: PublicExpertCredential[];
  homePackages: PublicServicePackage[];
  clinicPackages: PublicServicePackage[];
  weeklySchedule: WeeklyScheduleSlot[];
}

export interface AvailabilitySlotItem {
  startTime: string;
  endTime: string;
  available: boolean;
  reason?: 'PAST' | 'BOOKED' | 'LOCKED' | 'UNAVAILABLE';
}

export interface AvailabilitySlotsResponse {
  expertId: string;
  date: string;
  serviceMode: BookingServiceMode;
  durationMinutes: number;
  bufferMinutes: number;
  slotSource: 'SCHEDULE_ONLY' | 'REAL_SCHEDULE';
  slots: AvailabilitySlotItem[];
}

export interface PublicReviewItem {
  id: string;
  authorName: string;
  rating: number;
  comment: string | null;
  tags: string[];
  createdAt: string;
}

export type PublicExpertReviewsResponse = PaginatedResponse<PublicReviewItem>;

export type PlacesProvider =
  | 'GOONG'
  | 'PHOTON_OSM'
  | 'GOOGLE_PLACES'
  | 'FALLBACK';

export interface PlaceSuggestionItem {
  placeId: string;
  label: string;
  secondaryText: string;
  district?: string;
  lat?: number;
  lng?: number;
}

export interface PlaceAutocompleteResponse {
  provider: PlacesProvider;
  configured: boolean;
  items: PlaceSuggestionItem[];
}

export interface PlaceDetailsResponse {
  placeId: string;
  label: string;
  district: string;
  lat: number;
  lng: number;
}


export type BookingStatus =
  | 'PENDING_ACCEPTANCE'
  | 'CONFIRMED'
  | 'ON_THE_WAY'
  | 'CHECKED_IN'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED';

export type BookingPaymentMethod = 'ONLINE' | 'CASH';

export interface BookingHealthScreening {
  painAreas: string[];
  painLevel: number;
  medicalAlerts: string[];
  notes: string | null;
}

export interface BookingSessionNote {
  muscleJointAssessment: string;
  techniquesPerformed: string;
  homeExercises: string;
  updatedAt: string;
}

export interface UpsertSessionNoteRequest {
  muscleJointAssessment: string;
  techniquesPerformed: string;
  homeExercises: string;
}

export interface ExpertBookingItem {
  id: string;
  clientId: string;
  clientName: string;
  clientPhone: string | null;
  expertId: string;
  servicePackageId: string | null;
  serviceName: string;
  durationMinutes: number;
  serviceMode: 'HOME' | 'CLINIC';
  status: BookingStatus;
  scheduledStart: string;
  scheduledEnd: string;
  addressText: string;
  targetLat: number | null;
  targetLng: number | null;
  totalPriceVnd: number;
  paymentMethod: BookingPaymentMethod;
  platformFeeVnd: number;
  expertEarningVnd: number;
  rejectionReason: string | null;
  postSessionNotes: string | null;
  departedAt: string | null;
  checkedInAt: string | null;
  checkedInLat: number | null;
  checkedInLng: number | null;
  checkedInDistanceMeters: number | null;
  checkInPhotoUrl: string | null;
  checkedOutAt: string | null;
  screening: BookingHealthScreening | null;
  sessionNote: BookingSessionNote | null;
}

export interface CheckInBookingRequest {
  checkInPhotoUrl: string;
  lat?: number;
  lng?: number;
}

export type WalletTransactionType =
  | 'BOOKING_EARNING'
  | 'TOP_UP'
  | 'WITHDRAW'
  | 'PLATFORM_FEE';
export type WalletTransactionStatus = 'COMPLETED' | 'PENDING' | 'REJECTED';

export interface WalletTransactionItem {
  id: string;
  type: WalletTransactionType;
  amountVnd: number;
  status: WalletTransactionStatus;
  bookingId: string | null;
  bankName: string | null;
  bankAccountNumber: string | null;
  bankAccountName: string | null;
  note: string | null;
  createdAt: string;
}

export interface ExpertWalletSummary {
  balanceVnd: number;
  pendingWithdrawVnd: number;
  transactions: WalletTransactionItem[];
}

export interface WalletTopUpRequest {
  amountVnd: number;
  note?: string;
}

export interface WalletWithdrawRequest {
  amountVnd: number;
  bankName: string;
  bankAccountNumber: string;
  bankAccountName: string;
  note?: string;
}





