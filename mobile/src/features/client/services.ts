import type { DraftServiceType } from './drafts/ClientBookingDrafts';

export const CLIENT_SERVICES: Array<{
  type: DraftServiceType;
  title: string;
  subtitle: string;
  imageUri: string;
  tint: string;
}> = [
  {
    type: 'BABY_CARE',
    title: 'Baby Care',
    subtitle: 'Gentle, dependable care for little ones.',
    imageUri: 'https://images.unsplash.com/photo-1646593566890-530f3ef4fe2f?auto=format&fit=crop&w=1200&q=82',
    tint: 'rgba(255,235,240,0.72)',
  },
  {
    type: 'ELDERLY_CARE',
    title: 'Elderly Care',
    subtitle: 'Compassionate support and companionship.',
    imageUri: 'https://images.unsplash.com/photo-1755960749300-c4b95ebdf25d?auto=format&fit=crop&w=1200&q=82',
    tint: 'rgba(229,246,235,0.74)',
  },
  {
    type: 'SPECIAL_NEEDS_CARE',
    title: 'Special Needs Care',
    subtitle: 'Personalised support built around the individual.',
    imageUri: 'https://images.unsplash.com/photo-1783995343989-23f10b526f46?auto=format&fit=crop&w=1200&q=82',
    tint: 'rgba(236,233,255,0.76)',
  },
  {
    type: 'HOME_CARE',
    title: 'Home Care',
    subtitle: 'Practical help for everyday living at home.',
    imageUri: 'https://images.unsplash.com/photo-1784460469850-80838868f4d2?auto=format&fit=crop&w=1200&q=82',
    tint: 'rgba(255,241,222,0.74)',
  },
];

export const ACTIVITIES: Record<DraftServiceType, string[]> = {
  BABY_CARE: ['Feeding', 'Bathing', 'Diaper change', 'Play time', 'Nap time', 'Story time'],
  ELDERLY_CARE: ['Meal support', 'Mobility assistance', 'Companionship', 'Routine reminders', 'Light tidying'],
  SPECIAL_NEEDS_CARE: ['Daily routine support', 'Meal support', 'Mobility assistance', 'Supervised activity', 'Household support'],
  HOME_CARE: ['Light cleaning', 'Laundry support', 'Meal preparation', 'Tidying', 'Basic household errands'],
};

export function serviceFor(type: DraftServiceType) {
  return CLIENT_SERVICES.find(item => item.type === type)!;
}
