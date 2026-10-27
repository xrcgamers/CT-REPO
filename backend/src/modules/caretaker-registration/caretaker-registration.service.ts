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
  CandidateRequirementScope,
  CandidateRequirementStatus,
  CandidateReviewStatus,
  ServiceType,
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
import { PrivateStorageService } from '../private-storage/private-storage.service';
import { ActivateCaretakerDto } from './dto/activate-caretaker.dto';
import {
  CompleteCaretakerProfilePhotoUploadDto,
  RequestCaretakerProfilePhotoUploadDto,
} from './dto/caretaker-profile-photo.dto';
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
    private readonly storage: PrivateStorageService,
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
          // Candidate v2 cutoff: every newly-created candidate enters the
          // v2 lifecycle. Duplicate state remains independent and is enforced
          // as a readiness blocker until Staff resolves it.
          status: CandidateStatus.DRAFT,
          duplicateReviewStatus: possibleDuplicate
            ? DuplicateReviewStatus.POSSIBLE_DUPLICATE
            : DuplicateReviewStatus.CLEAR,
          duplicateOfCandidateId: possibleDuplicate?.id,
          requestedServices: serviceTypes.length
            ? {
                create: serviceTypes.map((serviceType) => ({
                  serviceType,
                })),
              }
            : undefined,
        },
      });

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
            requestedServiceTypes: serviceTypes,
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
          requestedServices: { orderBy: { createdAt: 'asc' } },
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
        requestedServices: { orderBy: { createdAt: 'asc' } },
        reviewCycles: {
          orderBy: { cycleNumber: 'desc' },
          take: 1,
          include: {
            assessments: {
              include: { requirement: true },
              orderBy: { createdAt: 'asc' },
            },
            overrides: { orderBy: { grantedAt: 'desc' } },
          },
        },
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

    const requirementDefinitions =
      await this.prisma.candidateRequirementDefinition.findMany({
        where: { active: true },
        orderBy: [{ scope: 'asc' }, { sortOrder: 'asc' }, { code: 'asc' }],
      });

    const usesV2Readiness =
      candidate.requestedServices.length > 0 ||
      candidate.reviewCycles.length > 0 ||
      new Set<CandidateStatus>([
        CandidateStatus.DRAFT,
        CandidateStatus.IN_REVIEW,
        CandidateStatus.READY_FOR_DECISION,
        CandidateStatus.ACCEPTED,
        CandidateStatus.REJECTED,
      ]).has(candidate.status);

    return {
      success: true,
      data: candidate,
      readiness: await this.calculateReadiness(candidateId),
      v2Readiness: usesV2Readiness
        ? await this.calculateV2Readiness(candidateId)
        : null,
      requirementDefinitions,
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
        // Duplicate review is independent of the Candidate v2 lifecycle.
        // Preserve DRAFT/IN_REVIEW/etc. instead of forcing legacy ENTERED.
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


  async startV2Review(
    staffUserId: string,
    candidateId: string,
    metadata: RequestMetadata,
  ) {
    const candidate = await this.requireCandidate(candidateId);
    if (candidate.status === CandidateStatus.REGISTERED) {
      throw new BadRequestException('Registered candidates cannot start a new recruitment review');
    }

    const last = await this.prisma.candidateReviewCycle.findFirst({
      where: { candidateId },
      orderBy: { cycleNumber: 'desc' },
      select: { cycleNumber: true, status: true },
    });
    if (
      last &&
      last.status !== CandidateReviewStatus.REJECTED &&
      last.status !== CandidateReviewStatus.ACCEPTED
    ) {
      throw new BadRequestException('Candidate already has an open review cycle');
    }

    let cycle;
    try {
      cycle = await this.prisma.$transaction(async (tx) => {
        const created = await tx.candidateReviewCycle.create({
          data: {
            candidateId,
            cycleNumber: (last?.cycleNumber ?? 0) + 1,
            status: CandidateReviewStatus.IN_REVIEW,
            openedById: staffUserId,
          },
        });
        await tx.caretakerCandidate.update({
          where: { id: candidateId },
          data: { status: CandidateStatus.IN_REVIEW },
        });
        return created;
      });
    } catch (error) {
      // Another request may have created the same next cycle after our
      // initial read. Translate that race into the existing domain behavior
      // instead of leaking a raw Prisma uniqueness error.
      const current = await this.prisma.candidateReviewCycle.findFirst({
        where: { candidateId },
        orderBy: { cycleNumber: 'desc' },
        select: { status: true },
      });
      if (
        current &&
        current.status !== CandidateReviewStatus.REJECTED &&
        current.status !== CandidateReviewStatus.ACCEPTED
      ) {
        throw new BadRequestException('Candidate already has an open review cycle');
      }
      throw error;
    }

    await this.audit(staffUserId, 'CT_CANDIDATE_REVIEW_STARTED', 'CaretakerCandidate',
      candidateId, metadata, undefined, { reviewCycleId: cycle.id, cycleNumber: cycle.cycleNumber });
    return { success: true, data: cycle, readiness: await this.calculateV2Readiness(candidateId) };
  }

  async setV2Requirement(
    staffUserId: string,
    candidateId: string,
    requirementCode: string,
    input: {
      status: CandidateRequirementStatus;
      serviceType?: ServiceType;
      reference?: string;
      notes?: string;
    },
    metadata: RequestMetadata,
  ) {
    await this.requireCandidate(candidateId);
    const cycle = await this.requireOpenV2Cycle(candidateId);
    const definition = await this.prisma.candidateRequirementDefinition.findUnique({
      where: { code: requirementCode.trim().toUpperCase() },
    });
    if (!definition || !definition.active) throw new NotFoundException('Active requirement definition not found');

    if (definition.scope === CandidateRequirementScope.CORE && input.serviceType) {
      throw new BadRequestException('Core requirements cannot have a service type');
    }
    if (definition.scope === CandidateRequirementScope.SERVICE && !input.serviceType) {
      throw new BadRequestException('Service requirements require a service type');
    }
    if (definition.nonOverridable && input.status === CandidateRequirementStatus.NOT_APPLICABLE) {
      throw new BadRequestException('A non-overridable requirement must explicitly pass');
    }

    if (definition.scope === CandidateRequirementScope.SERVICE) {
      const requestedService = await this.prisma.candidateRequestedService.findUnique({
        where: {
          candidateId_serviceType: {
            candidateId,
            serviceType: input.serviceType!,
          },
        },
        select: { id: true },
      });
      if (!requestedService) {
        throw new BadRequestException(
          'This service is not part of the candidate requested service review scope',
        );
      }
    }

    const existing = await this.prisma.candidateRequirementAssessment.findFirst({
      where: {
        reviewCycleId: cycle.id,
        requirementId: definition.id,
        serviceType: input.serviceType ?? null,
      },
    });
    const data = {
      status: input.status,
      reference: input.reference?.trim() || null,
      notes: input.notes?.trim() || null,
      assessedById: staffUserId,
      assessedAt: new Date(),
    };

    let assessment;
    if (existing) {
      assessment = await this.prisma.candidateRequirementAssessment.update({
        where: { id: existing.id },
        data,
      });
    } else {
      try {
        assessment = await this.prisma.candidateRequirementAssessment.create({
          data: {
            candidateId,
            reviewCycleId: cycle.id,
            requirementId: definition.id,
            serviceType: input.serviceType,
            ...data,
          },
        });
      } catch (error) {
        // A concurrent request may have inserted the same logical assessment
        // after our read. Re-read and update that row instead of surfacing a
        // raw unique-constraint error.
        const concurrent = await this.prisma.candidateRequirementAssessment.findFirst({
          where: {
            reviewCycleId: cycle.id,
            requirementId: definition.id,
            serviceType: input.serviceType ?? null,
          },
        });
        if (!concurrent) throw error;
        assessment = await this.prisma.candidateRequirementAssessment.update({
          where: { id: concurrent.id },
          data,
        });
      }
    }

    await this.audit(staffUserId, 'CT_CANDIDATE_REQUIREMENT_ASSESSED',
      'CandidateRequirementAssessment', assessment.id, metadata, existing,
      { requirementCode: definition.code, serviceType: input.serviceType ?? null, ...data });

    const readiness = await this.calculateV2Readiness(candidateId);
    await this.syncV2ReadinessStatus(candidateId, cycle.id, readiness.ready);
    return { success: true, data: assessment, readiness };
  }

  async getV2Readiness(candidateId: string) {
    await this.requireCandidate(candidateId);
    return { success: true, data: await this.calculateV2Readiness(candidateId) };
  }

  async grantV2Override(
    staffUserId: string,
    candidateId: string,
    input: { serviceType: ServiceType; requirementCode?: string; reason: string; expiresAt?: string },
    metadata: RequestMetadata,
  ) {
    await this.requireCandidate(candidateId);
    const cycle = await this.requireOpenV2Cycle(candidateId);
    if (!input.reason?.trim()) throw new BadRequestException('Override reason is required');

    let requirementId: string | undefined;
    if (input.requirementCode) {
      const definition = await this.prisma.candidateRequirementDefinition.findUnique({
        where: { code: input.requirementCode.trim().toUpperCase() },
      });
      if (!definition || !definition.active) throw new NotFoundException('Active requirement definition not found');
      if (definition.nonOverridable) {
        throw new BadRequestException(definition.label + ' is a non-overridable CareTake safety gate');
      }
      if (definition.scope !== CandidateRequirementScope.SERVICE) {
        throw new BadRequestException('MVP1 overrides are service-specific requirements only');
      }
      requirementId = definition.id;
    }

    const expiresAt = input.expiresAt ? new Date(input.expiresAt) : undefined;
    if (expiresAt && Number.isNaN(expiresAt.getTime())) throw new BadRequestException('Invalid override expiry date');

    const override = await this.prisma.candidateEligibilityOverride.create({
      data: {
        candidateId,
        reviewCycleId: cycle.id,
        serviceType: input.serviceType,
        requirementId,
        reason: input.reason.trim(),
        grantedById: staffUserId,
        expiresAt,
      },
    });
    await this.audit(staffUserId, 'CT_CANDIDATE_ELIGIBILITY_OVERRIDE_GRANTED',
      'CandidateEligibilityOverride', override.id, metadata, undefined, override, input.reason.trim());

    const readiness = await this.calculateV2Readiness(candidateId);
    await this.syncV2ReadinessStatus(candidateId, cycle.id, readiness.ready);
    return { success: true, data: override, readiness };
  }

  async revokeV2Override(
    staffUserId: string,
    candidateId: string,
    overrideId: string,
    reason: string,
    metadata: RequestMetadata,
  ) {
    await this.requireCandidate(candidateId);
    if (!reason?.trim()) throw new BadRequestException('Revocation reason is required');
    const existing = await this.prisma.candidateEligibilityOverride.findFirst({
      where: { id: overrideId, candidateId, revokedAt: null },
    });
    if (!existing) throw new NotFoundException('Active override not found');
    const updated = await this.prisma.candidateEligibilityOverride.update({
      where: { id: overrideId },
      data: { revokedAt: new Date(), revokedById: staffUserId, revocationReason: reason.trim() },
    });
    await this.audit(staffUserId, 'CT_CANDIDATE_ELIGIBILITY_OVERRIDE_REVOKED',
      'CandidateEligibilityOverride', overrideId, metadata, existing, updated, reason.trim());
    const readiness = await this.calculateV2Readiness(candidateId);
    await this.syncV2ReadinessStatus(candidateId, existing.reviewCycleId, readiness.ready);
    return { success: true, data: updated, readiness };
  }

  async rejectV2Candidate(
    staffUserId: string,
    candidateId: string,
    reason: string,
    metadata: RequestMetadata,
  ) {
    if (!reason?.trim()) throw new BadRequestException('Rejection reason is required');
    await this.requireCandidate(candidateId);
    const cycle = await this.requireOpenV2Cycle(candidateId);
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.candidateReviewCycle.update({
        where: { id: cycle.id },
        data: { status: CandidateReviewStatus.REJECTED, decidedById: staffUserId, decidedAt: now, decisionNote: reason.trim() },
      }),
      this.prisma.caretakerCandidate.update({
        where: { id: candidateId },
        data: { status: CandidateStatus.REJECTED },
      }),
    ]);
    await this.audit(staffUserId, 'CT_CANDIDATE_REJECTED', 'CaretakerCandidate',
      candidateId, metadata, undefined, { reviewCycleId: cycle.id }, reason.trim());
    return { success: true, message: 'Candidate rejected. Review history has been preserved.' };
  }

  async reopenV2Candidate(
    staffUserId: string,
    candidateId: string,
    metadata: RequestMetadata,
  ) {
    const candidate = await this.requireCandidate(candidateId);
    if (candidate.status !== CandidateStatus.REJECTED) {
      throw new BadRequestException('Only a rejected candidate can be reopened');
    }
    return this.startV2Review(staffUserId, candidateId, metadata);
  }

  async acceptV2Candidate(
    staffUserId: string,
    candidateId: string,
    dto: RegisterCandidateDto,
    metadata: RequestMetadata,
  ) {
    const readiness = await this.calculateV2Readiness(candidateId);
    if (!readiness.ready || !readiness.reviewCycleId) {
      throw new BadRequestException({
        message: 'Candidate is not ready for acceptance',
        readiness,
      });
    }

    const usableServices = readiness.services.filter(
      (item) => item.status === 'ELIGIBLE' || item.status === 'OVERRIDDEN',
    );
    if (!usableServices.length) {
      throw new BadRequestException('At least one eligible service is required');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.candidateServiceEligibility.deleteMany({ where: { candidateId } });
      await tx.candidateServiceEligibility.createMany({
        data: usableServices.map((item) => ({
          candidateId,
          serviceType: item.serviceType,
          approvedById: staffUserId,
          notes: item.status === 'OVERRIDDEN' ? 'Candidate v2 eligibility override applied' : 'Candidate v2 eligibility rule passed',
        })),
      });
    });

    return this.register(staffUserId, candidateId, dto, metadata);
  }

  async bulkAcceptV2Candidates(
    staffUserId: string,
    candidateIds: string[],
    metadata: RequestMetadata,
  ) {
    const uniqueIds = [...new Set(candidateIds)];
    if (!uniqueIds.length) throw new BadRequestException('At least one candidate is required');
    if (uniqueIds.length > 100) throw new BadRequestException('Bulk acceptance is limited to 100 candidates at a time');

    const results: Array<{ candidateId: string; success: boolean; data?: unknown; error?: string }> = [];
    for (const candidateId of uniqueIds) {
      try {
        const result = await this.acceptV2Candidate(
          staffUserId,
          candidateId,
          {} as RegisterCandidateDto,
          metadata,
        );
        results.push({ candidateId, success: true, data: result.data });
      } catch (error) {
        results.push({
          candidateId,
          success: false,
          error: error instanceof Error ? error.message : 'Candidate acceptance failed',
        });
      }
    }
    return {
      success: true,
      data: {
        requested: uniqueIds.length,
        accepted: results.filter((item) => item.success).length,
        failed: results.filter((item) => !item.success).length,
        results,
      },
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

    const usesV2Readiness =
      candidate.status === CandidateStatus.IN_REVIEW ||
      candidate.status === CandidateStatus.READY_FOR_DECISION ||
      candidate.status === CandidateStatus.ACCEPTED ||
      candidate.status === CandidateStatus.REJECTED;
    const readiness = usesV2Readiness
      ? await this.calculateV2Readiness(candidateId)
      : await this.calculateReadiness(candidateId);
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

      if (usesV2Readiness && 'reviewCycleId' in readiness && readiness.reviewCycleId) {
        await tx.candidateReviewCycle.update({
          where: { id: readiness.reviewCycleId },
          data: {
            status: CandidateReviewStatus.ACCEPTED,
            decidedById: staffUserId,
            decidedAt: now,
            decisionNote: 'Accepted and registered through Candidate v2',
          },
        });
      }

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

    /*
     * Staff must add the mandatory caretaker profile photo
     * before an activation code is delivered.
     *
     * The already-created challenge remains internal and will
     * be invalidated by resendActivation once the photo exists.
     */
    return {
      success: true,
      message:
        'Caretaker registered. Add the required profile photo, then send activation instructions.',
      data: {
        candidateId: result.candidateId,
        caretakerId: result.caretaker.id,
        publicCode: result.caretaker.publicCode,
        activationId: result.activationId,
        activationDelivery:
          'BLOCKED_PHOTO_REQUIRED' as const,
        operationalStatus:
          result.caretaker.operationalStatus,
        profilePhotoRequired:
          true,
        services:
          result.services,
        languages:
          result.languages,
      },
    };
  }

  private readonly caretakerProfilePhotoNamespace =
    'caretaker-profile-photos';

  private readonly caretakerProfilePhotoMimeTypes =
    new Set([
      'image/jpeg',
      'image/png',
      'image/webp',
    ]);

  private validateCaretakerProfilePhoto(
    input: {
      mimeType: string;
      fileSize: number;
    },
  ) {
    const mimeType =
      input.mimeType
        .trim()
        .toLowerCase();

    if (
      !this.caretakerProfilePhotoMimeTypes.has(
        mimeType,
      )
    ) {
      throw new BadRequestException(
        'Caretaker profile photo must be JPEG, PNG or WEBP.',
      );
    }

    if (
      input.fileSize <= 0 ||
      input.fileSize >
        5 * 1024 * 1024
    ) {
      throw new BadRequestException(
        'Caretaker profile photo must be 5 MB or smaller.',
      );
    }

    return mimeType;
  }

  private async requireCaretakerForPhoto(
    caretakerId: string,
  ) {
    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          id: caretakerId,
        },
        include: {
          user: true,
        },
      });

    if (!caretaker) {
      throw new NotFoundException(
        'Caretaker not found',
      );
    }

    return caretaker;
  }

  async requestProfilePhotoUpload(
    staffUserId: string,
    caretakerId: string,
    dto: RequestCaretakerProfilePhotoUploadDto,
    metadata: RequestMetadata,
  ) {
    const caretaker =
      await this.requireCaretakerForPhoto(
        caretakerId,
      );

    const mimeType =
      this.validateCaretakerProfilePhoto(
        dto,
      );

    const storageKey =
      this.storage.createStorageKey(
        this.caretakerProfilePhotoNamespace,
        caretaker.userId,
        mimeType,
      );

    await this.audit(
      staffUserId,
      'CT_PROFILE_PHOTO_UPLOAD_REQUESTED',
      'CaretakerProfile',
      caretaker.id,
      metadata,
      undefined,
      {
        mimeType,
        fileSize:
          dto.fileSize,
      },
    );

    return {
      success: true,
      data:
        await this.storage.createUploadUrl(
          storageKey,
          mimeType,
        ),
    };
  }

  async completeProfilePhotoUpload(
    staffUserId: string,
    caretakerId: string,
    dto: CompleteCaretakerProfilePhotoUploadDto,
    metadata: RequestMetadata,
  ) {
    const caretaker =
      await this.requireCaretakerForPhoto(
        caretakerId,
      );

    const mimeType =
      this.validateCaretakerProfilePhoto(
        dto,
      );

    this.storage.assertNamespace(
      dto.storageKey,
      this.caretakerProfilePhotoNamespace,
      caretaker.userId,
    );

    await this.storage.verifyUploadedObject(
      dto.storageKey,
      mimeType,
      dto.fileSize,
    );

    const previous =
      caretaker.user.profilePhoto;

    await this.prisma.$transaction(
      async (tx) => {
        await tx.user.update({
          where: {
            id:
              caretaker.userId,
          },
          data: {
            profilePhoto:
              dto.storageKey,
          },
        });

        const actor =
          await tx.user.findUnique({
            where: {
              id:
                staffUserId,
            },
            select: {
              role: true,
            },
          });

        await tx.auditLog.create({
          data: {
            actorId:
              staffUserId,
            actorRole:
              actor?.role,
            action:
              previous
                ? 'CT_PROFILE_PHOTO_CHANGED'
                : 'CT_PROFILE_PHOTO_ADDED',
            entityType:
              'CaretakerProfile',
            entityId:
              caretaker.id,
            ipAddress:
              metadata.ipAddress,
            userAgent:
              metadata.userAgent,
            beforeValues: {
              profilePhotoSet:
                Boolean(
                  previous,
                ),
            } as Prisma.InputJsonValue,
            afterValues: {
              profilePhotoSet:
                true,
              mimeType,
              fileSize:
                dto.fileSize,
            } as Prisma.InputJsonValue,
          },
        });
      },
    );

    const signed =
      await this.storage.createDownloadUrl(
        dto.storageKey,
      );

    return {
      success: true,
      message:
        previous
          ? 'Caretaker profile photo changed.'
          : 'Caretaker profile photo added.',
      data: {
        profilePhoto:
          dto.storageKey,
        profilePhotoUrl:
          signed.downloadUrl,
        activationReady:
          caretaker.operationalStatus ===
          CaretakerStatus.INCOMPLETE_ACTIVATION,
      },
    };
  }

  async getProfilePhoto(
    caretakerId: string,
  ) {
    const caretaker =
      await this.requireCaretakerForPhoto(
        caretakerId,
      );

    const profilePhoto =
      caretaker.user.profilePhoto;

    if (!profilePhoto) {
      return {
        success: true,
        data: {
          profilePhoto:
            null,
          profilePhotoUrl:
            null,
          requiredBeforeActivation:
            caretaker.operationalStatus ===
            CaretakerStatus.INCOMPLETE_ACTIVATION,
        },
      };
    }

    if (
      /^https?:\/\//i.test(
        profilePhoto,
      )
    ) {
      return {
        success: true,
        data: {
          profilePhoto,
          profilePhotoUrl:
            profilePhoto,
          requiredBeforeActivation:
            false,
        },
      };
    }

    this.storage.assertNamespace(
      profilePhoto,
      this.caretakerProfilePhotoNamespace,
      caretaker.userId,
    );

    const signed =
      await this.storage.createDownloadUrl(
        profilePhoto,
      );

    return {
      success: true,
      data: {
        profilePhoto,
        profilePhotoUrl:
          signed.downloadUrl,
        requiredBeforeActivation:
          false,
      },
    };
  }

  async removeProfilePhoto(
    staffUserId: string,
    caretakerId: string,
    metadata: RequestMetadata,
  ) {
    const caretaker =
      await this.requireCaretakerForPhoto(
        caretakerId,
      );

    if (
      !caretaker.user.profilePhoto
    ) {
      return {
        success: true,
        message:
          'Caretaker profile photo is already empty.',
      };
    }

    await this.prisma.$transaction(
      async (tx) => {
        await tx.user.update({
          where: {
            id:
              caretaker.userId,
          },
          data: {
            profilePhoto:
              null,
          },
        });

        const actor =
          await tx.user.findUnique({
            where: {
              id:
                staffUserId,
            },
            select: {
              role: true,
            },
          });

        await tx.auditLog.create({
          data: {
            actorId:
              staffUserId,
            actorRole:
              actor?.role,
            action:
              'CT_PROFILE_PHOTO_REMOVED',
            entityType:
              'CaretakerProfile',
            entityId:
              caretaker.id,
            ipAddress:
              metadata.ipAddress,
            userAgent:
              metadata.userAgent,
            beforeValues: {
              profilePhotoSet:
                true,
            } as Prisma.InputJsonValue,
            afterValues: {
              profilePhotoSet:
                false,
            } as Prisma.InputJsonValue,
            metadata: {
              operationalStatus:
                caretaker.operationalStatus,
              existingActiveCaretakerNotDeactivated:
                caretaker.operationalStatus ===
                CaretakerStatus.ACTIVE,
            } as Prisma.InputJsonValue,
          },
        });
      },
    );

    /*
     * Deliberately do NOT alter operationalStatus here.
     *
     * Existing ACTIVE caretakers are not retroactively
     * deactivated. If an INCOMPLETE_ACTIVATION caretaker
     * loses the photo, resend/activate guards below block
     * activation until Staff adds a replacement.
     */

    return {
      success: true,
      message:
        caretaker.operationalStatus ===
        CaretakerStatus.ACTIVE
          ? 'Profile photo removed. The already-active caretaker remains active.'
          : 'Profile photo removed. A photo is required before activation.',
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

    if (
      !caretaker.user.profilePhoto
    ) {
      throw new BadRequestException({
        code:
          'CARETAKER_PROFILE_PHOTO_REQUIRED_FOR_ACTIVATION',

        message:
          'Add the caretaker profile photo before sending activation instructions.',
      });
    }

    if (!caretaker.user.email) {
      throw new BadRequestException('Caretaker has no activation email');
    }

    if (!caretaker.user.profilePhoto) {
      throw new BadRequestException(
        'Add the required caretaker profile photo before sending activation instructions.',
      );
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
    let otp =
      dto.activationId
        ? await this.prisma.oTP.findUnique({
            where: {
              id:
                dto.activationId,
            },
          })
        : null;

    if (
      !otp &&
      dto.publicCode
    ) {
      const caretaker =
        await this.prisma.caretakerProfile.findUnique({
          where: {
            publicCode:
              dto.publicCode
                .trim()
                .toUpperCase(),
          },
          select: {
            userId:
              true,
          },
        });

      if (caretaker) {
        otp =
          await this.prisma.oTP.findFirst({
            where: {
              userId:
                caretaker.userId,
              type:
                OTPType.CARETAKER_ACTIVATION,
              consumedAt:
                null,
            },
            orderBy: {
              createdAt:
                'desc',
            },
          });
      }
    }

    if (
      !dto.activationId &&
      !dto.publicCode
    ) {
      throw new BadRequestException(
        'Caretaker code is required.',
      );
    }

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


  private async requireOpenV2Cycle(candidateId: string) {
    const cycle = await this.prisma.candidateReviewCycle.findFirst({
      where: {
        candidateId,
        status: { in: [CandidateReviewStatus.DRAFT, CandidateReviewStatus.IN_REVIEW, CandidateReviewStatus.READY_FOR_DECISION] },
      },
      orderBy: { cycleNumber: 'desc' },
    });
    if (!cycle) throw new BadRequestException('Candidate does not have an open review cycle');
    return cycle;
  }

  private async calculateV2Readiness(candidateId: string) {
    const candidate = await this.prisma.caretakerCandidate.findUnique({
      where: { id: candidateId },
      include: {
        requestedServices: {
          select: { serviceType: true },
          orderBy: { createdAt: 'asc' },
        },
        reviewCycles: {
          orderBy: { cycleNumber: 'desc' },
          take: 1,
          include: {
            assessments: { include: { requirement: true } },
            overrides: true,
          },
        },
      },
    });
    if (!candidate) throw new NotFoundException('Candidate not found');
    const cycle = candidate.reviewCycles[0];
    if (!cycle) {
      return { ready: false, reviewCycleId: null, blockers: [{ code: 'REVIEW_REQUIRED', message: 'Start a candidate review cycle.' }], services: [] };
    }

    const now = new Date();
    const activeOverrides = cycle.overrides.filter((o) => !o.revokedAt && (!o.expiresAt || o.expiresAt > now));
    const blockers: Array<{ code: string; message: string }> = [];

    if (!candidate.email) blockers.push({ code: 'EMAIL_REQUIRED', message: 'A valid email is required for account activation.' });
    if (candidate.duplicateReviewStatus !== DuplicateReviewStatus.CLEAR &&
        candidate.duplicateReviewStatus !== DuplicateReviewStatus.CONFIRMED_DIFFERENT_PERSON) {
      blockers.push({ code: 'DUPLICATE_REVIEW_REQUIRED', message: 'Duplicate review must be cleared before acceptance.' });
    }

    const coreDefinitions = await this.prisma.candidateRequirementDefinition.findMany({
      where: { active: true, scope: CandidateRequirementScope.CORE },
      orderBy: { sortOrder: 'asc' },
    });
    for (const definition of coreDefinitions) {
      const assessment = cycle.assessments.find((a) => a.requirementId === definition.id && !a.serviceType);
      const satisfied = assessment?.status === CandidateRequirementStatus.PASSED ||
        (!definition.nonOverridable && assessment?.status === CandidateRequirementStatus.NOT_APPLICABLE);
      if (!satisfied) {
        blockers.push({
          code: 'REQUIREMENT_' + definition.code,
          message: definition.label + ' must be completed' + (definition.nonOverridable ? ' and passed; it cannot be overridden' : '') + '.',
        });
      }
    }

    // Candidate v2 requested services are the authoritative review scope.
    // Assessments determine eligibility within that scope; they do not create
    // additional service scope implicitly.
    const serviceTypes = candidate.requestedServices.map((row) => row.serviceType);

    const serviceRequirement = (serviceType: ServiceType, code: string) =>
      cycle.assessments.find((a) => a.serviceType === serviceType && a.requirement.code === code);

    const requirementPass = (serviceType: ServiceType, code: string) => {
      const assessment = serviceRequirement(serviceType, code);
      if (assessment?.status === CandidateRequirementStatus.PASSED) {
        return { passed: true, overridden: false, status: assessment.status };
      }
      const overridden = !!assessment && activeOverrides.some((o) =>
        o.serviceType === serviceType &&
        (!o.requirementId || o.requirementId === assessment.requirementId));
      return {
        passed: overridden,
        overridden,
        status: assessment?.status ?? CandidateRequirementStatus.PENDING,
      };
    };

    const services = serviceTypes.map((serviceType) => {
      const qualification = requirementPass(serviceType, 'PROFESSIONAL_QUALIFICATION');
      const experience = requirementPass(serviceType, 'RELEVANT_EXPERIENCE');
      let eligible = false;
      const blockers: Array<{ requirementCode: string; status: CandidateRequirementStatus }> = [];
      let usedOverride = false;

      if (serviceType === ServiceType.BABY_CARE || serviceType === ServiceType.ELDERLY_CARE) {
        eligible = qualification.passed || experience.passed;
        usedOverride = eligible && (qualification.overridden || experience.overridden);
        if (!eligible) {
          blockers.push(
            { requirementCode: 'PROFESSIONAL_QUALIFICATION', status: qualification.status },
            { requirementCode: 'RELEVANT_EXPERIENCE', status: experience.status },
          );
        }
      } else if (serviceType === ServiceType.SPECIAL_NEEDS_CARE) {
        eligible = qualification.passed && experience.passed;
        usedOverride = eligible && (qualification.overridden || experience.overridden);
        if (!qualification.passed) blockers.push({ requirementCode: 'PROFESSIONAL_QUALIFICATION', status: qualification.status });
        if (!experience.passed) blockers.push({ requirementCode: 'RELEVANT_EXPERIENCE', status: experience.status });
      } else if (serviceType === ServiceType.HOME_CARE) {
        eligible = experience.passed;
        usedOverride = eligible && experience.overridden;
        if (!experience.passed) blockers.push({ requirementCode: 'RELEVANT_EXPERIENCE', status: experience.status });
      }

      return {
        serviceType,
        status: eligible ? (usedOverride ? 'OVERRIDDEN' : 'ELIGIBLE') : 'BLOCKED',
        blockers,
      };
    });

    const usableServices = services.filter((s) => s.status === 'ELIGIBLE' || s.status === 'OVERRIDDEN');
    if (!serviceTypes.length) {
      blockers.push({
        code: 'REQUESTED_SERVICES_REQUIRED',
        message: 'At least one requested service must be selected for this candidate.',
      });
    } else if (!usableServices.length) {
      blockers.push({ code: 'SERVICE_ELIGIBILITY_REQUIRED', message: 'At least one service must satisfy its service-specific requirements.' });
    }
    return { ready: blockers.length === 0, reviewCycleId: cycle.id, cycleNumber: cycle.cycleNumber, blockers, services };
  }

  private async syncV2ReadinessStatus(candidateId: string, reviewCycleId: string, ready: boolean) {
    const reviewStatus = ready ? CandidateReviewStatus.READY_FOR_DECISION : CandidateReviewStatus.IN_REVIEW;
    const candidateStatus = ready ? CandidateStatus.READY_FOR_DECISION : CandidateStatus.IN_REVIEW;
    await this.prisma.$transaction([
      this.prisma.candidateReviewCycle.update({ where: { id: reviewCycleId }, data: { status: reviewStatus } }),
      this.prisma.caretakerCandidate.update({ where: { id: candidateId }, data: { status: candidateStatus, registrationReadyAt: ready ? new Date() : null } }),
    ]);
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

