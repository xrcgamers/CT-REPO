import { z } from 'zod';

export const CARETAKER_SERVICES = [
  'BABY_CARE',
  'ELDERLY_CARE',
  'SPECIAL_NEEDS_CARE',
  'HOME_CARE',
] as const;

const nameRegex = /^[\p{L}\p{M}]+(?:[ '\u2019-][\p{L}\p{M}]+)*$/u;

export function normalizePersonName(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('en-UG')
    .replace(
      /(^|[\s'\u2019-])\p{L}/gu,
      (letter) => letter.toLocaleUpperCase('en-UG'),
    );
}

export function normalizeUgandanPhone(value: string): string {
  const phone = value.replace(/[\s()-]/g, '');

  if (/^07\d{8}$/.test(phone)) {
    return `+256${phone.slice(1)}`;
  }

  if (/^2567\d{8}$/.test(phone)) {
    return `+${phone}`;
  }

  return phone;
}

export function normalizeInterviewReference(value: string): string {
  return value.trim().toUpperCase();
}

export const ugandanPhoneSchema = z
  .string()
  .trim()
  .transform(normalizeUgandanPhone)
  .refine(
    (value) => /^\+2567\d{8}$/.test(value),
    'Enter 07XXXXXXXX or +2567XXXXXXXX.',
  );

export const personNameSchema = z
  .string()
  .trim()
  .min(2, 'Must contain at least 2 characters.')
  .max(60, 'Must not exceed 60 characters.')
  .refine(
    (value) => nameRegex.test(value),
    'Use letters, spaces, apostrophes or hyphens only.',
  )
  .transform(normalizePersonName);

export const candidateSchema = z.object({
  interviewReference: z
    .string()
    .trim()
    .transform(normalizeInterviewReference)
    .refine(
      (value) => /^INT-\d{4}-\d{2}-\d{5}$/.test(value),
      'Use the format INT-YYYY-MM-00001.',
    ),

  interviewAt: z
    .string()
    .min(1, 'Interview date is required.')
    .refine((value) => {
      const date = new Date(`${value}T00:00:00`);
      return !Number.isNaN(date.getTime());
    }, 'Enter a valid date.')
    .refine((value) => {
      const date = new Date(`${value}T23:59:59`);
      return date <= new Date();
    }, 'Interview date cannot be in the future.'),

  firstName: personNameSchema,

  lastName: personNameSchema,

  phone: ugandanPhoneSchema,

  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, 'Email address is required.')
    .max(254, 'Email address is too long.')
    .email('Enter a valid email address.'),

  serviceTypes: z
    .array(z.enum(CARETAKER_SERVICES))
    .min(1, 'Select at least one approved service category.'),
});

export type CandidateFormInput = z.input<typeof candidateSchema>;
export type ValidCandidate = z.output<typeof candidateSchema>;