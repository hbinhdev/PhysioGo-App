import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response, CookieOptions } from 'express';
import { AuthService } from './auth.service.js';
import { Public, Roles, readCookie, type AuthRequest } from './auth.guard.js';
import { Role } from './entities/user.entity.js';
import {
  LoginDto,
  RegisterDto,
  FirebaseLoginDto,
  OtpDto,
  ChangePasswordDto,
  CreateStaffDto,
  StatusDto,
} from './dto/auth.dto.js';
@Controller('auth')
export class AuthController {
  private access: string;
  private refreshName: string;
  private options: CookieOptions;
  constructor(
    private auth: AuthService,
    config: ConfigService,
  ) {
    this.access = config.getOrThrow('ACCESS_COOKIE_NAME');
    this.refreshName = config.getOrThrow('REFRESH_COOKIE_NAME');
    if (this.access === this.refreshName)
      throw Error('Cookie names must differ');
    this.options = {
      httpOnly: true,
      secure: config.get('NODE_ENV') === 'production',
      sameSite: 'strict',
      path: '/',
    };
  }
  private write(
    res: Response,
    t: Awaited<ReturnType<AuthService['verifyOtp']>>,
  ) {
    res.cookie(this.access, t.access, {
      ...this.options,
      maxAge: t.accessSeconds * 1000,
    });
    res.cookie(this.refreshName, t.refresh, {
      ...this.options,
      path: '/api/v1/auth',
      maxAge: t.remaining * 1000,
    });
    return {
      ...t.user,
      accessToken: t.access,
    };
  }
  private clear(res: Response) {
    res.clearCookie(this.access, this.options);
    res.clearCookie(this.refreshName, {
      ...this.options,
      path: '/api/v1/auth',
    });
  }
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('login')
  async login(
    @Body() body: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.login(body);
    if (!result.requiresOtp) {
      res.status(200);
      return {
        requiresOtp: false,
        ...this.write(res, result),
      };
    }
    res.status(202);
    return result;
  }
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('register')
  @HttpCode(201)
  register(@Body() body: RegisterDto) {
    return this.auth.register(body);
  }
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('firebase')
  @HttpCode(200)
  async firebaseLogin(
    @Body() body: FirebaseLoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.firebaseLogin(body);
    return {
      ...this.write(res, result),
      isNewUser: result.isNewUser,
    };
  }
  @Public()
  @Post('verify-otp')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async verifyOtp(
    @Body() body: OtpDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.write(res, await this.auth.verifyOtp(body));
  }
  @Public()
  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.write(
      res,
      await this.auth.refresh(readCookie(req, this.refreshName)),
    );
  }
  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(
      readCookie(req, this.access),
      readCookie(req, this.refreshName),
    );
    this.clear(res);
  }
  @Get('me')
  @Header('Cache-Control', 'no-store')
  me(@Req() req: AuthRequest) {
    return req.principal;
  }
  @Post('password')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(204)
  async change(
    @Req() req: AuthRequest,
    @Body() input: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.auth.change(req.principal.id, input);
    this.clear(res);
  }
  @Roles(Role.Owner)
  @Post('staff')
  create(@Body() input: CreateStaffDto) {
    return this.auth.create(input);
  }
  @Roles(Role.Owner)
  @Patch('staff/:id')
  @HttpCode(204)
  status(@Param('id', ParseUUIDPipe) id: string, @Body() input: StatusDto) {
    return this.auth.status(id, input.active);
  }
}
