import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { AutocompleteLocationDto, ResolvePlaceDto, ReverseGeocodeDto } from './dto';
import { ClientLocationService } from './client-location.service';

@Controller('mobile/client/location-search')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CLIENT)
export class ClientLocationController {
  constructor(private readonly service: ClientLocationService) {}

  @Post('autocomplete')
  autocomplete(@Req() req: any, @Body() dto: AutocompleteLocationDto) {
    return this.service.autocomplete(req.user.id, dto);
  }

  @Post('resolve')
  resolve(@Req() req: any, @Body() dto: ResolvePlaceDto) {
    return this.service.resolve(req.user.id, dto);
  }

  @Post('reverse-geocode')
  reverseGeocode(@Req() req: any, @Body() dto: ReverseGeocodeDto) {
    return this.service.reverseGeocode(req.user.id, dto);
  }
}
