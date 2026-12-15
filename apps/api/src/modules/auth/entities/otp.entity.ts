import { Column, Entity, PrimaryColumn, OneToOne, JoinColumn } from 'typeorm';
import { User } from './user.entity.js';
@Entity('login_otps')
export class LoginOtp {
  @PrimaryColumn('uuid') userId: string;
  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;
  @Column({ type: 'uuid', unique: true }) challengeId: string;
  @Column() mac: string;
  @Column() attempts: number;
  @Column('timestamptz') sentAt: Date;
}
