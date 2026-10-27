export type ServiceType =
  | 'BABY_CARE'
  | 'ELDERLY_CARE'
  | 'SPECIAL_NEEDS_CARE'
  | 'HOME_CARE';

export type BookingMode = 'NOW' | 'SOON' | 'SCHEDULED';

export interface CareRecipient {
  id: string;

  firstName: string;
  lastName?: string | null;

  dateOfBirth?: string | null;
  gender?: string | null;

  relationship?: string | null;

  medicalNotes?: string | null;
  allergies?: string | null;
  emergencyInstructions?: string | null;
  specialNeeds?: string | null;

  isActive: boolean;

  createdAt?: string;
  updatedAt?: string;
}

export interface CreateCareRecipientPayload {
  firstName: string;
  lastName?: string;

  dateOfBirth?: string;

  relationship?: string;

  medicalNotes?: string;
  allergies?: string;
  emergencyInstructions?: string;
  specialNeeds?: string;

  isActive?: boolean;
}

export type UpdateCareRecipientPayload =
  Partial<CreateCareRecipientPayload>;

export interface ServiceLocation {
  id: string;
  label?: string | null;
  addressText: string;
  city?: string | null;
  district?: string | null;
  region?: string | null;
  country?: string | null;
  latitude: number;
  longitude: number;
  providerPlaceId?: string | null;

  buildingName?: string | null;
  apartmentNumber?: string | null;
  landmark?: string | null;
  accessInstructions?: string | null;

  isDefault?: boolean;
  active?: boolean;
}

export interface CreateServiceLocationPayload {
  label?: string;
  addressText: string;
  city?: string;
  district?: string;
  region?: string;
  country?: string;
  latitude: number;
  longitude: number;
  providerPlaceId?: string;

  buildingName?: string;
  apartmentNumber?: string;
  landmark?: string;
  accessInstructions?: string;

  isDefault?: boolean;
  allowDuplicate?: boolean;
}

export interface CreateBookingPayload {
  serviceType: ServiceType;
  bookingMode: BookingMode;
  careRecipientId?: string;
  preferredCaretakerId?: string;
  serviceLocationId: string;
  requestedStartAt?: string;
  requestedDurationHours: number;
  activityNames?: string[];
  notes?: string;
}

export interface NearbyCaretaker {
  caretakerId: string;
  publicCode: string;
  firstName: string;
  profilePhoto?: string | null;
  rating: number;
  totalRatings: number;
  totalJobs: number;
  yearsOfExperience?: number | null;
  professionalBio?: string | null;
  availabilityStatus?: 'AVAILABLE';
  verificationStatus?: 'CARETAKE_APPROVED';
  distanceMeters: number;
  distanceLabel: string;
  approximateLocation?: {
    latitude: number;
    longitude: number;
  } | null;
}