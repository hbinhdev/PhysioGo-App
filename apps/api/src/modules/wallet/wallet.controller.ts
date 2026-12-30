import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { AuthRequest } from '../auth/auth.guard.js';
import { WalletTopUpDto, WalletWithdrawDto } from './dto/wallet.dto.js';
import { WalletService } from './wallet.service.js';

@Controller('expert-wallet')
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

  @Get('me')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  getMyWallet(@Req() req: AuthRequest) {
    return this.walletService.getMyWallet(
      req.principal.id,
      req.principal.role,
    );
  }

  @Post('top-up')
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  topUp(@Req() req: AuthRequest, @Body() body: WalletTopUpDto) {
    return this.walletService.topUp(
      req.principal.id,
      req.principal.role,
      body,
    );
  }

  @Post('withdraw')
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  withdraw(@Req() req: AuthRequest, @Body() body: WalletWithdrawDto) {
    return this.walletService.withdraw(
      req.principal.id,
      req.principal.role,
      body,
    );
  }
}

