import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import type { UserProfileResponse } from '@app/shared';
import { Role, User } from '../auth/entities/user.entity.js';
import type { CompleteProfileDto } from './dto/complete-profile.dto.js';
import type { RegisterDeviceDto } from './dto/register-device.dto.js';
import { ExpertCredential } from './entities/expert-credential.entity.js';
import { ExpertProfile } from './entities/expert-profile.entity.js';
import { UserDevice } from './entities/user-device.entity.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly db: DataSource,
    @InjectRepository(UserDevice)
    private readonly devicesRepo: Repository<UserDevice>,
    @InjectRepository(User)
    private readonly usersRepo: Repository<User>,
    @InjectRepository(ExpertProfile)
    private readonly expertProfilesRepo: Repository<ExpertProfile>,
    @InjectRepository(ExpertCredential)
    private readonly expertCredentialsRepo: Repository<ExpertCredential>,
  ) {}

  async registerDevice(userId: string, dto: RegisterDeviceDto) {
    await this.devicesRepo.upsert(
      {
        userId,
        fcmToken: dto.fcmToken,
        deviceType: dto.deviceType,
        lastActiveAt: new Date(),
      },
      ['fcmToken'],
    );
    return { ok: true, deviceType: dto.deviceType };
  }

  async getProfile(userId: string): Promise<UserProfileResponse> {
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const expertProfile =
      user.role === Role.Expert
        ? await this.expertProfilesRepo.findOne({ where: { userId } })
        : null;

    const credentials = expertProfile
      ? await this.expertCredentialsRepo.find({
          where: { expertProfileId: expertProfile.id },
          order: { createdAt: 'ASC' },
        })
      : [];

    return this.formatProfile(user, expertProfile, credentials);
  }

  async completeProfile(
    userId: string,
    role: string,
    dto: CompleteProfileDto,
  ): Promise<UserProfileResponse> {
    if (role === Role.Expert && !dto.expertProfile) {
      throw new BadRequestException(
        'Expert profile details are required for EXPERT accounts',
      );
    }
    if (role === Role.Client && (!dto.district || dto.district.trim().length < 2)) {
      throw new BadRequestException(
        'District is required for CLIENT accounts',
      );
    }

    return this.db.transaction(async (tx) => {
      const user = await tx.findOne(User, { where: { id: userId } });
      if (!user) throw new NotFoundException('User not found');

      user.fullName = dto.fullName.trim();
      user.phone = dto.phone.trim();
      user.gender = dto.gender;
      user.district = dto.district?.trim() || null;
      user.careGoals = dto.careGoals ?? [];
      user.profileCompleted = true;
      await tx.save(User, user);

      let savedExpert: ExpertProfile | null = null;
      let savedCreds: ExpertCredential[] = [];

      if (role === Role.Expert && dto.expertProfile) {
        const ep = dto.expertProfile;
        await tx.upsert(
          ExpertProfile,
          {
            userId,
            specialtyTier: ep.specialtyTier,
            yearsOfExperience: ep.yearsOfExperience,
            serviceMode: ep.serviceMode,
            idCardNumber: ep.idCardNumber.trim(),
            idCardFrontKey: ep.idCardFrontKey.trim(),
            idCardBackKey: ep.idCardBackKey.trim(),
            bio: ep.bio?.trim() || null,
            verificationStatus: 'PENDING',
          },
          ['userId'],
        );

        savedExpert = await tx.findOneOrFail(ExpertProfile, {
          where: { userId },
        });

        await tx.delete(ExpertCredential, {
          expertProfileId: savedExpert.id,
        });

        const toInsert = ep.credentials.map((cred) =>
          tx.create(ExpertCredential, {
            expertProfileId: savedExpert!.id,
            title: cred.title.trim(),
            fileKey: cred.fileKey?.trim() || null,
          }),
        );
        savedCreds = await tx.save(ExpertCredential, toInsert);
      }

      return this.formatProfile(user, savedExpert, savedCreds);
    });
  }

  private formatProfile(
    user: User,
    expertProfile: ExpertProfile | null,
    credentials: ExpertCredential[],
  ): UserProfileResponse {
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      fullName: user.fullName ?? null,
      phone: user.phone ?? null,
      gender: user.gender ?? null,
      district: user.district ?? null,
      careGoals: Array.isArray(user.careGoals) ? user.careGoals : [],
      profileCompleted: Boolean(user.profileCompleted),
      expertProfile: expertProfile
        ? {
            id: expertProfile.id,
            specialtyTier: expertProfile.specialtyTier,
            yearsOfExperience: expertProfile.yearsOfExperience,
            serviceMode: expertProfile.serviceMode,
            idCardNumber: expertProfile.idCardNumber,
            idCardFrontKey: expertProfile.idCardFrontKey,
            idCardBackKey: expertProfile.idCardBackKey,
            bio: expertProfile.bio ?? undefined,
            verificationStatus: expertProfile.verificationStatus,
            credentials: credentials.map((c) => ({
              id: c.id,
              title: c.title,
              fileKey: c.fileKey ?? undefined,
            })),
          }
        : null,
    };
  }
}
