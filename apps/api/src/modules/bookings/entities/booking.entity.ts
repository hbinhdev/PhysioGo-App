import {
  Column,
  Entity,
  PrimaryGeneratedColumn,
  CreateDateColumn,
} from 'typeorm';
abstract class Resource {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') providerId: string;
  @Column('uuid') specialtyId: string;
  @Column() staff: string;
  @Column() bed: string;
  @Column('timestamptz') start: Date;
  @Column('timestamptz') end: Date;
  @Column('int') price: number;
}
@Entity('booking_shifts')
export class Shift extends Resource {
  @Column('int') duration: number;
  @Column('int') buffer: number;
  @Column() closed: boolean;
  @Column('uuid') actorId: string;
}
@Entity('bookings')
export class Booking extends Resource {
  @Column('uuid') shiftId: string;
  @Column('uuid') customerId: string;
  @Column('uuid') actorId: string;
  @Column('uuid') requestId: string;
  @Column() requestHash: string;
  @Column() source: string;
  @Column('timestamptz') blockedUntil: Date;
  @Column() status: string;
  @Column('int') version: number;
}
@Entity('booking_events')
export class BookingEvent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') bookingId: string;
  @Column('uuid') actorId: string;
  @Column('int') version: number;
  @Column() action: string;
  @Column('jsonb') snapshot: Record<string, unknown>;
  @Column({ type: 'varchar', nullable: true }) reason: string | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}
