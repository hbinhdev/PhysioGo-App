import { ProvidersModule } from './modules/providers/providers.module.js';
import { BookingsModule } from './modules/bookings/bookings.module.js';
import { ExpertBookingsModule } from './modules/expert-bookings/expert-bookings.module.js';
import { ServicesModule } from './modules/services/services.module.js';
import { ExpertsModule } from './modules/experts/experts.module.js';
import { WalletModule } from './modules/wallet/wallet.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { AuthGuard } from './modules/auth/auth.guard.js';
import { UsersModule } from './modules/users/users.module.js';
import { UploadsModule } from './modules/uploads/uploads.module.js';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import Joi from 'joi';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { HealthController } from './health/health.controller.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
      validationSchema: Joi.object({
        NODE_ENV: Joi.string()
          .valid('development', 'test', 'production')
          .default('development'),
        SMTP_SERVICE: Joi.string().lowercase().valid('gmail').default('gmail'),
        SMTP_HOST: Joi.string()
          .valid('smtp.gmail.com')
          .default('smtp.gmail.com'),
        SMTP_PORT: Joi.number().valid(587, 465).default(587),
        SMTP_MAIL: Joi.string().email().empty(''),
        SMTP_PASSWORD: Joi.string().empty(''),
        API_PORT: Joi.number().port(),
        ACCESS_TOKEN_SECRET: Joi.string().min(43).required(),
        ACCESS_COOKIE_NAME: Joi.string()
          .pattern(/^[a-zA-Z0-9_]+$/)
          .default('phy_access'),
        REFRESH_COOKIE_NAME: Joi.string()
          .pattern(/^[a-zA-Z0-9_]+$/)
          .default('phy_refresh'),
        DATABASE_URL: Joi.string().optional(),
        POSTGRES_HOST: Joi.string().default('localhost'),
        POSTGRES_PORT: Joi.number().default(5432),
        POSTGRES_USER: Joi.string().default('postgres'),
        POSTGRES_PASSWORD: Joi.string().default('postgres'),
        POSTGRES_DB: Joi.string().default('app_db'),
        CORS_ORIGIN: Joi.string().default('http://localhost:3000'),
        REDIS_HOST: Joi.string().default('localhost'),
        REDIS_PORT: Joi.number().default(6379),
        FIREBASE_PROJECT_ID: Joi.string().optional().allow(''),
        FIREBASE_CLIENT_EMAIL: Joi.string().optional().allow(''),
        FIREBASE_PRIVATE_KEY: Joi.string().optional().allow(''),
        S3_ENDPOINT: Joi.string().optional().allow(''),
        S3_REGION: Joi.string().default('auto'),
        S3_ACCESS_KEY_ID: Joi.string().optional().allow(''),
        S3_SECRET_ACCESS_KEY: Joi.string().optional().allow(''),
        S3_PUBLIC_BUCKET: Joi.string().optional().allow(''),
        S3_PRIVATE_BUCKET: Joi.string().optional().allow(''),
        CLOUDINARY_CLOUD_NAME: Joi.string().optional().allow(''),
        CLOUDINARY_API_KEY: Joi.string().optional().allow(''),
        CLOUDINARY_API_SECRET: Joi.string().optional().allow(''),
        PLACES_PROVIDER: Joi.string()
          .valid('auto', 'goong', 'photon', 'google', 'off')
          .default('auto'),
        GOONG_API_KEY: Joi.string().optional().allow(''),
        PHOTON_BASE_URL: Joi.string()
          .uri({ scheme: ['http', 'https'] })
          .optional()
          .allow(''),
        GOOGLE_MAPS_API_KEY: Joi.string().optional().allow(''),
      }),
    }),
    AuthModule,
    UsersModule,
    UploadsModule,
    ProvidersModule,
    ServicesModule,
    BookingsModule,
    ExpertBookingsModule,
    ExpertsModule,
    WalletModule,
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 100,
      },
    ]),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        ...(config.get('DATABASE_URL')
          ? { url: config.get<string>('DATABASE_URL') }
          : {
              host: config.get<string>('POSTGRES_HOST', 'localhost'),
              port: config.get<number>('POSTGRES_PORT', 5432),
              username: config.get<string>('POSTGRES_USER', 'postgres'),
              password: config.get<string>('POSTGRES_PASSWORD', 'postgres'),
              database: config.get<string>('POSTGRES_DB', 'app_db'),
            }),
        autoLoadEntities: true,
        synchronize: false,
      }),
    }),
  ],
  controllers: [AppController, HealthController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    { provide: APP_GUARD, useExisting: AuthGuard },
  ],
})
export class AppModule {}
