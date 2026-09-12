import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Req,
  UseGuards,
  Query,
} from '@nestjs/common';
import { Role } from '@prisma/client';

import { ClientService } from './client.service';

import { NearbyCaretakersDto } from './dto/nearby-caretakers.dto';
import { CreateCareRecipientDto } from './dto/create-care-recipient.dto';
import { UpdateCareRecipientDto } from './dto/update-care-recipient.dto';
import { CreateServiceLocationDto } from './dto/create-service-location.dto';
import { UpdateServiceLocationDto } from './dto/update-service-location.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

interface AuthenticatedRequest {
  user: {
    id: string;
    role: Role;
    sessionId: string;
  };
}

@Controller('mobile/client')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CLIENT)
export class ClientController {
  constructor(
    private readonly clientService: ClientService,
  ) {}

  @Get('profile')
  getProfile(
    @Req() req: AuthenticatedRequest,
  ) {
    return this.clientService.getProfile(
      req.user.id,
    );
  }

  @Get('care-recipients')
  listCareRecipients(
    @Req() req: AuthenticatedRequest,
  ) {
    return this.clientService.listCareRecipients(
      req.user.id,
    );
  }

  @Post('care-recipients')
  createCareRecipient(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateCareRecipientDto,
  ) {
    return this.clientService.createCareRecipient(
      req.user.id,
      dto,
    );
  }

  @Patch('care-recipients/:id')
  updateCareRecipient(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: UpdateCareRecipientDto,
  ) {
    return this.clientService.updateCareRecipient(
      req.user.id,
      id,
      dto,
    );
  }

  @Delete('care-recipients/:id')
  deleteCareRecipient(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.clientService.deleteCareRecipient(
      req.user.id,
      id,
    );
  }

  @Get('service-locations')
  listServiceLocations(
    @Req() req: AuthenticatedRequest,
  ) {
    return this.clientService.listServiceLocations(
      req.user.id,
    );
  }

  @Post('service-locations')
  createServiceLocation(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateServiceLocationDto,
  ) {
    return this.clientService.createServiceLocation(
      req.user.id,
      dto,
    );
  }

  @Patch('service-locations/:id')
  updateServiceLocation(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: UpdateServiceLocationDto,
  ) {
    return this.clientService.updateServiceLocation(
      req.user.id,
      id,
      dto,
    );
  }

  @Delete('service-locations/:id')
  deleteServiceLocation(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.clientService.deleteServiceLocation(
      req.user.id,
      id,
    );
  }

  @Get('nearby-caretakers')
findNearbyCaretakers(
  @Req()
  req: AuthenticatedRequest,

  @Query()
  dto: NearbyCaretakersDto,
) {
  return this.clientService
    .findNearbyCaretakers(
      req.user.id,
      dto.serviceType,
      dto.latitude,
      dto.longitude,
    );
}

  @Get('favourite-caretakers')
  listFavouriteCaretakers(
    @Req() req: AuthenticatedRequest,
  ) {
    return this.clientService.listFavouriteCaretakers(
      req.user.id,
    );
  }

  @Put('favourite-caretakers/:caretakerId')
  favouriteCaretaker(
    @Req() req: AuthenticatedRequest,
    @Param('caretakerId') caretakerId: string,
  ) {
    return this.clientService.favouriteCaretaker(
      req.user.id,
      caretakerId,
    );
  }

  @Delete('favourite-caretakers/:caretakerId')
  removeFavouriteCaretaker(
    @Req() req: AuthenticatedRequest,
    @Param('caretakerId') caretakerId: string,
  ) {
    return this.clientService.removeFavouriteCaretaker(
      req.user.id,
      caretakerId,
    );
  }

  @Get('care-again')
  getCareAgain(
    @Req() req: AuthenticatedRequest,
  ) {
    return this.clientService.getCareAgain(
      req.user.id,
    );
  }

}