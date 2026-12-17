import { Entity, PrimaryColumn, Column, ManyToOne, JoinColumn } from 'typeorm';
import { User } from './user.entity.js';
@Entity('auth_sessions')
export class Session {
  @PrimaryColumn('uuid') id: string;
  @Column('uuid') userId: string;
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;
  @Column({ type: 'timestamptz', nullable: true }) verifiedAt: Date | null;
  @Column() refreshHash: string;
  @Column('timestamptz') expiresAt: Date;
}
