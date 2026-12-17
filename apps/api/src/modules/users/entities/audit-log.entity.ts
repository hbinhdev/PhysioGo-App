import {
  Column,
  Entity,
  CreateDateColumn,
  PrimaryGeneratedColumn,
} from 'typeorm';
@Entity('audit_logs')
export class AuditLog {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') actorId: string;
  @Column('uuid') targetId: string;
  @Column() action: string;
  @Column({ nullable: true }) reason: string;
  @Column({ nullable: true }) previousStatus: string;
  @Column({ nullable: true }) newStatus: string;
  @Column({ type: 'timestamptz', nullable: true }) suspendedUntil: Date | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}
