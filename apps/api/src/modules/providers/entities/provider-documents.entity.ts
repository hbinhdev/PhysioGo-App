import {
  Entity,
  Column,
  CreateDateColumn,
  PrimaryGeneratedColumn,
} from 'typeorm';
@Entity('provider_documents')
export class Document {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'uuid' }) applicationId: string;
  @Column({ type: 'varchar' }) kind: string;
  @Column({ type: 'varchar' }) status: string;
  @Column({ type: 'varchar' }) mime: string;
  @Column({ type: 'bytea', nullable: true, select: false })
  content: Buffer | null;
  @Column({ type: 'varchar', unique: true, nullable: true, select: false })
  cloudinaryId: string | null;
  @Column({ type: 'timestamptz', nullable: true }) expiresAt: Date | null;
  @Column({ type: 'uuid', nullable: true }) specialtyId: string | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}
