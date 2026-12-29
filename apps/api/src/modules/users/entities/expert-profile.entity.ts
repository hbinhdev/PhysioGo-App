import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import type {
  ServiceMode,
  SpecialtyTier,
  VerificationStatus,
} from '@app/shared';

@Entity('expert_profiles')
export class ExpertProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid', unique: true })
  userId: string;

  @Column({ name: 'specialty_tier', type: 'varchar' })
  specialtyTier: SpecialtyTier;

  @Column({ name: 'years_of_experience', type: 'integer', default: 0 })
  yearsOfExperience: number;

  @Column({ name: 'service_mode', type: 'varchar' })
  serviceMode: ServiceMode;

  @Column({ name: 'id_card_number', type: 'varchar' })
  idCardNumber: string;

  @Column({ name: 'id_card_front_key', type: 'varchar' })
  idCardFrontKey: string;

  @Column({ name: 'id_card_back_key', type: 'varchar' })
  idCardBackKey: string;

  @Column({ type: 'text', nullable: true })
  bio: string | null;

  @Column({
    name: 'verification_status',
    type: 'varchar',
    default: 'PENDING',
  })
  verificationStatus: VerificationStatus;

  @Column({ name: 'accepts_home', type: 'boolean', default: true })
  acceptsHome: boolean;

  @Column({ name: 'accepts_clinic', type: 'boolean', default: true })
  acceptsClinic: boolean;

  @Column({ name: 'max_radius_km', type: 'integer', default: 10 })
  maxRadiusKm: number;

  @Column({ name: 'extra_km_fee_vnd', type: 'integer', default: 15000 })
  extraKmFeeVnd: number;

  @Column({ name: 'buffer_minutes', type: 'integer', default: 15 })
  bufferMinutes: number;

  @Column({ name: 'base_lat', type: 'double precision', nullable: true })
  baseLat: number | null;

  @Column({ name: 'base_lng', type: 'double precision', nullable: true })
  baseLng: number | null;

  @Column({ name: 'base_address', type: 'text', nullable: true })
  baseAddress: string | null;

  @Column({ name: 'clinic_address', type: 'text', nullable: true })
  clinicAddress: string | null;

  @Column({
    name: 'clinic_district',
    type: 'varchar',
    length: 120,
    nullable: true,
  })
  clinicDistrict: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  district: string | null;

  @Column({ name: 'free_travel_radius_km', type: 'integer', default: 3 })
  freeTravelRadiusKm: number;

  @Column({ name: 'rating_avg', type: 'numeric', precision: 3, scale: 2, default: 0 })
  ratingAvg: string;

  @Column({ name: 'rating_count', type: 'integer', default: 0 })
  ratingCount: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

