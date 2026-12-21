import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum DeviceType {
  WebPwa = 'WEB_PWA',
  Ios = 'IOS',
  Android = 'ANDROID',
}

@Entity('user_devices')
export class UserDevice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'fcm_token', type: 'varchar', unique: true })
  fcmToken: string;

  @Column({ name: 'device_type', type: 'varchar' })
  deviceType: DeviceType;

  @UpdateDateColumn({ name: 'last_active_at', type: 'timestamptz' })
  lastActiveAt: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

