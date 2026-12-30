import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('booking_screenings')
export class BookingScreeningEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'booking_id', type: 'uuid', unique: true })
  bookingId: string;

  @Column({ name: 'pain_areas', type: 'jsonb', default: () => "'[]'::jsonb" })
  painAreas: string[];

  @Column({ name: 'pain_level', type: 'smallint' })
  painLevel: number;

  @Column({
    name: 'medical_alerts',
    type: 'jsonb',
    default: () => "'[]'::jsonb",
  })
  medicalAlerts: string[];

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

