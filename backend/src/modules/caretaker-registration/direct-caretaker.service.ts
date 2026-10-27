import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthProvider, AvailabilityStatus, CaretakerSetupRequirement, CaretakerStatus, OTPType, Prisma, Role, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomInt } from 'crypto';
import { PrismaService } from '../../database/prisma.service';
import { CaretakerActivationMailerService } from './mail/caretaker-activation-mailer.service';
import { CreateDirectCaretakerDto, ReplaceDirectLanguagesDto, SetupApprovalDto, UpdateDirectCaretakerDto } from './dto/direct-caretaker.dto';

const REQUIREMENTS: CaretakerSetupRequirement[] = [
  CaretakerSetupRequirement.PERSONAL_DETAILS,
  CaretakerSetupRequirement.CONTACT_DETAILS,
  CaretakerSetupRequirement.SERVICES,
  CaretakerSetupRequirement.LANGUAGES,
  CaretakerSetupRequirement.EXPERIENCE_BIO,
  CaretakerSetupRequirement.EMERGENCY_CONTACT,
  CaretakerSetupRequirement.PAYOUT_DESTINATION,
];
type Meta={ipAddress?:string;userAgent?:string};

@Injectable()
export class DirectCaretakerService {
  constructor(private prisma:PrismaService,private mailer:CaretakerActivationMailerService){}

  async create(actorId:string,dto:CreateDirectCaretakerDto,m:Meta){
    const phone=this.phone(dto.phone),email=dto.email.trim().toLowerCase();
    const dup=await this.prisma.user.findFirst({where:{deletedAt:null,OR:[{phone},{email}]},select:{id:true}});
    if(dup)throw new ConflictException('Phone or email already belongs to another account');
    const code=await this.publicCode(),now=new Date();
    const ct=await this.prisma.$transaction(async tx=>{
      const u=await tx.user.create({data:{firstName:dto.firstName.trim(),lastName:dto.lastName.trim(),phone,email,role:Role.CARETAKER,status:UserStatus.ACTIVE,authProviders:[AuthProvider.EMAIL],emailVerified:false,phoneVerified:false}});
      const c=await tx.caretakerProfile.create({data:{userId:u.id,publicCode:code,residentialLocation:dto.residentialLocation?.trim(),emergencyContact:dto.emergencyContact?.trim(),emergencyPhone:dto.emergencyPhone?this.phone(dto.emergencyPhone):undefined,yearsOfExperience:dto.yearsOfExperience??0,professionalBio:dto.professionalBio?.trim(),registeredById:actorId,registeredAt:now,operationalStatus:CaretakerStatus.INCOMPLETE_ACTIVATION,availabilityStatus:AvailabilityStatus.OFFLINE,services:{create:[...new Set(dto.serviceTypes)].map(serviceType=>({serviceType,active:true,approvedById:actorId,approvedAt:now}))},languages:{create:dto.languages.map(x=>({languageCode:x.languageCode.trim().toLowerCase(),languageName:x.languageName.trim()}))},setupApprovals:{create:REQUIREMENTS.map(requirement=>({requirement,approved:false}))}}});
      await tx.auditLog.create({data:{actorId,action:'CT_DIRECT_CREATED',entityType:'CaretakerProfile',entityId:c.id,ipAddress:m.ipAddress,userAgent:m.userAgent,afterValues:{publicCode:code} as Prisma.InputJsonValue}});
      return c;
    });
    return {success:true,data:{caretakerId:ct.id,publicCode:ct.publicCode,operationalStatus:ct.operationalStatus}};
  }


  async missingProfilePhotos() {
    const rows =
      await this.prisma.caretakerProfile.findMany({
        where: {
          user: {
            profilePhoto: null,
            deletedAt: null,
          },
        },
        orderBy: [
          {
            operationalStatus: 'asc',
          },
          {
            registeredAt: 'desc',
          },
        ],
        select: {
          id: true,
          publicCode: true,
          operationalStatus: true,
          availabilityStatus: true,
          rating: true,
          totalJobs: true,
          yearsOfExperience: true,
          residentialLocation: true,
          registeredAt: true,
          user: {
            select: {
              firstName: true,
              lastName: true,
              phone: true,
              email: true,
              status: true,
              profilePhoto: true,
            },
          },
          services: {
            where: {
              active: true,
            },
            select: {
              serviceType: true,
            },
          },
          languages: {
            select: {
              languageCode: true,
              languageName: true,
            },
          },
        },
      });

    return {
      success: true,
      data: rows,
      count: rows.length,
    };
  }

  async management(id:string){
    const ct=await this.prisma.caretakerProfile.findUnique({where:{id},include:{user:true,services:true,languages:true,setupApprovals:true,payoutDestinations:{orderBy:{createdAt:'desc'},take:5},feedbackReceived:{orderBy:{submittedAt:'desc'},take:20,select:{id:true,rating:true,comment:true,submittedAt:true}}}});
    if(!ct)throw new NotFoundException('Caretaker not found');
    const approved=new Set(ct.setupApprovals.filter(x=>x.approved).map(x=>x.requirement)),missing=REQUIREMENTS.filter(x=>!approved.has(x));
    return {success:true,data:{...ct,activationReadiness:{ready:missing.length===0,missing,completedCount:REQUIREMENTS.length-missing.length,totalCount:REQUIREMENTS.length}}};
  }

  async update(actorId:string,id:string,dto:UpdateDirectCaretakerDto,m:Meta){
    const ct=await this.need(id),phone=dto.phone===undefined?undefined:this.phone(dto.phone),email=dto.email===undefined?undefined:dto.email.trim().toLowerCase();
    if(phone||email){const dup=await this.prisma.user.findFirst({where:{id:{not:ct.userId},deletedAt:null,OR:[...(phone?[{phone}]:[]),...(email?[{email}]:[])]},select:{id:true}});if(dup)throw new ConflictException('Phone or email belongs to another account');}
    await this.prisma.$transaction(async tx=>{
      await tx.user.update({where:{id:ct.userId},data:{...(dto.firstName!==undefined?{firstName:dto.firstName.trim()}:{}),...(dto.lastName!==undefined?{lastName:dto.lastName.trim()}:{}),...(phone!==undefined?{phone,phoneVerified:false}:{}),...(email!==undefined?{email,emailVerified:false}:{})}});
      await tx.caretakerProfile.update({where:{id},data:{...(dto.residentialLocation!==undefined?{residentialLocation:dto.residentialLocation.trim()}:{}),...(dto.emergencyContact!==undefined?{emergencyContact:dto.emergencyContact.trim()}:{}),...(dto.emergencyPhone!==undefined?{emergencyPhone:this.phone(dto.emergencyPhone)}:{}),...(dto.yearsOfExperience!==undefined?{yearsOfExperience:dto.yearsOfExperience}:{}),...(dto.professionalBio!==undefined?{professionalBio:dto.professionalBio.trim()}:{})}});
      await tx.auditLog.create({data:{actorId,action:'CT_PROFILE_EDITED_BY_STAFF',entityType:'CaretakerProfile',entityId:id,ipAddress:m.ipAddress,userAgent:m.userAgent}});
    });
    return this.management(id);
  }

  async languages(actorId:string,id:string,dto:ReplaceDirectLanguagesDto,m:Meta){
    await this.need(id);const rows=[...new Map(dto.languages.map(x=>[x.languageCode.trim().toLowerCase(),{languageCode:x.languageCode.trim().toLowerCase(),languageName:x.languageName.trim()}])).values()];
    await this.prisma.$transaction(async tx=>{await tx.caretakerLanguage.deleteMany({where:{caretakerId:id}});await tx.caretakerLanguage.createMany({data:rows.map(x=>({caretakerId:id,...x}))});await tx.auditLog.create({data:{actorId,action:'CT_LANGUAGES_REPLACED',entityType:'CaretakerProfile',entityId:id,ipAddress:m.ipAddress,userAgent:m.userAgent}})});
    return this.management(id);
  }

  async approve(actorId:string,role:Role,id:string,requirement:CaretakerSetupRequirement,dto:SetupApprovalDto,m:Meta){
    this.admin(role);
    const ct=await this.prisma.caretakerProfile.findUnique({where:{id},include:{user:true,services:{where:{active:true}},languages:true,payoutDestinations:true}});
    if(!ct)throw new NotFoundException('Caretaker not found');
    if (
      dto.approved &&
      requirement ===
        CaretakerSetupRequirement.PROFILE_PHOTO
    ) {
      this.present(
        ct,
        requirement,
      );
    }
    const row=await this.prisma.caretakerSetupApproval.upsert({where:{caretakerId_requirement:{caretakerId:id,requirement}},create:{caretakerId:id,requirement,approved:dto.approved,approvedById:dto.approved?actorId:null,approvedAt:dto.approved?new Date():null,notes:dto.notes?.trim()},update:{approved:dto.approved,approvedById:dto.approved?actorId:null,approvedAt:dto.approved?new Date():null,notes:dto.notes?.trim()}});
    await this.log(actorId,dto.approved?'CT_SETUP_REQUIREMENT_APPROVED':'CT_SETUP_REQUIREMENT_REOPENED',id,m,{requirement});
    return {success:true,data:row};
  }

  async activate(actorId:string,role:Role,id:string,m:Meta){
    this.admin(role);
    const ct=await this.prisma.caretakerProfile.findUnique({where:{id},include:{user:true,setupApprovals:true}});
    if(!ct)throw new NotFoundException('Caretaker not found');
    if(ct.operationalStatus!==CaretakerStatus.INCOMPLETE_ACTIVATION)throw new BadRequestException('Caretaker is not awaiting activation');
    const approved=new Set(ct.setupApprovals.filter(x=>x.approved).map(x=>x.requirement)),missing=REQUIREMENTS.filter(x=>!approved.has(x));
    if(missing.length)throw new BadRequestException({code:'CARETAKER_SETUP_NOT_APPROVED',message:'Approve all setup requirements first',missing});
    if(!ct.user.email)throw new BadRequestException('Caretaker email is required');
    await this.prisma.oTP.updateMany({where:{userId:ct.userId,type:OTPType.CARETAKER_ACTIVATION,consumedAt:null},data:{consumedAt:new Date()}});
    const code=String(randomInt(100000,1000000)),hash=await bcrypt.hash(code,10);
    const otp=await this.prisma.oTP.create({data:{userId:ct.userId,destination:ct.user.email,codeHash:hash,type:OTPType.CARETAKER_ACTIVATION,expiresAt:new Date(Date.now()+86400000),maxAttempts:5,ipAddress:m.ipAddress,userAgent:m.userAgent}});
    let activationDelivery:
      'SENT' |
      'DEVELOPMENT_CODE' =
        'SENT';

    let developmentCode:
      string |
      undefined;

    try {
      await this.mailer.sendActivation(
        ct.user.email,
        code,
        ct.publicCode,
      );
    } catch (error) {
      if (
        process.env.NODE_ENV ===
        'production'
      ) {
        await this.prisma.oTP.update({
          where: {
            id: otp.id,
          },
          data: {
            consumedAt:
              new Date(),
          },
        });

        throw error;
      }

      activationDelivery =
        'DEVELOPMENT_CODE';

      developmentCode =
        code;

      console.warn(
        '\n[CARETAKER ACTIVATION DEV CODE]\n' +
        'Caretaker: ' +
        ct.publicCode +
        '\nCode: ' +
        code +
        '\n',
      );
    }

    await this.log(actorId,'CT_ACTIVATION_ISSUED',id,m,{activationId:otp.id});
    return {
      success: true,
      message:
        activationDelivery === 'SENT'
          ? 'One-time activation code sent to the caretaker.'
          : 'SMTP is not configured. Development activation code generated for local testing.',
      data: {
        activationId:
          otp.id,
        publicCode:
          ct.publicCode,
        expiresAt:
          otp.expiresAt,
        activationDelivery,
        ...(developmentCode
          ? {
              developmentCode,
            }
          : {}),
      },
    };
  }

  async deactivate(actorId:string,role:Role,id:string,m:Meta){
    this.admin(role);const ct=await this.need(id);
    await this.prisma.$transaction(async tx=>{await tx.caretakerProfile.update({where:{id},data:{operationalStatus:CaretakerStatus.DEACTIVATED,availabilityStatus:AvailabilityStatus.OFFLINE}});await tx.user.update({where:{id:ct.userId},data:{status:UserStatus.DEACTIVATED,deactivatedAt:new Date()}})});
    await this.log(actorId,'CT_DEACTIVATED_BY_STAFF',id,m);return {success:true};
  }
  async reactivate(actorId:string,role:Role,id:string,m:Meta){
    this.admin(role);const ct=await this.need(id);
    await this.prisma.$transaction(async tx=>{await tx.user.update({where:{id:ct.userId},data:{status:UserStatus.ACTIVE,deactivatedAt:null}});await tx.caretakerProfile.update({where:{id},data:{operationalStatus:CaretakerStatus.ACTIVE,availabilityStatus:AvailabilityStatus.OFFLINE}})});
    await this.log(actorId,'CT_REACTIVATED_BY_STAFF',id,m);return {success:true};
  }
  async remove(actorId:string,role:Role,id:string,m:Meta){
    this.admin(role);const ct=await this.need(id),stamp=Date.now();
    await this.prisma.$transaction(async tx=>{await tx.caretakerProfile.update({where:{id},data:{operationalStatus:CaretakerStatus.DEACTIVATED,availabilityStatus:AvailabilityStatus.OFFLINE,professionalBio:null,internalNotes:null,residentialLocation:null,emergencyContact:null,emergencyPhone:null,nationalIdNumber:null,tinNumber:null}});await tx.user.update({where:{id:ct.userId},data:{firstName:'Deleted',lastName:'Caretaker',phone:null,email:`deleted+${stamp}@deleted.caretake.invalid`,profilePhoto:null,passwordHash:null,authProviders:[],status:UserStatus.DEACTIVATED,deactivatedAt:new Date(),deletedAt:new Date(),anonymizedAt:new Date()}});await tx.authSession.updateMany({where:{userId:ct.userId,revokedAt:null},data:{revokedAt:new Date()}})});
    await this.log(actorId,'CT_ACCOUNT_DELETED_BY_STAFF',id,m);return {success:true,message:'Caretaker removed; historical care and finance records retained'};
  }

  private present(ct:any,r:CaretakerSetupRequirement){if(r===CaretakerSetupRequirement.PERSONAL_DETAILS&&(!ct.user.firstName||!ct.user.lastName))throw new BadRequestException('Complete personal details first');if(r===CaretakerSetupRequirement.CONTACT_DETAILS&&(!ct.user.email||!ct.user.phone))throw new BadRequestException('Email and phone are required');if(r===CaretakerSetupRequirement.SERVICES&&!ct.services.length)throw new BadRequestException('At least one active service is required');if(r===CaretakerSetupRequirement.LANGUAGES&&!ct.languages.length)throw new BadRequestException('At least one language is required');if(r===CaretakerSetupRequirement.EXPERIENCE_BIO&&!ct.professionalBio?.trim())throw new BadRequestException('Professional bio is required');if(r===CaretakerSetupRequirement.EMERGENCY_CONTACT&&(!ct.emergencyContact||!ct.emergencyPhone))throw new BadRequestException('Emergency contact is required');if(r===CaretakerSetupRequirement.PAYOUT_DESTINATION&&!ct.payoutDestinations.length)throw new BadRequestException('Configure a payout destination first');if(r===CaretakerSetupRequirement.PROFILE_PHOTO&&!ct.user.profilePhoto)throw new BadRequestException('Manager/Admin must add the profile photo first');}
  private admin(r: Role) { if (r !== Role.MANAGER && r !== Role.ADMIN && r !== Role.SUPER_ADMIN) throw new ForbiddenException('Manager or Administrator required'); }
  private async need(id:string){const x=await this.prisma.caretakerProfile.findUnique({where:{id},include:{user:true}});if(!x)throw new NotFoundException('Caretaker not found');return x}
  private phone(v:string){const x=v.replace(/[\s()-]/g,'');if(/^07\d{8}$/.test(x))return '+256'+x.slice(1);if(/^2567\d{8}$/.test(x))return '+'+x;if(/^\+2567\d{8}$/.test(x))return x;throw new BadRequestException('Enter a valid Ugandan phone number')}
  private async publicCode(){for(let i=0;i<10;i++){const c='CT-'+String(randomInt(0,1000000)).padStart(6,'0');if(!await this.prisma.caretakerProfile.findUnique({where:{publicCode:c},select:{id:true}}))return c}throw new ConflictException('Could not allocate caretaker code')}
  private async log(actorId:string,action:string,id:string,m:Meta,after?:Record<string,unknown>){const a=await this.prisma.user.findUnique({where:{id:actorId},select:{role:true}});await this.prisma.auditLog.create({data:{actorId,actorRole:a?.role,action,entityType:'CaretakerProfile',entityId:id,ipAddress:m.ipAddress,userAgent:m.userAgent,afterValues:after?after as Prisma.InputJsonValue:undefined}})}
}

