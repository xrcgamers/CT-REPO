import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';

import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CareCircleQueryService } from './care-circle-query.service';
import { CareCircleService } from './care-circle.service';
import { CareCircleRetentionService } from './care-circle-retention.service';
import { CreateCareCircleInvitationDto } from './dto/create-care-circle-invitation.dto';

interface ClientRequest {
  user: {
    id: string;
    role: Role;
  };
}

@Controller('mobile/care-circle')
@UseGuards(
  JwtAuthGuard,
  RolesGuard,
)
@Roles(Role.CLIENT)
export class CareCircleController {
  constructor(
    private readonly careCircle: CareCircleService,
    private readonly queries: CareCircleQueryService,
    private readonly retention: CareCircleRetentionService,
  ) {}

  @Get('recipients')
  recipients(
    @Req() req: ClientRequest,
  ) {
    return this.careCircle
      .listAccessibleRecipients(
        req.user.id,
      );
  }

  @Get('invitations')
  invitations(
    @Req() req: ClientRequest,
  ) {
    return this.careCircle
      .listMyInvitations(
        req.user.id,
      );
  }

  @Get('bookings')
  bookings(
    @Req() req: ClientRequest,
  ) {
    return this.queries
      .listAccessibleBookings(
        req.user.id,
      );
  }

  @Get('bookings/:bookingId')
  booking(
    @Req() req: ClientRequest,
    @Param('bookingId')
    bookingId: string,
  ) {
    return this.queries
      .getAccessibleBooking(
        req.user.id,
        bookingId,
      );
  }

  @Get('sessions/:sessionId')
  session(
    @Req() req: ClientRequest,
    @Param('sessionId')
    sessionId: string,
  ) {
    return this.queries
      .getAccessibleSession(
        req.user.id,
        sessionId,
      );
  }

  @Get('recipients/:recipientId')
  circle(
    @Req() req: ClientRequest,
    @Param('recipientId')
    recipientId: string,
  ) {
    return this.careCircle.getCircle(
      req.user.id,
      recipientId,
    );
  }

  @Post(
    'recipients/:recipientId/invitations',
  )
  invite(
    @Req() req: ClientRequest,
    @Param('recipientId')
    recipientId: string,
    @Body()
    dto: CreateCareCircleInvitationDto,
  ) {
    return this.careCircle.invite(
      req.user.id,
      recipientId,
      dto,
    );
  }

  @Post(
    'invitations/:invitationId/accept',
  )
  accept(
    @Req() req: ClientRequest,
    @Param('invitationId')
    invitationId: string,
  ) {
    return this.careCircle.accept(
      req.user.id,
      invitationId,
    );
  }

  @Post(
    'invitations/:invitationId/decline',
  )
  decline(
    @Req() req: ClientRequest,
    @Param('invitationId')
    invitationId: string,
  ) {
    return this.careCircle.decline(
      req.user.id,
      invitationId,
    );
  }

  @Post(
    'invitations/:invitationId/revoke',
  )
  revoke(
    @Req() req: ClientRequest,
    @Param('invitationId')
    invitationId: string,
  ) {
    return this.careCircle
      .revokePendingInvite(
        req.user.id,
        invitationId,
      );
  }

  @Delete(
    'recipients/:recipientId/members/:membershipId',
  )
  removeMember(
    @Req() req: ClientRequest,
    @Param('recipientId')
    recipientId: string,
    @Param('membershipId')
    membershipId: string,
  ) {
    return this.careCircle.removeMember(
      req.user.id,
      recipientId,
      membershipId,
    );
  }

  @Get('care-again')
  careAgain(
    @Req() req: ClientRequest,
  ) {
    return this.retention
      .listCareAgainSuggestions(
        req.user.id,
      );
  }

  @Get(
    'bookings/:bookingId/book-again',
  )
  bookAgain(
    @Req() req: ClientRequest,
    @Param('bookingId')
    bookingId: string,
  ) {
    return this.retention
      .getBookAgainPrefill(
        req.user.id,
        bookingId,
      );
  }

  @Get('favourites')
  favourites(
    @Req() req: ClientRequest,
  ) {
    return this.retention
      .listFavourites(
        req.user.id,
      );
  }

  @Post(
    'favourites/:caretakerId',
  )
  favourite(
    @Req() req: ClientRequest,
    @Param('caretakerId')
    caretakerId: string,
  ) {
    return this.retention
      .favouriteCaretaker(
        req.user.id,
        caretakerId,
      );
  }

  @Delete(
    'favourites/:caretakerId',
  )
  unfavourite(
    @Req() req: ClientRequest,
    @Param('caretakerId')
    caretakerId: string,
  ) {
    return this.retention
      .removeFavourite(
        req.user.id,
        caretakerId,
      );
  }

}
