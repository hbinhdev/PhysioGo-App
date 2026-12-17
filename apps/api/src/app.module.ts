import { ProvidersModule } from './modules/providers/providers.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { AuthGuard } from './modules/auth/auth.guard.js';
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
      }),
    }),
    AuthModule,
    UsersModule,
    ProvidersModule,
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
