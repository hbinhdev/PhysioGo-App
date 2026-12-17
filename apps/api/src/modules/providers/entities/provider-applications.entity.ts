import {
  Entity,
  Column,
  CreateDateColumn,
  PrimaryGeneratedColumn,
} from 'typeorm';
@Entity('provider_applications')
export class Application {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'uuid', unique: true }) providerId: string;
  @Column({ type: 'varchar' }) status: string;
  @Column({ type: 'uuid', nullable: true }) reviewerId: string | null;
  @Column({ type: 'integer' }) version: number;
  @Column({ type: 'uuid', array: true }) requested: string[];
  @Column({ type: 'uuid', array: true }) approved: string[];
  @Column({ type: 'text', array: true }) required: string[];
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}
