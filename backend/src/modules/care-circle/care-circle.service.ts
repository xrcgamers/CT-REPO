import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CareCircleInvitationStatus,
  Role,
  UserStatus,
} from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';
import { CareCircleNotificationService } from './care-circle-notification.service';
import { CareCircleAuthorizationService } from './care-circle-authorization.service';
import { CreateCareCircleInvitationDto } from './dto/create-care-circle-invitation.dto';

const INVITE_TTL_MS =
  7 * 24 * 60 * 60 * 1000;

@Injectable()
export class CareCircleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: CareCircleNotificationService,
    private readonly authorization:
      CareCircleAuthorizationService,
  ) {}

  async listAccessibleRecipients(
    userId: string,
  ) {
    const data =
      await this.prisma.careRecipient.findMany({
        where: {
          deletedAt: null,
          isActive: true,
          ...this.authorization
            .recipientAccessWhere(userId),
        },
        orderBy: [
          { firstName: 'asc' },
          { createdAt: 'asc' },
        ],
      });

    return {
      success: true,
      data,
    };
  }

  async listMyInvitations(userId: string) {
    const user =
      await this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          phone: true,
          emailVerified: true,
          phoneVerified: true,
        },
      });

    if (!user) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'We could not find your account.',
      });
    }

    await this.expireOldInvitations();

    const data =
      await this.prisma
        .careCircleInvitation.findMany({
          where: {
            status:
              CareCircleInvitationStatus.PENDING,
            expiresAt: {
              gt: new Date(),
            },
            OR: this.identityFilters(user),
          },
          orderBy: {
            createdAt: 'desc',
          },
          select: {
            id: true,
            status: true,
            createdAt: true,
            expiresAt: true,
            careRecipient: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
              },
            },
            invitedByUser: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                profilePhoto: true,
              },
            },
          },
        });

    return {
      success: true,
      data,
    };
  }

  async getCircle(
    userId: string,
    careRecipientId: string,
  ) {
    await this.authorization
      .requireRecipientAccess(
        userId,
        careRecipientId,
      );

    await this.expireOldInvitations(
      careRecipientId,
    );

    const recipient =
      await this.prisma.careRecipient.findUnique({
        where: { id: careRecipientId },
        select: {
          id: true,
          clientId: true,
          firstName: true,
          lastName: true,
          client: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              profilePhoto: true,
            },
          },
          careCircleMemberships: {
            where: {
              revokedAt: null,
            },
            orderBy: {
              acceptedAt: 'asc',
            },
            select: {
              id: true,
              acceptedAt: true,
              memberUser: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  profilePhoto: true,
                },
              },
            },
          },
          careCircleInvitations: {
            where: {
              status:
                CareCircleInvitationStatus.PENDING,
              expiresAt: {
                gt: new Date(),
              },
            },
            orderBy: {
              createdAt: 'desc',
            },
            select: {
              id: true,
              inviteeEmail: true,
              inviteePhone: true,
              status: true,
              createdAt: true,
              expiresAt: true,
              invitedUser: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  profilePhoto: true,
                },
              },
            },
          },
        },
      });

    if (!recipient) {
      throw new NotFoundException({
        code: 'CARE_RECIPIENT_NOT_FOUND',
        message: 'We could not find this care recipient.',
      });
    }

    return {
      success: true,
      data: {
        recipient: {
          id: recipient.id,
          firstName: recipient.firstName,
          lastName: recipient.lastName,
        },
        members: [
          {
            membershipId: null,
            isOriginalClient: true,
            acceptedAt: null,
            user: recipient.client,
          },
          ...recipient.careCircleMemberships.map(
            (membership) => ({
              membershipId: membership.id,
              isOriginalClient: false,
              acceptedAt:
                membership.acceptedAt,
              user: membership.memberUser,
            }),
          ),
        ],
        pendingInvitations:
          recipient.careCircleInvitations,
      },
    };
  }

  async invite(
    userId: string,
    careRecipientId: string,
    dto: CreateCareCircleInvitationDto,
  ) {
    await this.authorization
      .requireRecipientAccess(
        userId,
        careRecipientId,
      );

    const email =
      dto.inviteeEmail
        ?.trim()
        .toLowerCase() ?? null;

    const phone =
      dto.inviteePhone
        ? this.normalizeUgandaPhone(
            dto.inviteePhone,
          )
        : null;

    if (!email && !phone) {
      throw new BadRequestException({
        code: 'CARE_CIRCLE_INVITEE_REQUIRED',
        message:
          'Enter the family member phone number or email address.',
      });
    }

    const targetUser =
      await this.prisma.user.findFirst({
        where: {
          role: Role.CLIENT,
          status: UserStatus.ACTIVE,
          deletedAt: null,
          OR: [
            ...(email
              ? [{ email }]
              : []),
            ...(phone
              ? [{ phone }]
              : []),
          ],
        },
        select: {
          id: true,
          email: true,
          phone: true,
          firstName: true,
          lastName: true,
        },
      });

    if (targetUser?.id === userId) {
      throw new BadRequestException({
        code: 'CARE_CIRCLE_SELF_INVITE',
        message:
          'You already have access to this care recipient.',
      });
    }

    if (targetUser) {
      const member =
        await this.prisma
          .careCircleMembership.findFirst({
            where: {
              careRecipientId,
              memberUserId: targetUser.id,
              revokedAt: null,
            },
            select: { id: true },
          });

      if (member) {
        throw new ConflictException({
          code: 'CARE_CIRCLE_ALREADY_MEMBER',
          message:
            'This person is already in the Care Circle.',
        });
      }
    }

    await this.expireOldInvitations(
      careRecipientId,
    );

    const duplicate =
      await this.prisma
        .careCircleInvitation.findFirst({
          where: {
            careRecipientId,
            status:
              CareCircleInvitationStatus.PENDING,
            expiresAt: {
              gt: new Date(),
            },
            OR: [
              ...(targetUser
                ? [
                    {
                      invitedUserId:
                        targetUser.id,
                    },
                  ]
                : []),
              ...(email
                ? [
                    {
                      inviteeEmail: email,
                    },
                  ]
                : []),
              ...(phone
                ? [
                    {
                      inviteePhone: phone,
                    },
                  ]
                : []),
            ],
          },
          select: { id: true },
        });

    if (duplicate) {
      throw new ConflictException({
        code: 'CARE_CIRCLE_INVITE_EXISTS',
        message:
          'An active invitation already exists for this person.',
      });
    }

    const invitation =
      await this.prisma
        .careCircleInvitation.create({
          data: {
            careRecipientId,
            invitedByUserId: userId,
            invitedUserId:
              targetUser?.id ?? null,
            inviteeEmail: email,
            inviteePhone: phone,
            status:
              CareCircleInvitationStatus.PENDING,
            expiresAt: new Date(
              Date.now() + INVITE_TTL_MS,
            ),
          },
          select: {
            id: true,
            status: true,
            inviteeEmail: true,
            inviteePhone: true,
            createdAt: true,
            expiresAt: true,
            invitedUser: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
              },
            },
          },
        });

    // CARE_CIRCLE_INVITATION_CREATED_NOTIFICATION
    if (invitation.invitedUser?.id) {
      await this.prisma.notification.create({
        data: {
          userId: invitation.invitedUser.id,
          type: 'SYSTEM',
          channel: 'IN_APP',
          title: 'Care Circle invitation',
          body: 'You were invited to join a family Care Circle in CareTake.',
          referenceType: 'CareCircleInvitation',
          referenceId: invitation.id,
          actionRequired: true,
          data: {
            invitationId: invitation.id,
          },
        },
      });
    }

    return {
      success: true,
      message:
        targetUser
          ? 'Care Circle invitation sent.'
          : 'Invitation created. They can accept it after creating their CareTake Client account.',
      data: invitation,
    };
  }

  async accept(
    userId: string,
    invitationId: string,
  ) {
    const now = new Date();

    return this.prisma.$transaction(
      async (tx) => {
        const user =
          await tx.user.findUnique({
            where: { id: userId },
            select: {
              id: true,
              role: true,
              status: true,
              email: true,
              phone: true,
              emailVerified: true,
              phoneVerified: true,
            },
          });

        if (
          !user ||
          user.role !== Role.CLIENT ||
          user.status !== UserStatus.ACTIVE
        ) {
          throw new ForbiddenException({
            code: 'CARE_CIRCLE_CLIENT_REQUIRED',
            message:
              'A signed-in CareTake Client account is required.',
          });
        }

        const invitation =
          await tx
            .careCircleInvitation.findUnique({
              where: { id: invitationId },
            });

        if (!invitation) {
          throw new NotFoundException({
            code: 'CARE_CIRCLE_INVITE_NOT_FOUND',
            message:
              'We could not find this invitation.',
          });
        }

        this.assertInvitationMatches(
          invitation,
          user,
        );

        if (
          invitation.status ===
          CareCircleInvitationStatus.ACCEPTED
        ) {
          const existing =
            await tx
              .careCircleMembership
              .findUnique({
                where: {
                  careRecipientId_memberUserId:
                    {
                      careRecipientId:
                        invitation.careRecipientId,
                      memberUserId: userId,
                    },
                },
              });

          return {
            success: true,
            message:
              'You are already in this Care Circle.',
            data: existing,
          };
        }

        if (
          invitation.status !==
          CareCircleInvitationStatus.PENDING
        ) {
          throw new BadRequestException({
            code: 'CARE_CIRCLE_INVITE_INACTIVE',
            message:
              'This invitation is no longer active.',
          });
        }

        if (
          invitation.expiresAt.getTime() <=
          now.getTime()
        ) {
          await tx
            .careCircleInvitation.update({
              where: {
                id: invitation.id,
              },
              data: {
                status:
                  CareCircleInvitationStatus.EXPIRED,
              },
            });

          throw new BadRequestException({
            code: 'CARE_CIRCLE_INVITE_EXPIRED',
            message:
              'This invitation has expired.',
          });
        }

        const membership =
          await tx
            .careCircleMembership.upsert({
              where: {
                careRecipientId_memberUserId:
                  {
                    careRecipientId:
                      invitation.careRecipientId,
                    memberUserId: userId,
                  },
              },
              create: {
                careRecipientId:
                  invitation.careRecipientId,
                memberUserId: userId,
                invitedByUserId:
                  invitation.invitedByUserId,
                acceptedAt: now,
              },
              update: {
                invitedByUserId:
                  invitation.invitedByUserId,
                acceptedAt: now,
                revokedAt: null,
              },
            });

        await tx
          .careCircleInvitation.update({
            where: {
              id: invitation.id,
            },
            data: {
              status:
                CareCircleInvitationStatus.ACCEPTED,
              acceptedAt: now,
              invitedUserId: userId,
            },
          });

        return {
          success: true,
          message:
            'You joined the Care Circle.',
          data: membership,
        };
      },
    );
  }

  async decline(
    userId: string,
    invitationId: string,
  ) {
    const user =
      await this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          phone: true,
          emailVerified: true,
          phoneVerified: true,
        },
      });

    if (!user) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'We could not find your account.',
      });
    }

    const invitation =
      await this.prisma
        .careCircleInvitation.findUnique({
          where: { id: invitationId },
        });

    if (!invitation) {
      throw new NotFoundException({
        code: 'CARE_CIRCLE_INVITE_NOT_FOUND',
        message:
          'We could not find this invitation.',
      });
    }

    this.assertInvitationMatches(
      invitation,
      user,
    );

    if (
      invitation.status !==
      CareCircleInvitationStatus.PENDING
    ) {
      throw new BadRequestException({
        code: 'CARE_CIRCLE_INVITE_INACTIVE',
        message:
          'This invitation is no longer active.',
      });
    }

    await this.prisma
      .careCircleInvitation.update({
        where: { id: invitationId },
        data: {
          status:
            CareCircleInvitationStatus.DECLINED,
          declinedAt: new Date(),
        },
      });

    return {
      success: true,
      message:
        'Care Circle invitation declined.',
    };
  }

  async revokePendingInvite(
    userId: string,
    invitationId: string,
  ) {
    const invitation =
      await this.prisma
        .careCircleInvitation.findUnique({
          where: { id: invitationId },
          select: {
            id: true,
            careRecipientId: true,
            status: true,
          },
        });

    if (!invitation) {
      throw new NotFoundException({
        code: 'CARE_CIRCLE_INVITE_NOT_FOUND',
        message:
          'We could not find this invitation.',
      });
    }

    await this.authorization
      .requireRecipientAccess(
        userId,
        invitation.careRecipientId,
      );

    if (
      invitation.status !==
      CareCircleInvitationStatus.PENDING
    ) {
      throw new BadRequestException({
        code: 'CARE_CIRCLE_INVITE_INACTIVE',
        message:
          'Only a pending invitation can be revoked.',
      });
    }

    await this.prisma
      .careCircleInvitation.update({
        where: { id: invitationId },
        data: {
          status:
            CareCircleInvitationStatus.REVOKED,
          revokedAt: new Date(),
        },
      });

    return {
      success: true,
      message:
        'Care Circle invitation revoked.',
    };
  }

  async removeMember(
    userId: string,
    careRecipientId: string,
    membershipId: string,
  ) {
    await this.authorization
      .requireRecipientAccess(
        userId,
        careRecipientId,
      );

    const membership =
      await this.prisma
        .careCircleMembership.findFirst({
          where: {
            id: membershipId,
            careRecipientId,
            revokedAt: null,
          },
          select: { id: true },
        });

    if (!membership) {
      throw new NotFoundException({
        code: 'CARE_CIRCLE_MEMBER_NOT_FOUND',
        message:
          'We could not find this Care Circle member.',
      });
    }

    await this.prisma
      .careCircleMembership.update({
        where: { id: membership.id },
        data: {
          revokedAt: new Date(),
        },
      });

    return {
      success: true,
      message:
        'Care Circle access removed.',
    };
  }

  private async expireOldInvitations(
    careRecipientId?: string,
  ) {
    await this.prisma
      .careCircleInvitation.updateMany({
        where: {
          ...(careRecipientId
            ? { careRecipientId }
            : {}),
          status:
            CareCircleInvitationStatus.PENDING,
          expiresAt: {
            lte: new Date(),
          },
        },
        data: {
          status:
            CareCircleInvitationStatus.EXPIRED,
        },
      });
  }

  private identityFilters(user: {
    id: string;
    email: string | null;
    phone: string | null;
    emailVerified: boolean;
    phoneVerified: boolean;
  }) {
    return [
      { invitedUserId: user.id },
      ...(user.email &&
      user.emailVerified
        ? [
            {
              inviteeEmail:
                user.email.toLowerCase(),
            },
          ]
        : []),
      ...(user.phone &&
      user.phoneVerified
        ? [
            {
              inviteePhone: user.phone,
            },
          ]
        : []),
    ];
  }

  private assertInvitationMatches(
    invitation: {
      invitedUserId: string | null;
      inviteeEmail: string | null;
      inviteePhone: string | null;
    },
    user: {
      id: string;
      email: string | null;
      phone: string | null;
      emailVerified: boolean;
      phoneVerified: boolean;
    },
  ) {
    const directAccountMatch =
      invitation.invitedUserId ===
      user.id;

    const verifiedEmailMatch =
      Boolean(
        invitation.inviteeEmail &&
          user.emailVerified &&
          user.email &&
          invitation.inviteeEmail
            .toLowerCase() ===
            user.email.toLowerCase(),
      );

    const verifiedPhoneMatch =
      Boolean(
        invitation.inviteePhone &&
          user.phoneVerified &&
          user.phone &&
          invitation.inviteePhone ===
            user.phone,
      );

    if (
      !directAccountMatch &&
      !verifiedEmailMatch &&
      !verifiedPhoneMatch
    ) {
      throw new ForbiddenException({
        code: 'CARE_CIRCLE_INVITE_IDENTITY_MISMATCH',
        message:
          'This invitation was sent to a different CareTake account.',
      });
    }
  }

  private normalizeUgandaPhone(
    raw: string,
  ): string {
    const value =
      raw.replace(/[^\d+]/g, '');

    if (/^0(7|3)\d{8}$/.test(value)) {
      return `+256${value.slice(1)}`;
    }

    if (/^256(7|3)\d{8}$/.test(value)) {
      return `+${value}`;
    }

    if (/^\+256(7|3)\d{8}$/.test(value)) {
      return value;
    }

    throw new BadRequestException({
      code: 'INVALID_PHONE',
      message:
        'Enter a valid Ugandan phone number.',
    });
  }
}
