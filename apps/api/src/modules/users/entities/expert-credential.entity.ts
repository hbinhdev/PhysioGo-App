import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

@Entity('expert_credentials')
export class ExpertCredential {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'expert_profile_id', type: 'uuid' })
  expertProfileId: string;

  @Column({ type: 'varchar' })
  title: string;

  @Column({ name: 'file_key', type: 'varchar', nullable: true })
  fileKey: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

