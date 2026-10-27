
import { Body, Controller, Param, Patch, UseGuards } from '@nestjs/common';
import { StaffPermission } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { StaffPermissions } from '../staff-auth/decorators/staff-permissions.decorator';
import { StaffPermissionsGuard } from '../staff-auth/guards/staff-permissions.guard';
import { SetCaretakerProfilePhotoDto } from './dto/set-caretaker-profile-photo.dto';

@Controller('staff/caretakers')
@UseGuards(JwtAuthGuard, StaffPermissionsGuard)
@StaffPermissions(StaffPermission.CT_EDIT)
export class CaretakerProfilePhotoController {
  constructor(private readonly prisma: PrismaService) {}

  @Patch(':caretakerId/profile-photo')
  async setPhoto(@Param('caretakerId') caretakerId: string, @Body() dto: SetCaretakerProfilePhotoDto) {
    const caretaker = await this.prisma.caretakerProfile.findUnique({ where: { id: caretakerId }, select: { userId: true } });
    if (!caretaker) return { success: false, message: 'Caretaker not found.' };
    const user = await this.prisma.user.update({ where: { id: caretaker.userId }, data: { profilePhoto: dto.profilePhoto.trim() }, select: { id: true, profilePhoto: true } });
    return { success: true, message: 'Caretaker profile photo updated.', data: user };
  }
}
