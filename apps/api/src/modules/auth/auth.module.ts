import { LoginOtp } from './entities/otp.entity.js';
import { OtpMailer } from './otp-mailer.js';
import { FirebaseAuthService } from './firebase-auth.service.js';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { AuthGuard } from './auth.guard.js';
import { User } from './entities/user.entity.js';
import { Session } from './entities/session.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Session, LoginOtp]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (c: ConfigService) => ({
        secret: c.getOrThrow<string>('ACCESS_TOKEN_SECRET'),
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, AuthGuard, OtpMailer, FirebaseAuthService],
  exports: [AuthGuard],
})
export class AuthModule {}
