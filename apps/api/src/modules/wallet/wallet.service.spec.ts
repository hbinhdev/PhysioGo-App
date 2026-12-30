import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Role } from '../auth/entities/user.entity.js';
import { WalletService } from './wallet.service.js';

describe('WalletService', () => {
  let service: WalletService;
  let walletRow: {
    id: string;
    userId: string;
    balanceVnd: number;
    pendingWithdrawVnd: number;
  };
  let txList: Array<Record<string, unknown>>;
  let walletRepo: Record<string, ReturnType<typeof vi.fn>>;
  let txRepo: Record<string, ReturnType<typeof vi.fn>>;
  let dataSource: { transaction: ReturnType<typeof vi.fn> };

  const now = new Date('2026-12-30T03:00:00Z');

  beforeEach(() => {
    walletRow = {
      id: 'w-1',
      userId: 'expert-1',
      balanceVnd: 200000,
      pendingWithdrawVnd: 0,
    };
    txList = [];

    const qb = {
      setLock: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      getOne: vi.fn(async () => walletRow),
    };

    walletRepo = {
      findOne: vi.fn(async () => walletRow),
      create: vi.fn((d) => ({ id: 'w-1', ...d })),
      save: vi.fn(async (w) => {
        walletRow = w;
        return w;
      }),
      createQueryBuilder: vi.fn(() => qb),
    };

    txRepo = {
      find: vi.fn(async () => txList),
      findOne: vi.fn(async () => null),
      create: vi.fn((d) => ({ id: `tx-${txList.length + 1}`, createdAt: now, ...d })),
      save: vi.fn(async (t) => {
        txList.unshift(t);
        return t;
      }),
    };

    const manager = {
      getRepository: vi.fn((entity: { name?: string }) =>
        entity?.name === 'ExpertWalletEntity' ? walletRepo : txRepo,
      ),
    };

    dataSource = {
      transaction: vi.fn(async (cb: (m: typeof manager) => Promise<unknown>) =>
        cb(manager),
      ),
    };

    service = new WalletService(
      walletRepo as never,
      txRepo as never,
      dataSource as never,
    );
  });

  it('rejects non-expert roles', async () => {
    await expect(
      service.getMyWallet('client-1', Role.Client),
    ).rejects.toThrow(ForbiddenException);
  });

  it('tops up wallet balance and records COMPLETED transaction', async () => {
    const res = await service.topUp('expert-1', Role.Expert, {
      amountVnd: 150000,
      note: 'Nạp ký quỹ',
    });

    expect(res.balanceVnd).toBe(350000);
    expect(res.transactions[0]).toMatchObject({
      type: 'TOP_UP',
      amountVnd: 150000,
      status: 'COMPLETED',
    });
  });

  it('rejects withdrawal exceeding available balance', async () => {
    await expect(
      service.withdraw('expert-1', Role.Expert, {
        amountVnd: 500000,
        bankName: 'Vietcombank',
        bankAccountNumber: '0011223344',
        bankAccountName: 'TRAN HUNG BINH',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('deducts available balance and adds pendingWithdrawVnd on withdraw', async () => {
    const res = await service.withdraw('expert-1', Role.Expert, {
      amountVnd: 120000,
      bankName: 'Techcombank',
      bankAccountNumber: '190312345678',
      bankAccountName: 'TRAN HUNG BINH',
    });

    expect(res.balanceVnd).toBe(80000);
    expect(res.pendingWithdrawVnd).toBe(120000);
    expect(res.transactions[0]).toMatchObject({
      type: 'WITHDRAW',
      amountVnd: 120000,
      status: 'PENDING',
      bankName: 'Techcombank',
    });
  });

  it('credits booking earning idempotently on checkout', async () => {
    await service.creditBookingEarning(
      'expert-1',
      'bk-99',
      300000,
      'Giãn cơ tại nhà',
    );
    expect(walletRow.balanceVnd).toBe(500000);
    expect(txList[0]).toMatchObject({
      type: 'BOOKING_EARNING',
      amountVnd: 300000,
      bookingId: 'bk-99',
    });

    txRepo.findOne.mockResolvedValueOnce(txList[0]);
    await service.creditBookingEarning(
      'expert-1',
      'bk-99',
      300000,
      'Giãn cơ tại nhà',
    );
    expect(walletRow.balanceVnd).toBe(500000);
  });

  it('deducts platform fee for CASH booking and rejects when balance is insufficient', async () => {
    await service.deductPlatformFee(
      'expert-1',
      'bk-cash-1',
      45000,
      'Giãn cơ tại nhà',
    );
    expect(walletRow.balanceVnd).toBe(155000);
    expect(txList[0]).toMatchObject({
      type: 'PLATFORM_FEE',
      amountVnd: 45000,
      bookingId: 'bk-cash-1',
    });

    await expect(
      service.deductPlatformFee('expert-1', 'bk-cash-2', 300000, 'Gói lớn'),
    ).rejects.toThrow(BadRequestException);
  });
});

