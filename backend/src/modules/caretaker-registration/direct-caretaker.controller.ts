import { Body, Controller, Delete, Get, Headers, Ip, Param, ParseEnumPipe, Patch, Post, Put, Req, UseGuards } from '@nestjs/common';
import { CaretakerSetupRequirement, Role, StaffPermission } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { StaffPermissions } from '../staff-auth/decorators/staff-permissions.decorator';
import { StaffPermissionsGuard } from '../staff-auth/guards/staff-permissions.guard';
import { DirectCaretakerService } from './direct-caretaker.service';
import { CreateDirectCaretakerDto, ReplaceDirectLanguagesDto, SetupApprovalDto, UpdateDirectCaretakerDto } from './dto/direct-caretaker.dto';
type R={user:{id:string;role:Role;sessionId:string}};
@Controller('staff/caretakers') @UseGuards(JwtAuthGuard,StaffPermissionsGuard)
export class DirectCaretakerController{
constructor(private service:DirectCaretakerService){}
@Post('direct') @StaffPermissions(StaffPermission.CT_REGISTER) create(@Req()r:R,@Body()d:CreateDirectCaretakerDto,@Ip()ip:string,@Headers('user-agent')ua?:string){return this.service.create(r.user.id,d,{ipAddress:ip,userAgent:ua})}
@Get('missing-profile-photos') @StaffPermissions(StaffPermission.CT_EDIT) missingPhotos(){return this.service.missingProfilePhotos()}
@Get(':id/management') @StaffPermissions(StaffPermission.CT_EDIT) get(@Param('id')id:string){return this.service.management(id)}
@Patch(':id/direct-profile') @StaffPermissions(StaffPermission.CT_EDIT) update(@Req()r:R,@Param('id')id:string,@Body()d:UpdateDirectCaretakerDto,@Ip()ip:string,@Headers('user-agent')ua?:string){return this.service.update(r.user.id,id,d,{ipAddress:ip,userAgent:ua})}
@Put(':id/languages') @StaffPermissions(StaffPermission.CT_EDIT) languages(@Req()r:R,@Param('id')id:string,@Body()d:ReplaceDirectLanguagesDto,@Ip()ip:string,@Headers('user-agent')ua?:string){return this.service.languages(r.user.id,id,d,{ipAddress:ip,userAgent:ua})}
@Put(':id/setup/:req') @StaffPermissions(StaffPermission.CT_REGISTER) approve(@Req()r:R,@Param('id')id:string,@Param('req',new ParseEnumPipe(CaretakerSetupRequirement))req:CaretakerSetupRequirement,@Body()d:SetupApprovalDto,@Ip()ip:string,@Headers('user-agent')ua?:string){return this.service.approve(r.user.id,r.user.role,id,req,d,{ipAddress:ip,userAgent:ua})}
@Post(':id/activate') @StaffPermissions(StaffPermission.CT_REGISTER) activate(@Req()r:R,@Param('id')id:string,@Ip()ip:string,@Headers('user-agent')ua?:string){return this.service.activate(r.user.id,r.user.role,id,{ipAddress:ip,userAgent:ua})}
@Post(':id/deactivate') @StaffPermissions(StaffPermission.CT_EDIT) deactivate(@Req()r:R,@Param('id')id:string,@Ip()ip:string,@Headers('user-agent')ua?:string){return this.service.deactivate(r.user.id,r.user.role,id,{ipAddress:ip,userAgent:ua})}
@Post(':id/reactivate') @StaffPermissions(StaffPermission.CT_EDIT) reactivate(@Req()r:R,@Param('id')id:string,@Ip()ip:string,@Headers('user-agent')ua?:string){return this.service.reactivate(r.user.id,r.user.role,id,{ipAddress:ip,userAgent:ua})}
@Delete(':id') @StaffPermissions(StaffPermission.CT_EDIT) remove(@Req()r:R,@Param('id')id:string,@Ip()ip:string,@Headers('user-agent')ua?:string){return this.service.remove(r.user.id,r.user.role,id,{ipAddress:ip,userAgent:ua})}
}
