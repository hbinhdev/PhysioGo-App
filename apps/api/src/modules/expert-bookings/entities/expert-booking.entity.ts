import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { BookingPaymentMethod, BookingStatus } from '@app/shared';

@Entity('expert_bookings')
export class ExpertBookingEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'client_id', type: 'uuid' })
  clientId: string;

  @Column({ name: 'expert_id', type: 'uuid' })
  expertId: string;

  @Column({ name: 'service_package_id', type: 'uuid', nullable: true })
  servicePackageId: string | null;

  @Column({ name: 'service_name', type: 'varchar', length: 120 })
  serviceName: string;

  @Column({ name: 'duration_minutes', type: 'integer' })
  durationMinutes: number;

  @Column({ name: 'service_mode', type: 'varchar' })
  serviceMode: 'HOME' | 'CLINIC';

  @Column({ type: 'varchar', default: 'CONFIRMED' })
  status: BookingStatus;

  @Column({ name: 'scheduled_start', type: 'timestamptz' })
  scheduledStart: Date;

  @Column({ name: 'scheduled_end', type: 'timestamptz' })
  scheduledEnd: Date;

  @Column({ name: 'address_text', type: 'text' })
  addressText: string;

  @Column({ name: 'target_lat', type: 'double precision', nullable: true })
  targetLat: number | null;

  @Column({ name: 'target_lng', type: 'double precision', nullable: true })
  targetLng: number | null;

  @Column({ name: 'total_price_vnd', type: 'integer' })
  totalPriceVnd: number;

  @Column({ name: 'payment_method', type: 'varchar', default: 'ONLINE' })
  paymentMethod: BookingPaymentMethod;

  @Column({ name: 'platform_fee_vnd', type: 'integer', default: 0 })
  platformFeeVnd: number;

  @Column({ name: 'expert_earning_vnd', type: 'integer', default: 0 })
  expertEarningVnd: number;

  @Column({ name: 'rejection_reason', type: 'text', nullable: true })
  rejectionReason: string | null;

  @Column({ name: 'post_session_notes', type: 'text', nullable: true })
  postSessionNotes: string | null;

  @Column({ name: 'departed_at', type: 'timestamptz', nullable: true })
  departedAt: Date | null;

  @Column({ name: 'checked_in_at', type: 'timestamptz', nullable: true })
  checkedInAt: Date | null;

  @Column({ name: 'checked_in_lat', type: 'double precision', nullable: true })
  checkedInLat: number | null;

  @Column({ name: 'checked_in_lng', type: 'double precision', nullable: true })
  checkedInLng: number | null;

  @Column({
    name: 'checked_in_distance_meters',
    type: 'integer',
    nullable: true,
  })
  checkedInDistanceMeters: number | null;

  @Column({ name: 'check_in_photo_url', type: 'text', nullable: true })
  checkInPhotoUrl: string | null;

  @Column({ name: 'checked_out_at', type: 'timestamptz', nullable: true })
  checkedOutAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

