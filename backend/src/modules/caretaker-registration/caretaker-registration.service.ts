import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AuthProvider,
  AvailabilityStatus,
  CandidateStatus,
  CaretakerStatus,
  CompanyAgreementStatus,
  DuplicateReviewStatus,
  OTPType,
  Prisma,
  Role,
  UserStatus,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomInt } from 'crypto';

import { PrismaService } from '../../database/prisma.service';
import { ActivateCaretakerDto } from './dto/activate-caretaker.dto';
import { CreateCandidateDto } from './dto/create-candidate.dto';
import { RegisterCandidateDto } from './dto/register-candidate.dto';
import { UpdateCandidateServicesDto } from './dto/update-candidate-services.dto';
import { CaretakerActivationMailerService } from './mail/caretaker-activation-mailer.service';

type RequestMetadata = {
  ipAddress?: string;
  userAgent?: string;
};

type ReadinessBlocker = {
  code: string;
  message: string;
};

@Injectable()
export class CaretakerRegistrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: CaretakerActivationMailerService,
  ) {}

  async createCandidate(
    staffUserId: string,
    dto: CreateCandidateDto,
    metadata: RequestMetadata,
  ) {
    const interviewReference = dto.interviewReference.trim().toUpperCase();
    const phone = this.normalizePhone(dto.phone);
    const email = dto.email?.trim().toLowerCase();
    const dateOfBirth = dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined;

    const duplicateByReference =
      await this.prisma.caretakerCandidate.findUnique({
        where: { interviewReference },
        select: { id: true },
      });

    if (duplicateByReference) {
      throw new ConflictException(
        'A candidate already exists with this interview reference',
      );
    }

    const duplicateCandidate =
      await this.prisma.caretakerCandidate.findFirst({
        where: {
          OR: [{ phone }, ...(email ? [{ email }] : [])],
        },
        select: { id: true, interviewReference: true },
      });

    if (duplicateCandidate) {
      throw new ConflictException(
        `A candidate already exists with this phone or email (${duplicateCandidate.interviewReference})`,
      );
    }

    const existingUser = await this.prisma.user.findFirst({
      where: {
        OR: [{ phone }, ...(email ? [{ email }] : [])],
        deletedAt: null,
      },
      select: { id: true, role: true },
    });

    if (existingUser) {
      throw new ConflictException(
        `This phone or email already belongs to an existing ${existingUser.role} account`,
      );
    }

    const possibleDuplicate = dateOfBirth
      ? await this.prisma.caretakerCandidate.findFirst({
          where: {
            firstName: { equals: dto.firstName.trim(), mode: 'insensitive' },
            lastName: { equals: dto.lastName.trim(), mode: 'insensitive' },
            dateOfBirth,
          },
          select: { id: true, interviewReference: true },
        })
      : null;

    const serviceTypes = dto.serviceTypes ?? [];
    if (new Set(serviceTypes).size !== serviceTypes.length) {
      throw new BadRequestException('Candidate service types must be unique');
    }

    const candidate = await this.prisma.$transaction(async (tx) => {
      const row = await tx.caretakerCandidate.create({
        data: {
          interviewReference,
          interviewAt: new Date(dto.interviewAt),
          firstName: dto.firstName.trim(),
          lastName: dto.lastName.trim(),
          phone,
          email,
          dateOfBirth,
          gender: dto.gender,
          residentialLocation: dto.residentialLocation?.trim(),
          educationLevel: dto.educationLevel,
          yearsOfExperience: dto.yearsOfExperience,
          interviewedByName: dto.interviewedByName?.trim(),
          interviewNotes: dto.interviewNotes?.trim(),
          internalNotes: dto.internalNotes?.trim(),
          createdById: staffUserId,
          status: possibleDuplicate
            ? CandidateStatus.NEEDS_REVIEW
            : CandidateStatus.ENTERED,
          duplicateReviewStatus: possibleDuplicate
            ? DuplicateReviewStatus.POSSIBLE_DUPLICATE
            : DuplicateReviewStatus.CLEAR,
          duplicateOfCandidateId: possibleDuplicate?.id,
        },
      });

      if (serviceTypes.length > 0) {
        await tx.candidateServiceEligibility.createMany({
          data: serviceTypes.map((serviceType) => ({
            candidateId: row.id,
            serviceType,
            approvedById: staffUserId,
          })),
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: staffUserId,
          action: 'CT_CANDIDATE_CREATED',
          entityType: 'CaretakerCandidate',
          entityId: row.id,
          ipAddress: metadata.ipAddress,
          userAgent: metadata.userAgent,
          afterValues: {
            interviewReference,
            status: row.status,
            duplicateReviewStatus: row.duplicateReviewStatus,
            serviceTypes,
          } as Prisma.InputJsonValue,
        },
      });

      return row;
    });

    return {
      success: true,
      data: candidate,
      possibleDuplicate: possibleDuplicate
        ? {
            candidateId: possibleDuplicate.id,
            interviewReference: possibleDuplicate.interviewReference,
          }
        : null,
    };
  }

  async listCandidates(status?: CandidateStatus) {
    return {
      success: true,
      data: await this.prisma.caretakerCandidate.findMany({
        where: status ? { status } : undefined,
        include: {
          serviceEligibilities: true,
          agreements: {
            select: {
              id: true,
              status: true,
              signedAt: true,
              agreementVersion: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    };
  }

  async getCandidate(candidateId: string) {
    const candidate = await this.prisma.caretakerCandidate.findUnique({
      where: { id: candidateId },
      include: {
        serviceEligibilities: true,
        agreements: { orderBy: { createdAt: 'desc' } },
        importBatch: true,
        importRow: true,
        convertedCaretaker: {
          include: {
            user: true,
            services: true,
            languages: true,
            documents: true,
            companyAgreements: true,
          },
        },
      },
    });

    if (!candidate) {
      throw new NotFoundException('Candidate not found');
    }

    return {
      success: true,
      data: candidate,
      readiness: await this.calculateReadiness(candidateId),
    };
  }

  async getReadiness(candidateId: string) {
    await this.requireCandidate(candidateId);

    return {
      success: true,
      data: await this.calculateReadiness(candidateId),
    };
  }

  async setServices(
    staffUserId: string,
    candidateId: string,
    dto: UpdateCandidateServicesDto,
    metadata: RequestMetadata,
  ) {
    const candidate = await this.requireCandidate(candidateId);

    if (candidate.status === CandidateStatus.REGISTERED) {
      throw new BadRequestException(
        'Registered caretaker services must be managed from the caretaker profile',
      );
    }

    if (new Set(dto.serviceTypes).size !== dto.serviceTypes.length) {
      throw new BadRequestException('Candidate service types must be unique');
    }

    const previous =
      await this.prisma.candidateServiceEligibility.findMany({
        where: { candidateId },
        select: { serviceType: true },
      });

    const services = await this.prisma.$transaction(async (tx) => {
      await tx.candidateServiceEligibility.deleteMany({
        where: { candidateId },
      });

      await tx.candidateServiceEligibility.createMany({
        data: dto.serviceTypes.map((serviceType) => ({
          candidateId,
          serviceType,
          approvedById: staffUserId,
        })),
      });

      await tx.auditLog.create({
        data: {
          actorId: staffUserId,
          action: 'CT_CANDIDATE_SERVICES_SET',
          entityType: 'CaretakerCandidate',
          entityId: candidateId,
          ipAddress: metadata.ipAddress,
          userAgent: metadata.userAgent,
          beforeValues: {
            serviceTypes: previous.map((item) => item.serviceType),
          } as Prisma.InputJsonValue,
          afterValues: {
            serviceTypes: dto.serviceTypes,
          } as Prisma.InputJsonValue,
        },
      });

      return tx.candidateServiceEligibility.findMany({
        where: { candidateId },
        orderBy: { serviceType: 'asc' },
      });
    });

    return {
      success: true,
      data: services,
      readiness: await this.calculateReadiness(candidateId),
    };
  }

  async markNeedsReview(
    staffUserId: string,
    candidateId: string,
    reason: string,
    metadata: RequestMetadata,
  ) {
    const candidate = await this.requireCandidate(candidateId);

    if (candidate.status === CandidateStatus.REGISTERED) {
      throw new BadRequestException(
        'A registered caretaker cannot be returned to candidate review',
      );
    }

    const updated = await this.prisma.caretakerCandidate.update({
      where: { id: candidateId },
      data: { status: CandidateStatus.NEEDS_REVIEW },
    });

    await this.audit(
      staffUserId,
      'CT_CANDIDATE_NEEDS_REVIEW',
      'CaretakerCandidate',
      candidateId,
      metadata,
      { status: candidate.status },
      { status: updated.status },
      reason,
    );

    return { success: true, data: updated };
  }

  async clearDuplicateReview(
    staffUserId: string,
    candidateId: string,
    reason: string,
    metadata: RequestMetadata,
  ) {
    const candidate = await this.requireCandidate(candidateId);

    if (candidate.status === CandidateStatus.REGISTERED) {
      throw new BadRequestException('Candidate is already registered');
    }

    if (
      candidate.duplicateReviewStatus !==
      DuplicateReviewStatus.POSSIBLE_DUPLICATE
    ) {
      throw new BadRequestException(
        'Candidate does not have a possible-duplicate review to clear',
      );
    }

    const updated = await this.prisma.caretakerCandidate.update({
      where: { id: candidateId },
      data: {
        duplicateReviewStatus:
          DuplicateReviewStatus.CONFIRMED_DIFFERENT_PERSON,
        duplicateOfCandidateId: null,
        duplicateOfCaretakerId: null,
        status: CandidateStatus.ENTERED,
      },
    });

    await this.audit(
      staffUserId,
      'CT_CANDIDATE_DUPLICATE_CLEARED',
      'CaretakerCandidate',
      candidateId,
      metadata,
      {
        duplicateReviewStatus: candidate.duplicateReviewStatus,
        duplicateOfCandidateId: candidate.duplicateOfCandidateId,
        duplicateOfCaretakerId: candidate.duplicateOfCaretakerId,
      },
      { duplicateReviewStatus: updated.duplicateReviewStatus },
      reason,
    );

    return {
      success: true,
      data: updated,
      readiness: await this.calculateReadiness(candidateId),
    };
  }

  async register(
    staffUserId: string,
    candidateId: string,
    dto: RegisterCandidateDto,
    metadata: RequestMetadata,
  ) {
    const candidate = await this.requireCandidate(candidateId);

    if (candidate.status === CandidateStatus.REGISTERED) {
      throw new BadRequestException('Candidate is already registered');
    }

    const readiness = await this.calculateReadiness(candidateId);
    if (!readiness.ready) {
      throw new BadRequestException({
        message: 'Candidate is not ready for registration',
        readiness,
      });
    }

    const email = (dto.email ?? candidate.email)?.trim().toLowerCase();
    if (!email) {
      throw new BadRequestException(
        'An email address is required for caretaker account activation',
      );
    }

    const duplicateUser = await this.prisma.user.findFirst({
      where: {
        OR: [{ phone: candidate.phone }, { email }],
        deletedAt: null,
      },
      select: { id: true, role: true },
    });

    if (duplicateUser) {
      throw new ConflictException(
        `A ${duplicateUser.role} account already exists with this phone or email`,
      );
    }

    const approvedServices =
      await this.prisma.candidateServiceEligibility.findMany({
        where: { candidateId },
      });

    if (approvedServices.length === 0) {
      throw new BadRequestException(
        'At least one approved service is required',
      );
    }

    const publicCode = await this.generatePublicCode();
    const activationCode = String(randomInt(100000, 1000000));
    const activationHash = await bcrypt.hash(activationCode, 10);
    const now = new Date();

    const result = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          phone: candidate.phone,
          email,
          firstName: candidate.firstName,
          lastName: candidate.lastName,
          dateOfBirth: candidate.dateOfBirth,
          role: Role.CARETAKER,
          status: UserStatus.ACTIVE,
          authProviders: [AuthProvider.EMAIL],
          emailVerified: false,
          phoneVerified: false,
        },
      });

      const caretaker = await tx.caretakerProfile.create({
        data: {
          userId: user.id,
          publicCode,
          interviewReference: candidate.interviewReference,
          gender: candidate.gender,
          nationality: dto.nationality?.trim(),
          residentialLocation: candidate.residentialLocation,
          emergencyContact: dto.emergencyContact?.trim(),
          emergencyPhone: dto.emergencyPhone?.trim(),
          nationalIdNumber: dto.nationalIdNumber?.trim(),
          tinNumber: dto.tinNumber?.trim(),
          educationLevel: dto.educationLevel ?? candidate.educationLevel,
          nursingBackground: dto.nursingBackground ?? false,
          yearsOfExperience: candidate.yearsOfExperience ?? 0,
          professionalBio: dto.professionalBio?.trim(),
          operationalStatus: CaretakerStatus.INCOMPLETE_ACTIVATION,
          availabilityStatus: AvailabilityStatus.OFFLINE,
          registeredById: staffUserId,
          registeredAt: now,
          internalNotes:
            dto.internalNotes?.trim() ?? candidate.internalNotes,
          services: {
            create: approvedServices.map((item) => ({
              serviceType: item.serviceType,
              approvedById: item.approvedById,
              approvedAt: item.approvedAt,
              notes: item.notes,
              active: true,
            })),
          },
          languages: dto.languages?.length
            ? {
                create: dto.languages.map((item) => ({
                  languageCode: item.languageCode.trim().toLowerCase(),
                  languageName: item.languageName.trim(),
                })),
              }
            : undefined,
        },
        include: {
          services: true,
          languages: true,
        },
      });

      await tx.companyAgreement.updateMany({
        where: {
          candidateId,
          status: {
            in: [
              CompanyAgreementStatus.VERIFIED,
              CompanyAgreementStatus.ACTIVE,
            ],
          },
        },
        data: {
          caretakerId: caretaker.id,
          status: CompanyAgreementStatus.ACTIVE,
        },
      });

      await tx.caretakerCandidate.update({
        where: { id: candidateId },
        data: {
          email,
          status: CandidateStatus.REGISTERED,
          registeredById: staffUserId,
          registeredAt: now,
          registrationReadyAt: candidate.registrationReadyAt ?? now,
          convertedCaretakerId: caretaker.id,
        },
      });

      const otp = await tx.oTP.create({
        data: {
          userId: user.id,
          destination: email,
          codeHash: activationHash,
          type: OTPType.CARETAKER_ACTIVATION,
          expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
          maxAttempts: 5,
          ipAddress: metadata.ipAddress,
          userAgent: metadata.userAgent,
        },
      });

      const actor = await tx.user.findUnique({
        where: { id: staffUserId },
        select: { role: true },
      });

      await tx.auditLog.create({
        data: {
          actorId: staffUserId,
          actorRole: actor?.role,
          action: 'CT_CANDIDATE_REGISTERED',
          entityType: 'CaretakerProfile',
          entityId: caretaker.id,
          ipAddress: metadata.ipAddress,
          userAgent: metadata.userAgent,
          afterValues: {
            candidateId,
            userId: user.id,
            publicCode,
            interviewReference: candidate.interviewReference,
            services: approvedServices.map((item) => item.serviceType),
          } as Prisma.InputJsonValue,
        },
      });

      return {
        candidateId,
        caretaker,
        services: caretaker.services,
        languages: caretaker.languages,
        activationId: otp.id,
      };
    });

    try {
      await this.mailer.sendActivation(email, activationCode, publicCode);
    } catch (error) {
      throw error;
    }

    return {
      success: true,
      message:
        'Caretaker registered. Activation instructions sent by email.',
      data: {
        candidateId: result.candidateId,
        caretakerId: result.caretaker.id,
        publicCode: result.caretaker.publicCode,
        activationId: result.activationId,
        operationalStatus: result.caretaker.operationalStatus,
        services: result.services,
        languages: result.languages,
      },
    };
  }

  async resendActivation(
    staffUserId: string,
    caretakerId: string,
    metadata: RequestMetadata,
  ) {
    const caretaker = await this.prisma.caretakerProfile.findUnique({
      where: { id: caretakerId },
      include: { user: true },
    });

    if (!caretaker) {
      throw new NotFoundException('Caretaker not found');
    }

    if (
      caretaker.operationalStatus !== CaretakerStatus.INCOMPLETE_ACTIVATION
    ) {
      throw new BadRequestException('Caretaker is already activated');
    }

    if (!caretaker.user.email) {
      throw new BadRequestException('Caretaker has no activation email');
    }

    await this.prisma.oTP.updateMany({
      where: {
        userId: caretaker.userId,
        type: OTPType.CARETAKER_ACTIVATION,
        consumedAt: null,
      },
      data: { consumedAt: new Date() },
    });

    const code = String(randomInt(100000, 1000000));
    const codeHash = await bcrypt.hash(code, 10);

    const otp = await this.prisma.oTP.create({
      data: {
        userId: caretaker.userId,
        destination: caretaker.user.email,
        codeHash,
        type: OTPType.CARETAKER_ACTIVATION,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        maxAttempts: 5,
        ipAddress: metadata.ipAddress,
        userAgent: metadata.userAgent,
      },
    });

    await this.mailer.sendActivation(
      caretaker.user.email,
      code,
      caretaker.publicCode,
    );

    await this.audit(
      staffUserId,
      'CT_ACTIVATION_RESENT',
      'CaretakerProfile',
      caretaker.id,
      metadata,
      undefined,
      { activationId: otp.id },
    );

    return {
      success: true,
      activationId: otp.id,
      expiresAt: otp.expiresAt,
    };
  }

  async activate(dto: ActivateCaretakerDto, metadata: RequestMetadata) {
    const otp = await this.prisma.oTP.findUnique({
      where: { id: dto.activationId },
    });

    if (
      !otp ||
      otp.type !== OTPType.CARETAKER_ACTIVATION ||
      !otp.userId ||
      otp.consumedAt
    ) {
      throw new UnauthorizedException('Invalid activation challenge');
    }

    const now = new Date();

    if (otp.expiresAt <= now) {
      await this.prisma.oTP.update({
        where: { id: otp.id },
        data: { consumedAt: now },
      });
      throw new UnauthorizedException('Activation code has expired');
    }

    if (otp.lockedUntil && otp.lockedUntil > now) {
      throw new UnauthorizedException('Activation challenge is locked');
    }

    if (otp.attempts >= otp.maxAttempts) {
      throw new UnauthorizedException(
        'Maximum activation attempts exceeded',
      );
    }

    const valid = await bcrypt.compare(dto.code, otp.codeHash);

    if (!valid) {
      const attempts = otp.attempts + 1;

      await this.prisma.oTP.update({
        where: { id: otp.id },
        data: {
          attempts,
          lockedUntil:
            attempts >= otp.maxAttempts
              ? new Date(now.getTime() + 30 * 60 * 1000)
              : null,
        },
      });

      throw new UnauthorizedException('Invalid activation code');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);

    const result = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: otp.userId! },
        include: { caretakerProfile: true },
      });

      if (
        !user ||
        user.role !== Role.CARETAKER ||
        !user.caretakerProfile
      ) {
        throw new UnauthorizedException('Caretaker account not found');
      }

      if (
        user.caretakerProfile.operationalStatus !==
        CaretakerStatus.INCOMPLETE_ACTIVATION
      ) {
        throw new BadRequestException(
          'Caretaker account is already activated',
        );
      }

      await tx.oTP.update({
        where: { id: otp.id },
        data: { consumedAt: now },
      });

      const updatedUser = await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          emailVerified: true,
          authProviders: [AuthProvider.EMAIL],
          loginAttempts: 0,
          lockedUntil: null,
        },
      });

      const caretaker = await tx.caretakerProfile.update({
        where: { id: user.caretakerProfile.id },
        data: {
          operationalStatus: CaretakerStatus.ACTIVE,
          availabilityStatus: AvailabilityStatus.OFFLINE,
          activatedAt: now,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          actorRole: Role.CARETAKER,
          action: 'CT_ACCOUNT_ACTIVATED',
          entityType: 'CaretakerProfile',
          entityId: caretaker.id,
          ipAddress: metadata.ipAddress,
          userAgent: metadata.userAgent,
          metadata: {
            publicCode: caretaker.publicCode,
          } as Prisma.InputJsonValue,
        },
      });

      return { user: updatedUser, caretaker };
    });

    return {
      success: true,
      message: 'Caretaker account activated. You can now sign in.',
      data: {
        caretakerId: result.caretaker.id,
        publicCode: result.caretaker.publicCode,
        operationalStatus: result.caretaker.operationalStatus,
      },
    };
  }

  private async calculateReadiness(candidateId: string) {
    const candidate = await this.prisma.caretakerCandidate.findUnique({
      where: { id: candidateId },
      include: {
        serviceEligibilities: true,
        agreements: {
          where: {
            status: {
              in: [
                CompanyAgreementStatus.VERIFIED,
                CompanyAgreementStatus.ACTIVE,
              ],
            },
          },
          select: { id: true, status: true },
        },
      },
    });

    if (!candidate) {
      throw new NotFoundException('Candidate not found');
    }

    const blockers: ReadinessBlocker[] = [];

    if (candidate.status === CandidateStatus.REGISTERED) {
      blockers.push({
        code: 'ALREADY_REGISTERED',
        message: 'Candidate is already registered.',
      });
    }

    if (
      candidate.interviewReference
        .trim()
        .toUpperCase()
        .startsWith('LEGACY-')
    ) {
      blockers.push({
        code: 'INTERVIEW_REFERENCE_REQUIRED',
        message:
          'Replace the legacy placeholder with the real interview reference.',
      });
    }

    if (!candidate.interviewAt) {
      blockers.push({
        code: 'INTERVIEW_DATE_REQUIRED',
        message: 'Interview date is required.',
      });
    }

    if (!candidate.email) {
      blockers.push({
        code: 'EMAIL_REQUIRED',
        message: 'A valid email is required for account activation.',
      });
    }

    if (
      candidate.duplicateReviewStatus !== DuplicateReviewStatus.CLEAR &&
      candidate.duplicateReviewStatus !==
        DuplicateReviewStatus.CONFIRMED_DIFFERENT_PERSON
    ) {
      blockers.push({
        code: 'DUPLICATE_REVIEW_REQUIRED',
        message:
          'Duplicate review must be cleared before registration.',
      });
    }

    if (candidate.serviceEligibilities.length === 0) {
      blockers.push({
        code: 'SERVICE_APPROVAL_REQUIRED',
        message: 'At least one Caretake-approved service is required.',
      });
    }

    if (candidate.agreements.length === 0) {
      blockers.push({
        code: 'AGREEMENT_NOT_VERIFIED',
        message:
          'A verified signed Caretake-caretaker agreement is required.',
      });
    }

    const totalChecks = 6;

    return {
      ready: blockers.length === 0,
      completed: totalChecks - blockers.length,
      required: totalChecks,
      blockers,
    };
  }

  private async requireCandidate(candidateId: string) {
    const candidate = await this.prisma.caretakerCandidate.findUnique({
      where: { id: candidateId },
    });

    if (!candidate) {
      throw new NotFoundException('Candidate not found');
    }

    return candidate;
  }

  private normalizePhone(value: string) {
    return value.trim().replace(/[\s()-]/g, '');
  }

  private async generatePublicCode(): Promise<string> {
    for (let attempt = 0; attempt < 20; attempt++) {
      const code = `CT-${randomInt(1000, 10000)}`;

      const exists = await this.prisma.caretakerProfile.findUnique({
        where: { publicCode: code },
        select: { id: true },
      });

      if (!exists) {
        return code;
      }
    }

    throw new ConflictException(
      'Unable to allocate a unique caretaker number; retry registration',
    );
  }

  private async audit(
    actorId: string,
    action: string,
    entityType: string,
    entityId: string,
    metadata: RequestMetadata,
    beforeValues?: unknown,
    afterValues?: unknown,
    reason?: string,
  ) {
    const actor = await this.prisma.user.findUnique({
      where: { id: actorId },
      select: { role: true },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId,
        actorRole: actor?.role,
        action,
        entityType,
        entityId,
        reason,
        ipAddress: metadata.ipAddress,
        userAgent: metadata.userAgent,
        beforeValues: beforeValues
          ? (beforeValues as Prisma.InputJsonValue)
          : undefined,
        afterValues: afterValues
          ? (afterValues as Prisma.InputJsonValue)
          : undefined,
      },
    });
  }
}
