import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';
export enum Role {
  Admin = 'ADMIN',
  Provider = 'PROVIDER',
  Customer = 'CUSTOMER',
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
  @Column({ select: false }) passwordHash: string;
  @Column({ type: 'varchar' }) role: Role;
  @Column({ type: 'varchar', default: UserStatus.Active }) status: UserStatus;
  @Column({ type: 'timestamptz', nullable: true }) suspendedUntil: Date | null;
  @CreateDateColumn({ type: 'timestamptz', nullable: true })
  createdAt: Date | null;
}
export type Principal = Pick<User, 'id' | 'email' | 'role'>;
export function effectiveStatus(u: User) {
  return u.status === UserStatus.Suspended &&
    u.suspendedUntil &&
    u.suspendedUntil <= new Date()
    ? UserStatus.Active
    : u.status;
}
