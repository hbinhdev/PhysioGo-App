import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';
export enum Role {
  Owner = 'OWNER',
  Receptionist = 'RECEPTIONIST',
  Technician = 'TECHNICIAN',
}
@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ unique: true }) email: string;
  @Column({ select: false }) passwordHash: string;
  @Column({ type: 'varchar' }) role: Role;
  @Column({ default: true }) active: boolean;
}
export type Principal = Pick<User, 'id' | 'email' | 'role'>;
