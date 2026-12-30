import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, type EntityManager, Repository } from 'typeorm';
import type { ExpertWalletSummary, WalletTransactionItem } from '@app/shared';
import { Role } from '../auth/entities/user.entity.js';
import { WalletTopUpDto, WalletWithdrawDto } from './dto/wallet.dto.js';
import { ExpertWalletEntity } from './entities/expert-wallet.entity.js';
import { WalletTransactionEntity } from './entities/wallet-transaction.entity.js';

@Injectable()
export class WalletService {
  constructor(
    @InjectRepository(ExpertWalletEntity)
    private readonly walletRepo: Repository<ExpertWalletEntity>,
    @InjectRepository(WalletTransactionEntity)
    private readonly txRepo: Repository<WalletTransactionEntity>,
    private readonly dataSource: DataSource,
  ) {}

  private assertExpertRole(role: Role): void {
    if (role !== Role.Expert && role !== Role.Provider) {
      throw new ForbiddenException(
        'Chỉ tài khoản Chuyên gia mới có thể sử dụng ví đối tác.',
      );
    }
  }

  private toTxDto(entity: WalletTransactionEntity): WalletTransactionItem {
    return {
      id: entity.id,
      type: entity.type,
      amountVnd: entity.amountVnd,
      status: entity.status,
      bookingId: entity.bookingId,
      bankName: entity.bankName,
      bankAccountNumber: entity.bankAccountNumber,
      bankAccountName: entity.bankAccountName,
      note: entity.note,
      createdAt: entity.createdAt.toISOString(),
    };
  }

  private async ensureWallet(
    manager: EntityManager,
    userId: string,
    lock = false,
  ): Promise<ExpertWalletEntity> {
    const repo = manager.getRepository(ExpertWalletEntity);
    let wallet = lock
      ? await repo
          .createQueryBuilder('w')
          .setLock('pessimistic_write')
          .where('w.user_id = :userId', { userId })
          .getOne()
      : await repo.findOne({ where: { userId } });

    if (!wallet) {
      wallet = await repo.save(
        repo.create({
          userId,
          balanceVnd: 0,
          pendingWithdrawVnd: 0,
        }),
      );
    }
    return wallet;
  }

  private async buildSummary(
    userId: string,
    wallet: ExpertWalletEntity,
  ): Promise<ExpertWalletSummary> {
    const txs = await this.txRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: 30,
    });

    return {
      balanceVnd: wallet.balanceVnd,
      pendingWithdrawVnd: wallet.pendingWithdrawVnd,
      transactions: txs.map((t) => this.toTxDto(t)),
    };
  }

  async getMyWallet(userId: string, role: Role): Promise<ExpertWalletSummary> {
    this.assertExpertRole(role);
    let wallet = await this.walletRepo.findOne({ where: { userId } });
    if (!wallet) {
      wallet = await this.walletRepo.save(
        this.walletRepo.create({
          userId,
          balanceVnd: 0,
          pendingWithdrawVnd: 0,
        }),
      );
    }
    return this.buildSummary(userId, wallet);
  }

  async topUp(
    userId: string,
    role: Role,
    dto: WalletTopUpDto,
  ): Promise<ExpertWalletSummary> {
    this.assertExpertRole(role);

    const updatedWallet = await this.dataSource.transaction(async (manager) => {
      const wallet = await this.ensureWallet(manager, userId, true);
      wallet.balanceVnd += dto.amountVnd;
      await manager.getRepository(ExpertWalletEntity).save(wallet);

      const txRepo = manager.getRepository(WalletTransactionEntity);
      await txRepo.save(
        txRepo.create({
          walletId: wallet.id,
          userId,
          bookingId: null,
          type: 'TOP_UP',
          amountVnd: dto.amountVnd,
          status: 'COMPLETED',
          bankName: null,
          bankAccountNumber: null,
          bankAccountName: null,
          note: dto.note?.trim() || 'Nạp tiền vào ví chuyên gia',
        }),
      );

      return wallet;
    });

    return this.buildSummary(userId, updatedWallet);
  }

  async withdraw(
    userId: string,
    role: Role,
    dto: WalletWithdrawDto,
  ): Promise<ExpertWalletSummary> {
    this.assertExpertRole(role);

    const bankName = dto.bankName.trim();
    const bankAccountNumber = dto.bankAccountNumber.trim();
    const bankAccountName = dto.bankAccountName.trim();
    if (!bankName || !bankAccountNumber || !bankAccountName) {
      throw new BadRequestException(
        'Vui lòng nhập đầy đủ thông tin tài khoản ngân hàng nhận tiền.',
      );
    }

    const updatedWallet = await this.dataSource.transaction(async (manager) => {
      const wallet = await this.ensureWallet(manager, userId, true);
      if (wallet.balanceVnd < dto.amountVnd) {
        throw new BadRequestException(
          `Số dư khả dụng (${wallet.balanceVnd.toLocaleString('vi-VN')}đ) không đủ để rút.`,
        );
      }

      wallet.balanceVnd -= dto.amountVnd;
      wallet.pendingWithdrawVnd += dto.amountVnd;
      await manager.getRepository(ExpertWalletEntity).save(wallet);

      const txRepo = manager.getRepository(WalletTransactionEntity);
      await txRepo.save(
        txRepo.create({
          walletId: wallet.id,
          userId,
          bookingId: null,
          type: 'WITHDRAW',
          amountVnd: dto.amountVnd,
          status: 'PENDING',
          bankName,
          bankAccountNumber,
          bankAccountName,
          note: dto.note?.trim() || 'Yêu cầu rút tiền về ngân hàng',
        }),
      );

      return wallet;
    });

    return this.buildSummary(userId, updatedWallet);
  }

  async creditBookingEarning(
    userId: string,
    bookingId: string,
    amountVnd: number,
    serviceName: string,
  ): Promise<void> {
    if (amountVnd <= 0) return;

    await this.dataSource.transaction(async (manager) => {
      const txRepo = manager.getRepository(WalletTransactionEntity);
      const existing = await txRepo.findOne({
        where: { bookingId, type: 'BOOKING_EARNING' },
      });
      if (existing) return;

      const wallet = await this.ensureWallet(manager, userId, true);
      wallet.balanceVnd += amountVnd;
      await manager.getRepository(ExpertWalletEntity).save(wallet);

      await txRepo.save(
        txRepo.create({
          walletId: wallet.id,
          userId,
          bookingId,
          type: 'BOOKING_EARNING',
          amountVnd,
          status: 'COMPLETED',
          bankName: null,
          bankAccountNumber: null,
          bankAccountName: null,
          note: `Thu nhập hoàn thành ca: ${serviceName}`,
        }),
      );
    });
  }

  async deductPlatformFee(
    userId: string,
    bookingId: string,
    feeVnd: number,
    serviceName: string,
  ): Promise<void> {
    if (feeVnd <= 0) return;

    await this.dataSource.transaction(async (manager) => {
      const txRepo = manager.getRepository(WalletTransactionEntity);
      const existing = await txRepo.findOne({
        where: { bookingId, type: 'PLATFORM_FEE' },
      });
      if (existing) return;

      const wallet = await this.ensureWallet(manager, userId, true);
      if (wallet.balanceVnd < feeVnd) {
        throw new BadRequestException(
          `Số dư ví (${wallet.balanceVnd.toLocaleString('vi-VN')}đ) không đủ để khấu trừ phí nền tảng ${feeVnd.toLocaleString('vi-VN')}đ cho ca tiền mặt. Vui lòng nạp thêm tiền vào ví.`,
        );
      }

      wallet.balanceVnd -= feeVnd;
      await manager.getRepository(ExpertWalletEntity).save(wallet);

      await txRepo.save(
        txRepo.create({
          walletId: wallet.id,
          userId,
          bookingId,
          type: 'PLATFORM_FEE',
          amountVnd: feeVnd,
          status: 'COMPLETED',
          bankName: null,
          bankAccountNumber: null,
          bankAccountName: null,
          note: `Phí nền tảng ca tiền mặt: ${serviceName}`,
        }),
      );
    });
  }
}

