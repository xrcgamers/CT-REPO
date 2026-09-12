import { BadRequestException, Injectable } from '@nestjs/common';
import { BookingActivitySource, ServiceType } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';

const DISALLOWED_CUSTOM_ACTIVITY_PATTERNS: Array<{
  pattern: RegExp;
  reason: string;
}> = [
  {
    pattern: /\b(inject|injection|iv|intravenous)\b/i,
    reason: 'injections and IV procedures are outside the allowed non-medical activity scope',
  },
  {
    pattern: /\b(catheter|wound care|wound dressing)\b/i,
    reason: 'catheter and wound-care procedures are outside the allowed non-medical activity scope',
  },
  {
    pattern: /\b(prescribe|prescription|diagnos(e|is)|medical procedure)\b/i,
    reason: 'diagnosis, prescribing and medical procedures are outside the allowed activity scope',
  },
  {
    pattern: /\b(administer|change|adjust)\s+(medicine|medication|dose|dosage)\b/i,
    reason: 'administering or changing medication/dosage is outside the allowed non-medical activity scope',
  },
];

@Injectable()
export class ActivityPolicyService {
  constructor(private readonly prisma: PrismaService) {}

  async listActive(serviceType: ServiceType) {
    return this.prisma.serviceActivityTemplate.findMany({
      where: { serviceType, active: true },
      orderBy: [{ sortOrder: 'asc' }, { title: 'asc' }],
    });
  }

  async validateBookingActivities(serviceType: ServiceType, names: string[]) {
    const normalized = [...new Set(names.map(v => v.trim()).filter(Boolean))];
    if (!normalized.length) return [];

    const templates = await this.prisma.serviceActivityTemplate.findMany({
      where: { serviceType, active: true },
      select: { title: true },
    });
    const predefined = new Map(templates.map(v => [v.title.toLocaleLowerCase(), v.title]));

    return normalized.map(title => {
      const canonical = predefined.get(title.toLocaleLowerCase());
      if (canonical) return { title: canonical, source: BookingActivitySource.PREDEFINED };

      if (title.length > 200) throw new BadRequestException('Custom activities must be 200 characters or less');
      const disallowed = DISALLOWED_CUSTOM_ACTIVITY_PATTERNS.find(
        rule => rule.pattern.test(title),
      );

      if (disallowed) {
        throw new BadRequestException(
          `"${title}" is not allowed: ${disallowed.reason}`,
        );
      }
      return { title, source: BookingActivitySource.CUSTOM };
    });
  }
}
