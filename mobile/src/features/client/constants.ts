export const CLIENT_SERVICES = [
  { type: 'BABY_CARE', title: 'Order Baby Care', subtitle: 'Trusted support for babies and young children.' },
  { type: 'ELDERLY_CARE', title: 'Order Elderly Care', subtitle: 'Daily assistance and companionship for older adults.' },
  { type: 'SPECIAL_NEEDS_CARE', title: 'Order Special Needs Care', subtitle: 'Support tailored to individual care needs.' },
  { type: 'HOME_CARE', title: 'Home Care', subtitle: 'Practical support delivered at home.' },
] as const;

export type ClientServiceType = (typeof CLIENT_SERVICES)[number]['type'];

export const ACTIVITY_SUGGESTIONS: Record<ClientServiceType, string[]> = {
  BABY_CARE: ['Feeding support', 'Supervised play', 'Prepare meal/snack', 'Change clothes', 'Help with homework'],
  ELDERLY_CARE: ['Meal support', 'Mobility assistance', 'Light housekeeping', 'Conversation/companionship', 'Routine reminders'],
  SPECIAL_NEEDS_CARE: ['Daily routine support', 'Meal support', 'Mobility assistance', 'Supervised activity', 'Household support'],
  HOME_CARE: ['Light cleaning', 'Laundry support', 'Meal preparation', 'Tidying', 'Basic household errands'],
};
