import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

export enum Role {
  Owner = 'OWNER',
  Receptionist = 'RECEPTIONIST',
  Technician = 'TECHNICIAN',
  Client = 'CLIENT',
  Expert = 'EXPERT',
  Provider = 'PROVIDER',
  Customer = 'CUSTOMER',
  Admin = 'ADMIN',
}

export enum UserStatus {
  Active = 'ACTIVE',
  Suspended = 'SUSPENDED',
  Banned = 'BANNED',
  Deactivated = 'DEACTIVATED',
  Pending = 'PENDING_VERIFICATION',
}

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ unique: true }) email: string;
  @Column({ type: 'varchar', nullable: true, select: false })
  passwordHash: string | null;
  @Column({ type: 'varchar' }) role: Role;
  @Column({ default: true }) active: boolean;
  @Column({ type: 'varchar', default: UserStatus.Active }) status: UserStatus;
  @Column({ type: 'timestamptz', nullable: true }) suspendedUntil: Date | null;
  @CreateDateColumn({ type: 'timestamptz', nullable: true })
  createdAt: Date | null;
  @Column({ name: 'firebase_uid', type: 'varchar', unique: true, nullable: true })
  firebaseUid: string | null;
  @Column({ name: 'auth_provider', type: 'varchar', default: 'LOCAL' })
  authProvider: string;
  @Column({ name: 'full_name', type: 'varchar', nullable: true })
  fullName: string | null;
  @Column({ type: 'varchar', nullable: true })
  phone: string | null;
  @Column({ type: 'varchar', nullable: true })
  gender: 'MALE' | 'FEMALE' | 'OTHER' | null;
  @Column({ name: 'avatar_url', type: 'varchar', nullable: true })
  avatarUrl: string | null;
  @Column({ type: 'varchar', nullable: true })
  district: string | null;
  @Column({ name: 'care_goals', type: 'jsonb', default: () => "'[]'" })
  careGoals: string[];
  @Column({ name: 'profile_completed', type: 'boolean', default: false })
  profileCompleted: boolean;
}

export type Principal = Pick<User, 'id' | 'email' | 'role'>;
export function effectiveStatus(u: User) {
  const status =
    u.status ??
    (u.active === false ? UserStatus.Deactivated : UserStatus.Active);
  return status === UserStatus.Suspended &&
    u.suspendedUntil &&
    u.suspendedUntil <= new Date()
    ? UserStatus.Active
    : status;
}
