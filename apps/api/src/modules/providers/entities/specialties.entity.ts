import {
  Entity,
  Column,
  CreateDateColumn,
  PrimaryGeneratedColumn,
} from 'typeorm';
@Entity('specialties')
export class Specialty {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', unique: true }) name: string;
  @Column({ type: 'boolean' }) requiresCertificate: boolean;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}
