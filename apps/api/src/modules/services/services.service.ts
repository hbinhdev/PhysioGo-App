import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type {
  ExpertServiceCatalogResponse,
  ExpertServicePackage,
} from '@app/shared';
import { Role } from '../auth/entities/user.entity.js';
import { hasEligibleExpertApproval } from '../providers/expert-approval.js';
import { ExpertProfile } from '../users/entities/expert-profile.entity.js';
import {
  CreateServicePackageDto,
  UpdateServicePackageDto,
} from './dto/service-package.dto.js';
import { ExpertServicePackageEntity } from './entities/expert-service-package.entity.js';

@Injectable()
export class ServicesService {
  constructor(
    @InjectRepository(ExpertServicePackageEntity)
    private readonly packageRepo: Repository<ExpertServicePackageEntity>,
    @InjectRepository(ExpertProfile)
    private readonly expertProfileRepo: Repository<ExpertProfile>,
  ) {}

  private assertExpertRole(role: Role): void {
    if (role !== Role.Expert && role !== Role.Provider) {
      throw new ForbiddenException(
        'Chỉ tài khoản Chuyên gia mới có thể quản lý gói dịch vụ.',
      );
    }
  }

  private toDto(entity: ExpertServicePackageEntity): ExpertServicePackage {
    return {
      id: entity.id,
      userId: entity.userId,
      name: entity.name,
      description: entity.description,
      specialtyTier: entity.specialtyTier,
      durationMinutes: entity.durationMinutes,
      clinicPriceVnd: entity.clinicPriceVnd,
      homePriceVnd: entity.homePriceVnd,
      isActive: entity.isActive,
      createdAt: entity.createdAt.toISOString(),
      updatedAt: entity.updatedAt.toISOString(),
    };
  }

  private async getApprovedProfile(userId: string): Promise<ExpertProfile> {
    const profile = await this.expertProfileRepo.findOne({ where: { userId } });
    if (!profile) {
      throw new ForbiddenException(
        'Vui lòng hoàn thiện hồ sơ chuyên gia trước khi tạo gói dịch vụ.',
      );
    }
    if (profile.verificationStatus !== 'APPROVED') {
      throw new ForbiddenException(
        'Hồ sơ chuyên gia cần được Admin phê duyệt trước khi tạo hoặc chỉnh sửa gói dịch vụ.',
      );
    }
    const eligible = await hasEligibleExpertApproval(
      this.expertProfileRepo.manager,
      userId,
      profile.specialtyTier,
    );
    if (!eligible) {
      throw new ForbiddenException(
        'Hồ sơ chuyên gia chưa còn hiệu lực phê duyệt hoặc lệch chuyên môn được cấp phép.',
      );
    }
    return profile;
  }

  private assertValidPrices(
    clinicPriceVnd: number | null,
    homePriceVnd: number | null,
  ): void {
    if (clinicPriceVnd == null && homePriceVnd == null) {
      throw new BadRequestException(
        'Vui lòng nhập ít nhất một mức giá (Tại phòng hoặc Tại nhà).',
      );
    }
  }

  async getMyCatalog(
    userId: string,
    role: Role,
  ): Promise<ExpertServiceCatalogResponse> {
    this.assertExpertRole(role);

    const [profile, entities] = await Promise.all([
      this.expertProfileRepo.findOne({ where: { userId } }),
      this.packageRepo.find({
        where: { userId },
        order: { createdAt: 'DESC' },
      }),
    ]);

    return {
      verificationStatus: profile?.verificationStatus ?? null,
      approvedSpecialtyTier: profile?.specialtyTier ?? null,
      acceptsHome: profile?.acceptsHome ?? true,
      acceptsClinic: profile?.acceptsClinic ?? true,
      items: entities.map((item) => this.toDto(item)),
    };
  }

  async createPackage(
    userId: string,
    role: Role,
    dto: CreateServicePackageDto,
  ): Promise<ExpertServicePackage> {
    this.assertExpertRole(role);
    const profile = await this.getApprovedProfile(userId);

    const specialtyTier = dto.specialtyTier ?? profile.specialtyTier;
    if (specialtyTier !== profile.specialtyTier) {
      throw new ForbiddenException(
        'Bạn chỉ được tạo gói dịch vụ thuộc nhóm chuyên môn đã được Admin cấp phép.',
      );
    }

    const clinicPriceVnd =
      dto.clinicPriceVnd && dto.clinicPriceVnd > 0 ? dto.clinicPriceVnd : null;
    const homePriceVnd =
      dto.homePriceVnd && dto.homePriceVnd > 0 ? dto.homePriceVnd : null;
    this.assertValidPrices(clinicPriceVnd, homePriceVnd);

    const trimmedName = dto.name.trim();
    if (trimmedName.length < 3) {
      throw new BadRequestException('Tên gói dịch vụ phải có ít nhất 3 ký tự.');
    }

    const created = await this.packageRepo.save(
      this.packageRepo.create({
        userId,
        name: trimmedName,
        description: dto.description?.trim() || null,
        specialtyTier,
        durationMinutes: dto.durationMinutes,
        clinicPriceVnd,
        homePriceVnd,
        isActive: dto.isActive ?? true,
      }),
    );

    return this.toDto(created);
  }

  async updatePackage(
    userId: string,
    role: Role,
    packageId: string,
    dto: UpdateServicePackageDto,
  ): Promise<ExpertServicePackage> {
    this.assertExpertRole(role);
    const profile = await this.getApprovedProfile(userId);

    const existing = await this.packageRepo.findOne({
      where: { id: packageId },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy gói dịch vụ.');
    }
    if (existing.userId !== userId) {
      throw new ForbiddenException(
        'Bạn không có quyền chỉnh sửa gói dịch vụ này.',
      );
    }

    if (
      (dto.specialtyTier !== undefined &&
        dto.specialtyTier !== profile.specialtyTier) ||
      (existing.specialtyTier !== profile.specialtyTier &&
        (dto.isActive ?? existing.isActive))
    ) {
      throw new ForbiddenException(
        'Bạn chỉ được chọn nhóm chuyên môn đã được Admin cấp phép.',
      );
    }

    const nextClinicPrice =
      dto.clinicPriceVnd !== undefined
        ? dto.clinicPriceVnd && dto.clinicPriceVnd > 0
          ? dto.clinicPriceVnd
          : null
        : existing.clinicPriceVnd;
    const nextHomePrice =
      dto.homePriceVnd !== undefined
        ? dto.homePriceVnd && dto.homePriceVnd > 0
          ? dto.homePriceVnd
          : null
        : existing.homePriceVnd;
    this.assertValidPrices(nextClinicPrice, nextHomePrice);

    if (dto.name !== undefined) {
      const trimmedName = dto.name.trim();
      if (trimmedName.length < 3) {
        throw new BadRequestException(
          'Tên gói dịch vụ phải có ít nhất 3 ký tự.',
        );
      }
      existing.name = trimmedName;
    }

    if (dto.description !== undefined) {
      existing.description = dto.description.trim() || null;
    }
    if (dto.durationMinutes !== undefined) {
      existing.durationMinutes = dto.durationMinutes;
    }
    existing.clinicPriceVnd = nextClinicPrice;
    existing.homePriceVnd = nextHomePrice;
    if (dto.isActive !== undefined) {
      existing.isActive = dto.isActive;
    }

    const saved = await this.packageRepo.save(existing);
    return this.toDto(saved);
  }

  async deletePackage(
    userId: string,
    role: Role,
    packageId: string,
  ): Promise<{ deleted: true; id: string }> {
    this.assertExpertRole(role);
    await this.getApprovedProfile(userId);

    const existing = await this.packageRepo.findOne({
      where: { id: packageId },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy gói dịch vụ.');
    }
    if (existing.userId !== userId) {
      throw new ForbiddenException('Bạn không có quyền xóa gói dịch vụ này.');
    }

    await this.packageRepo.delete({ id: packageId });
    return { deleted: true, id: packageId };
  }
}
