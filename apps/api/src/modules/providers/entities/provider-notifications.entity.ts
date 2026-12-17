import {
  Entity,
  Column,
  CreateDateColumn,
  PrimaryGeneratedColumn,
} from 'typeorm';
@Entity('provider_notifications')
export class ReviewNotice {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'uuid', unique: true }) eventId: string;
  @Column({ type: 'uuid' }) userId: string;
  @Column({ type: 'varchar' }) message: string;
  @Column({ type: 'varchar' }) state: string;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}
