import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CandidateIntakeSource,
  CandidateStatus,
  DuplicateReviewStatus,
  Prisma,
  RecruitmentImportRowStatus,
  RecruitmentImportStatus,
  ServiceType,
} from '@prisma/client';
import * as ExcelJS from 'exceljs';
import { randomBytes } from 'crypto';

import { PrismaService } from '../../database/prisma.service';
import { AgreementImportService } from './agreement-import.service';

type RequestMetadata = {
  ipAddress?: string;
  userAgent?: string;
};

type ParsedRow = {
  rowNumber: number;
  interviewReference: string;
  interviewAt?: Date;
  firstName: string;
  lastName: string;
  phone: string;
  email?: string;
  dateOfBirth?: Date;
  gender?: string;
  residentialLocation?: string;
  educationLevel?: string;
  yearsOfExperience?: number;
  interviewedByName?: string;
  serviceTypes: ServiceType[];
  interviewNotes?: string;
  internalNotes?: string;
  rawData: Prisma.InputJsonValue;
};

@Injectable()
export class RecruitmentImportService {
  private readonly expectedHeaders = [
    'Interview Reference',
    'Interview Date',
    'First Name',
    'Last Name',
    'Phone',
    'Email',
    'Date of Birth',
    'Gender',
    'Residential Location',
    'Education Level',
    'Years of Experience',
    'Interviewed By',
    'Service Types',
    'Interview Notes',
    'Internal Notes',
  ];

  constructor(
    private readonly prisma: PrismaService,
    private readonly agreementImport: AgreementImportService,
  ) {}

  async buildTemplate(): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Caretake';
    const sheet = workbook.addWorksheet('Passed Candidates');

    sheet.addRow(this.expectedHeaders);
    sheet.views = [{ state: 'frozen', ySplit: 1 }];

    sheet.getColumn(1).width = 24;
    sheet.getColumn(2).width = 18;
    sheet.getColumn(3).width = 18;
    sheet.getColumn(4).width = 18;
    sheet.getColumn(5).width = 18;
    sheet.getColumn(6).width = 28;
    sheet.getColumn(7).width = 18;
    sheet.getColumn(8).width = 14;
    sheet.getColumn(9).width = 28;
    sheet.getColumn(10).width = 22;
    sheet.getColumn(11).width = 20;
    sheet.getColumn(12).width = 24;
    sheet.getColumn(13).width = 34;
    sheet.getColumn(14).width = 34;
    sheet.getColumn(15).width = 34;

    sheet.getRow(1).font = { bold: true };
    sheet.autoFilter = {
      from: 'A1',
      to: 'O1',
    };

    const instructions = workbook.addWorksheet('Instructions');
    instructions.addRows([
      ['Caretake Passed-Candidate Import'],
      ['Only enter people who already passed the physical interview and signed the Caretake agreement.'],
      ['Interview Reference', 'Required and unique. Example: INT-2026-08-01482'],
      ['Interview Date', 'Required. Use a real Excel date or YYYY-MM-DD.'],
      ['Phone', 'Required.'],
      ['Email', 'Required before registration/activation.'],
      ['Service Types', 'Use one or more of BABY_CARE, ELDERLY_CARE, SPECIAL_NEEDS_CARE, HOME_CARE separated by commas.'],
      ['Do not rename columns in the Passed Candidates sheet.'],
    ]);
    instructions.getColumn(1).width = 26;
    instructions.getColumn(2).width = 100;
    instructions.getRow(1).font = { bold: true };

    const bytes = await workbook.xlsx.writeBuffer();
    return Buffer.from(bytes);
  }

  async createExcelImport(
    staffUserId: string,
    file: Express.Multer.File,
    metadata: RequestMetadata,
  ) {
    if (!file) {
      throw new BadRequestException('Excel file is required');
    }

    const name = file.originalname.toLowerCase();
    if (!name.endsWith('.xlsx')) {
      throw new BadRequestException('Only .xlsx files are accepted');
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(file.buffer as any);

    const sheet =
      workbook.getWorksheet('Passed Candidates') ??
      workbook.worksheets[0];

    if (!sheet) {
      throw new BadRequestException('Workbook contains no worksheet');
    }

    const headerRow = sheet.getRow(1);

const actualHeaders = this.expectedHeaders.map(
  (_, index) =>
    this.cellText(
      headerRow.getCell(index + 1).value,
    ),
);

    if (
      this.expectedHeaders.some(
        (header, index) => actualHeaders[index] !== header,
      )
    ) {
      throw new BadRequestException(
        'Excel columns do not match the Caretake import template',
      );
    }

    const publicCode = `RIMP-${new Date()
      .toISOString()
      .slice(0, 10)
      .replace(/-/g, '')}-${randomBytes(3)
      .toString('hex')
      .toUpperCase()}`;

    const batch = await this.prisma.recruitmentImportBatch.create({
      data: {
        publicCode,
        originalFileName: file.originalname,
        uploadedById: staffUserId,
        status: RecruitmentImportStatus.VALIDATING,
      },
    });

    const parsed: ParsedRow[] = [];
    for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber++) {
      const row = sheet.getRow(rowNumber);
      if (!row.hasValues) continue;
      parsed.push(this.parseRow(row, rowNumber));
    }

    let validRows = 0;
    let invalidRows = 0;
    let duplicateRows = 0;

    for (const row of parsed) {
      const errors = this.validateParsedRow(row);
      let status: RecruitmentImportRowStatus =
          RecruitmentImportRowStatus.VALID;
      let duplicateMatches: Prisma.InputJsonValue | undefined;

      if (errors.length === 0) {
        const duplicate = await this.findDuplicate(row);
        if (duplicate) {
          status = duplicate.status;
          duplicateMatches = duplicate.matches;
          duplicateRows++;
        } else {
          validRows++;
        }
      } else {
        status = RecruitmentImportRowStatus.INVALID;
        invalidRows++;
      }

      await this.prisma.recruitmentImportRow.create({
        data: {
          importBatchId: batch.id,
          rowNumber: row.rowNumber,
          interviewReference: row.interviewReference || null,
          firstName: row.firstName || null,
          lastName: row.lastName || null,
          phone: row.phone || null,
          email: row.email || null,
          rawData: row.rawData,
          status,
          validationErrors:
            errors.length > 0
              ? (errors as Prisma.InputJsonValue)
              : undefined,
          duplicateMatches,
        },
      });
    }

    const nextStatus =
      invalidRows > 0 || duplicateRows > 0
        ? RecruitmentImportStatus.NEEDS_REVIEW
        : RecruitmentImportStatus.READY;

    const updated = await this.prisma.recruitmentImportBatch.update({
      where: { id: batch.id },
      data: {
        status: nextStatus,
        totalRows: parsed.length,
        validRows,
        invalidRows,
        duplicateRows,
        validationStartedAt: batch.createdAt,
        validationCompletedAt: new Date(),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: staffUserId,
        action: 'CT_RECRUITMENT_IMPORT_VALIDATED',
        entityType: 'RecruitmentImportBatch',
        entityId: batch.id,
        ipAddress: metadata.ipAddress,
        userAgent: metadata.userAgent,
        afterValues: {
          publicCode,
          totalRows: parsed.length,
          validRows,
          invalidRows,
          duplicateRows,
          status: nextStatus,
        } as Prisma.InputJsonValue,
      },
    });

    return {
      success: true,
      data: updated,
    };
  }

  async listImports() {
    return {
      success: true,
      data: await this.prisma.recruitmentImportBatch.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    };
  }

  async getImport(batchId: string) {
    const batch = await this.prisma.recruitmentImportBatch.findUnique({
      where: { id: batchId },
      include: {
        rows: {
          orderBy: { rowNumber: 'asc' },
        },
      },
    });

    if (!batch) {
      throw new NotFoundException('Recruitment import not found');
    }

    return {
      success: true,
      data: batch,
    };
  }

  async confirmImport(
    staffUserId: string,
    batchId: string,
    metadata: RequestMetadata,
  ) {
    const batch = await this.prisma.recruitmentImportBatch.findUnique({
      where: { id: batchId },
      include: {
        rows: {
          where: { status: RecruitmentImportRowStatus.VALID },
          orderBy: { rowNumber: 'asc' },
        },
      },
    });

    if (!batch) {
      throw new NotFoundException('Recruitment import not found');
    }

    if (batch.rows.length === 0) {
      throw new BadRequestException(
        'There are no valid rows available to import',
      );
    }

    await this.prisma.recruitmentImportBatch.update({
      where: { id: batchId },
      data: {
        status: RecruitmentImportStatus.IMPORTING,
        importStartedAt: new Date(),
      },
    });

    let importedRows = 0;
    let failedRows = 0;
    const results: Array<{
      rowNumber: number;
      status: 'IMPORTED' | 'FAILED';
      candidateId?: string;
      error?: string;
    }> = [];

    for (const row of batch.rows) {
      try {
        const raw = row.rawData as Record<string, unknown>;
        const serviceTypes = this.parseServiceTypes(
          this.stringValue(raw['Service Types']),
        );

        const candidate = await this.prisma.$transaction(async (tx) => {
          const created = await tx.caretakerCandidate.create({
            data: {
              interviewReference: String(row.interviewReference)
                .trim()
                .toUpperCase(),
              interviewAt: this.requiredDate(raw['Interview Date']),
              firstName: String(row.firstName).trim(),
              lastName: String(row.lastName).trim(),
              phone: this.normalizePhone(String(row.phone)),
              email: row.email
                ? String(row.email).trim().toLowerCase()
                : null,
              dateOfBirth: this.optionalDate(raw['Date of Birth']),
              gender: this.enumOrUndefined(raw['Gender']) as any,
              residentialLocation: this.optionalString(
                raw['Residential Location'],
              ),
              educationLevel: this.enumOrUndefined(
                raw['Education Level'],
              ) as any,
              yearsOfExperience: this.optionalInteger(
                raw['Years of Experience'],
              ),
              interviewedByName: this.optionalString(
                raw['Interviewed By'],
              ),
              interviewNotes: this.optionalString(
                raw['Interview Notes'],
              ),
              internalNotes: this.optionalString(
                raw['Internal Notes'],
              ),
              intakeSource: CandidateIntakeSource.EXCEL_IMPORT,
              importBatchId: batch.id,
              importRowId: row.id,
              duplicateReviewStatus: DuplicateReviewStatus.CLEAR,
              // Candidate v2 cutoff: imported candidates enter DRAFT and
              // requested services are not treated as approved eligibility.
              status: CandidateStatus.DRAFT,
              createdById: staffUserId,
            },
          });

          if (serviceTypes.length > 0) {
            await tx.candidateRequestedService.createMany({
              data: serviceTypes.map((serviceType) => ({
                candidateId: created.id,
                serviceType,
              })),
            });
          }

          await tx.recruitmentImportRow.update({
            where: { id: row.id },
            data: { status: RecruitmentImportRowStatus.IMPORTED },
          });

          return created;
        });

        await this.agreementImport.reconcileInterviewReference(
          candidate.interviewReference,
        );

        importedRows++;
        results.push({
          rowNumber: row.rowNumber,
          status: 'IMPORTED',
          candidateId: candidate.id,
        });
      } catch (error) {
        failedRows++;
        await this.prisma.recruitmentImportRow.update({
          where: { id: row.id },
          data: {
            status: RecruitmentImportRowStatus.FAILED,
            validationErrors: [
              error instanceof Error
                ? error.message
                : 'Unknown import error',
            ] as Prisma.InputJsonValue,
          },
        });

        results.push({
          rowNumber: row.rowNumber,
          status: 'FAILED',
          error:
            error instanceof Error
              ? error.message
              : 'Unknown import error',
        });
      }
    }

    const finalStatus =
      failedRows === 0
        ? RecruitmentImportStatus.COMPLETED
        : importedRows > 0
          ? RecruitmentImportStatus.PARTIALLY_COMPLETED
          : RecruitmentImportStatus.FAILED;

    const updated = await this.prisma.recruitmentImportBatch.update({
      where: { id: batch.id },
      data: {
        status: finalStatus,
        importedRows: {
          increment: importedRows,
        },
        failedRows: {
          increment: failedRows,
        },
        importCompletedAt: new Date(),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: staffUserId,
        action: 'CT_RECRUITMENT_IMPORT_CONFIRMED',
        entityType: 'RecruitmentImportBatch',
        entityId: batch.id,
        ipAddress: metadata.ipAddress,
        userAgent: metadata.userAgent,
        afterValues: {
          importedRows,
          failedRows,
          status: finalStatus,
        } as Prisma.InputJsonValue,
      },
    });

    return {
      success: true,
      data: updated,
      results,
    };
  }

  private parseRow(
    row: ExcelJS.Row,
    rowNumber: number,
  ): ParsedRow {
    const raw: Record<string, unknown> = {};
    this.expectedHeaders.forEach((header, index) => {
      raw[header] = this.jsonSafeCellValue(
        row.getCell(index + 1).value,
      );
    });

    return {
      rowNumber,
      interviewReference: this.stringValue(
        raw['Interview Reference'],
      ).toUpperCase(),
      interviewAt: this.optionalDate(raw['Interview Date']),
      firstName: this.stringValue(raw['First Name']),
      lastName: this.stringValue(raw['Last Name']),
      phone: this.normalizePhone(this.stringValue(raw['Phone'])),
      email:
        this.optionalString(raw['Email'])?.toLowerCase(),
      dateOfBirth: this.optionalDate(raw['Date of Birth']),
      gender: this.optionalString(raw['Gender']),
      residentialLocation: this.optionalString(
        raw['Residential Location'],
      ),
      educationLevel: this.optionalString(
        raw['Education Level'],
      ),
      yearsOfExperience: this.optionalInteger(
        raw['Years of Experience'],
      ),
      interviewedByName: this.optionalString(
        raw['Interviewed By'],
      ),
      serviceTypes: this.parseServiceTypes(
        this.stringValue(raw['Service Types']),
      ),
      interviewNotes: this.optionalString(
        raw['Interview Notes'],
      ),
      internalNotes: this.optionalString(
        raw['Internal Notes'],
      ),
      rawData: raw as Prisma.InputJsonValue,
    };
  }

  private validateParsedRow(row: ParsedRow): string[] {
    const errors: string[] = [];

    if (!row.interviewReference) {
      errors.push('Interview Reference is required');
    }
    if (!row.interviewAt) {
      errors.push('Interview Date is required');
    }
    if (!row.firstName) errors.push('First Name is required');
    if (!row.lastName) errors.push('Last Name is required');
    if (!row.phone) errors.push('Phone is required');

    if (row.email && !/^\S+@\S+\.\S+$/.test(row.email)) {
      errors.push('Email is invalid');
    }

    if (row.serviceTypes.length === 0) {
      errors.push('At least one valid Service Type is required');
    }

    return errors;
  }

  private async findDuplicate(row: ParsedRow) {
    const candidate =
      await this.prisma.caretakerCandidate.findFirst({
        where: {
          OR: [
            { interviewReference: row.interviewReference },
            { phone: row.phone },
            ...(row.email ? [{ email: row.email }] : []),
          ],
        },
        select: {
          id: true,
          interviewReference: true,
        },
      });

    if (candidate) {
      return {
        status: RecruitmentImportRowStatus.EXISTING_CANDIDATE,
        matches: [
          {
            type: 'CANDIDATE',
            id: candidate.id,
            interviewReference: candidate.interviewReference,
          },
        ] as Prisma.InputJsonValue,
      };
    }

    const user = await this.prisma.user.findFirst({
      where: {
        deletedAt: null,
        OR: [
          { phone: row.phone },
          ...(row.email ? [{ email: row.email }] : []),
        ],
      },
      include: {
        caretakerProfile: {
          select: {
            id: true,
            publicCode: true,
          },
        },
      },
    });

    if (user?.caretakerProfile) {
      return {
        status: RecruitmentImportRowStatus.EXISTING_CARETAKER,
        matches: [
          {
            type: 'CARETAKER',
            id: user.caretakerProfile.id,
            publicCode: user.caretakerProfile.publicCode,
          },
        ] as Prisma.InputJsonValue,
      };
    }

    return null;
  }

  private parseServiceTypes(value: string): ServiceType[] {
    if (!value) return [];

    const allowed = new Set(Object.values(ServiceType));
    const items = value
      .split(/[,;|]/)
      .map((item) => item.trim().toUpperCase())
      .filter(Boolean)
      .filter((item): item is ServiceType =>
        allowed.has(item as ServiceType),
      );

    return [...new Set(items)];
  }

  private cellText(value: ExcelJS.CellValue): string {
    if (value == null) return '';
    if (typeof value === 'object') {
      if ('text' in value && value.text) {
        return String(value.text).trim();
      }
      if ('result' in value && value.result != null) {
        return String(value.result).trim();
      }
    }
    return String(value).trim();
  }

  private jsonSafeCellValue(
    value: ExcelJS.CellValue,
  ): string | number | boolean | null {
    if (value == null) return null;
    if (value instanceof Date) return value.toISOString();
    if (typeof value === 'string') return value;
    if (typeof value === 'number') return value;
    if (typeof value === 'boolean') return value;
    return this.cellText(value);
  }

  private stringValue(value: unknown): string {
    return value == null ? '' : String(value).trim();
  }

  private optionalString(value: unknown): string | undefined {
    const text = this.stringValue(value);
    return text || undefined;
  }

  private optionalInteger(value: unknown): number | undefined {
    if (value == null || value === '') return undefined;
    const number = Number(value);
    return Number.isInteger(number) ? number : undefined;
  }

  private optionalDate(value: unknown): Date | undefined {
    if (!value) return undefined;
    if (value instanceof Date) return value;

    const parsed = new Date(String(value));
    return Number.isNaN(parsed.getTime()) ? undefined : parsed;
  }

  private requiredDate(value: unknown): Date {
    const parsed = this.optionalDate(value);
    if (!parsed) {
      throw new BadRequestException('Required date is invalid');
    }
    return parsed;
  }

  private enumOrUndefined(value: unknown): string | undefined {
    const text = this.optionalString(value);
    return text?.toUpperCase();
  }

  private normalizePhone(value: string): string {
    return value.trim().replace(/[\s()-]/g, '');
  }
}
