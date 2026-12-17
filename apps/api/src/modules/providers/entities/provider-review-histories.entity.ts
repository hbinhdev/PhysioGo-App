import {
  Entity,
  Column,
  CreateDateColumn,
  PrimaryGeneratedColumn,
} from 'typeorm';
@Entity('provider_review_histories')
export class ReviewEvent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'uuid' }) applicationId: string;
  @Column({ type: 'uuid' }) actorId: string;
  @Column({ type: 'varchar' }) action: string;
  @Column({ type: 'integer' }) version: number;
  @Column({ type: 'uuid', nullable: true }) documentId: string | null;
  @Column({ type: 'varchar', nullable: true }) reason: string | null;
  @Column({ type: 'varchar', nullable: true }) internalNote: string | null;
  @Column({ type: 'jsonb' }) details: Record<string, unknown>;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}
