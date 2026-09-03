-- CreateEnum
CREATE TYPE "Role" AS ENUM ('CLIENT', 'CARETAKER', 'MANAGER', 'ADMIN');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'DEACTIVATED', 'PENDING_DELETION', 'SUSPENDED', 'BANNED');

-- CreateEnum
CREATE TYPE "AuthProvider" AS ENUM ('PHONE', 'EMAIL', 'APPLE', 'GOOGLE');

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE', 'OTHER');

-- CreateEnum
CREATE TYPE "EducationLevel" AS ENUM ('NONE', 'PRIMARY', 'SECONDARY', 'CERTIFICATE', 'DIPLOMA', 'DEGREE', 'MASTERS', 'PHD');

-- CreateEnum
CREATE TYPE "CaretakerStatus" AS ENUM ('INCOMPLETE_ACTIVATION', 'ACTIVE', 'TEMPORARILY_UNAVAILABLE', 'ON_JOB', 'SUSPENDED_FROM_ASSIGNMENTS', 'DEACTIVATED', 'BANNED');

-- CreateEnum
CREATE TYPE "CandidateStatus" AS ENUM ('INTERVIEW_PENDING', 'INTERVIEWED', 'NEEDS_REVIEW', 'APPROVED', 'REJECTED', 'REGISTERED');

-- CreateEnum
CREATE TYPE "AvailabilityStatus" AS ENUM ('AVAILABLE', 'TEMPORARILY_UNAVAILABLE', 'OFFLINE', 'BUSY', 'ON_JOB');

-- CreateEnum
CREATE TYPE "AvailabilityExceptionType" AS ENUM ('AVAILABLE', 'UNAVAILABLE');

-- CreateEnum
CREATE TYPE "DayOfWeek" AS ENUM ('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY');

-- CreateEnum
CREATE TYPE "ServiceType" AS ENUM ('BABY_CARE', 'ELDERLY_CARE', 'SPECIAL_NEEDS_CARE', 'HOME_CARE');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED', 'REQUIRES_RENEWAL');

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('NATIONAL_ID', 'PASSPORT_PHOTO', 'POLICE_CLEARANCE', 'MEDICAL_CERTIFICATE', 'ACADEMIC_CERTIFICATE', 'TRAINING_CERTIFICATE', 'FIRST_AID_CERT', 'CPR_CERT', 'REFERENCE_LETTER', 'OTHER');

-- CreateEnum
CREATE TYPE "BookingMode" AS ENUM ('NOW', 'SOON', 'SCHEDULED');

-- CreateEnum
CREATE TYPE "MatchingPreference" AS ENUM ('SPECIFIC_CT', 'AUTOMATIC');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'MATCHING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "BookingActivitySource" AS ENUM ('PREDEFINED', 'CUSTOM');

-- CreateEnum
CREATE TYPE "AssignmentAttemptStatus" AS ENUM ('OFFERED', 'ACCEPTED', 'DECLINED', 'TIMED_OUT', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('ACTIVE', 'RELEASED', 'CONVERTED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "AssignmentType" AS ENUM ('SPECIFIC', 'AUTOMATIC', 'MANUAL', 'RELIEF', 'PRIMARY_CONTRACT');

-- CreateEnum
CREATE TYPE "AssignmentStatus" AS ENUM ('ACTIVE', 'REPLACED', 'CANCELLED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('UPCOMING', 'CT_EN_ROUTE', 'CT_ARRIVED', 'IN_PROGRESS', 'COMPLETION_REQUESTED', 'COMPLETED', 'COMPLETED_AUTO', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SessionStartMethod" AS ENUM ('PIN', 'STAFF_OVERRIDE');

-- CreateEnum
CREATE TYPE "SessionCompletionMethod" AS ENUM ('CLIENT_CONFIRMED', 'AUTO_CONFIRMED', 'STAFF_OVERRIDE');

-- CreateEnum
CREATE TYPE "SessionExtensionStatus" AS ENUM ('REQUESTED', 'ACCEPTED', 'DECLINED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SessionActivityStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'REMOVED', 'CANNOT_PERFORM', 'REQUIRES_REVIEW');

-- CreateEnum
CREATE TYPE "SessionEventType" AS ENUM ('CT_EN_ROUTE', 'CT_ARRIVED', 'PIN_VERIFIED', 'SESSION_STARTED', 'ACTIVITY_STARTED', 'ACTIVITY_COMPLETED', 'ACTIVITY_ADDED', 'ACTIVITY_REMOVED', 'ACTIVITY_FLAGGED', 'EVIDENCE_ATTACHED', 'EXTENSION_REQUESTED', 'EXTENSION_ACCEPTED', 'EXTENSION_DECLINED', 'OVERTIME_STARTED', 'FINISH_REQUESTED', 'CLIENT_CONFIRMED_COMPLETION', 'SESSION_AUTO_COMPLETED', 'LOCATION_UPDATE', 'STAFF_OVERRIDE');

-- CreateEnum
CREATE TYPE "EvidenceType" AS ENUM ('ACTIVITY_PHOTO', 'ACTIVITY_DOCUMENT', 'ACTIVITY_NOTE_ATTACHMENT', 'OTHER');

-- CreateEnum
CREATE TYPE "EvidencePolicy" AS ENUM ('REQUIRED', 'OPTIONAL', 'DISCOURAGED', 'PROHIBITED');

-- CreateEnum
CREATE TYPE "EvidenceUploadStatus" AS ENUM ('PENDING_UPLOAD', 'UPLOADED', 'FAILED', 'REMOVED');

-- CreateEnum
CREATE TYPE "LocationPurpose" AS ENUM ('CLIENT_BOOKING', 'CT_DISCOVERY', 'CT_EN_ROUTE', 'ARRIVAL_CHECK', 'SESSION_OPERATION');

-- CreateEnum
CREATE TYPE "LocationPrecision" AS ENUM ('EXACT', 'APPROXIMATE');

-- CreateEnum
CREATE TYPE "PricingPolicyStatus" AS ENUM ('DRAFT', 'ACTIVE', 'RETIRED');

-- CreateEnum
CREATE TYPE "PriceCalculationType" AS ENUM ('HOURLY', 'CONTRACT', 'OVERTIME');

-- CreateEnum
CREATE TYPE "PricingAdjustmentType" AS ENUM ('SHORT_SESSION_PREMIUM', 'OVERTIME', 'DISCOUNT', 'MANUAL_ADJUSTMENT');

-- CreateEnum
CREATE TYPE "ContractDuration" AS ENUM ('ONE_MONTH', 'TWO_MONTHS', 'THREE_MONTHS');

-- CreateEnum
CREATE TYPE "ContractFrequency" AS ENUM ('THREE_DAYS_WEEK', 'FIVE_DAYS_WEEK');

-- CreateEnum
CREATE TYPE "ContractStatus" AS ENUM ('DRAFT', 'PENDING_CT_CONFIRMATION', 'PENDING_CLIENT_ACCEPTANCE', 'ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED', 'TERMINATED');

-- CreateEnum
CREATE TYPE "ContractSessionStatus" AS ENUM ('SCHEDULED', 'CLIENT_CONFIRMED', 'TIME_CHANGE_REQUESTED', 'RELIEF_REQUESTED', 'RELIEF_MATCHING', 'CONFIRMED', 'CANCELLED_BY_CLIENT', 'SERVICE_FAILURE', 'COMPLETED');

-- CreateEnum
CREATE TYPE "ContractAmendmentType" AS ENUM ('DAYS', 'HOURS', 'LOCATION', 'PRIMARY_CARETAKER', 'OTHER');

-- CreateEnum
CREATE TYPE "ContractAmendmentStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ContractCompensationType" AS ENUM ('REPLACEMENT_SESSION', 'CONTRACT_CREDIT', 'CASH_REFUND');

-- CreateEnum
CREATE TYPE "CompensationStatus" AS ENUM ('REQUESTED', 'APPROVED', 'REJECTED', 'APPLIED', 'PAID', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ContractFailureReason" AS ENUM ('CLIENT_CANCELLED', 'CT_UNAVAILABLE_RELIEF_PROVIDED', 'CT_UNAVAILABLE_NO_RELIEF', 'CARETAKE_SERVICE_FAILURE', 'CLIENT_NO_SHOW', 'CT_NO_SHOW', 'EMERGENCY_CANCELLATION');

-- CreateEnum
CREATE TYPE "PhysicalPaymentStatus" AS ENUM ('DECLARED_BY_CLIENT', 'PARTIALLY_CONFIRMED', 'CONFIRMED_RECEIVED', 'DISPUTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CommissionStatus" AS ENUM ('NOT_DUE', 'DUE', 'PAYMENT_PENDING', 'PAID', 'OVERDUE', 'WAIVED', 'DISPUTED');

-- CreateEnum
CREATE TYPE "TransactionProvider" AS ENUM ('FLUTTERWAVE');

-- CreateEnum
CREATE TYPE "TransactionStatus" AS ENUM ('CREATED', 'PENDING', 'SUCCESSFUL', 'FAILED', 'CANCELLED', 'PENDING_VERIFICATION');

-- CreateEnum
CREATE TYPE "LedgerEntryType" AS ENUM ('CT_EARNING', 'PHYSICAL_PAYMENT', 'COMMISSION_DUE', 'COMMISSION_PAYMENT', 'CONTRACT_CREDIT', 'REFUND', 'COMPENSATION', 'ADJUSTMENT', 'REVERSAL');

-- CreateEnum
CREATE TYPE "LedgerDirection" AS ENUM ('DEBIT', 'CREDIT');

-- CreateEnum
CREATE TYPE "ComplaintStatus" AS ENUM ('OPEN', 'UNDER_REVIEW', 'AWAITING_CLIENT', 'AWAITING_CARETAKER', 'RESOLVED', 'CLOSED');

-- CreateEnum
CREATE TYPE "IncidentSeverity" AS ENUM ('LOW', 'MODERATE', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "IncidentStatus" AS ENUM ('OPEN', 'UNDER_REVIEW', 'ACTION_REQUIRED', 'RESOLVED', 'CLOSED');

-- CreateEnum
CREATE TYPE "IncidentType" AS ENUM ('SAFETY', 'MEDICAL', 'INJURY', 'ABUSE_OR_NEGLECT', 'PROPERTY_DAMAGE', 'THEFT', 'HARASSMENT', 'CT_NO_SHOW', 'CLIENT_NO_SHOW', 'SERVICE_QUALITY', 'OTHER');

-- CreateEnum
CREATE TYPE "ConversationStatus" AS ENUM ('ACTIVE', 'READ_ONLY', 'CLOSED');

-- CreateEnum
CREATE TYPE "MessageType" AS ENUM ('TEXT', 'SYSTEM', 'QUICK_REPLY');

-- CreateEnum
CREATE TYPE "MessageSenderType" AS ENUM ('CLIENT', 'CARETAKER', 'STAFF', 'SYSTEM');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('IN_APP', 'PUSH', 'SMS', 'EMAIL');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('BOOKING_SUBMITTED', 'BOOKING_MATCHING', 'BOOKING_CONFIRMED', 'BOOKING_CANCELLED', 'ASSIGNMENT_OFFER', 'ASSIGNMENT_ACCEPTED', 'ASSIGNMENT_DECLINED', 'SESSION_REMINDER', 'CT_EN_ROUTE', 'CT_ARRIVED', 'SESSION_STARTED', 'SESSION_COMPLETION_REQUESTED', 'SESSION_COMPLETED', 'CONTRACT_CREATED', 'CONTRACT_ACTION_REQUIRED', 'CONTRACT_SESSION_REMINDER', 'CONTRACT_RELIEF_REQUIRED', 'CONTRACT_PAYMENT_REMINDER', 'PHYSICAL_PAYMENT_DECLARED', 'PHYSICAL_PAYMENT_CONFIRMED', 'COMMISSION_DUE', 'COMMISSION_OVERDUE', 'COMMISSION_PAID', 'COMPLAINT_UPDATE', 'INCIDENT_ALERT', 'DOCUMENT_EXPIRING', 'DOCUMENT_EXPIRED', 'ACCOUNT_SECURITY', 'SYSTEM');

-- CreateEnum
CREATE TYPE "OTPType" AS ENUM ('LOGIN', 'VERIFY_PHONE', 'VERIFY_EMAIL', 'RESET_PASSWORD', 'STAFF_MFA', 'CARETAKER_ACTIVATION', 'ACCOUNT_RECOVERY');

-- CreateEnum
CREATE TYPE "StaffPermission" AS ENUM ('CT_REGISTER', 'CT_EDIT', 'CT_SUSPEND', 'BOOKING_OVERRIDE', 'MATCHING_MANAGE', 'INCIDENT_REVIEW', 'COMPLAINT_MANAGE', 'CONTRACT_MANAGE', 'PAYMENT_DISPUTE_MANAGE', 'COMPENSATION_MANAGE', 'PRICING_MANAGE', 'STAFF_MANAGE', 'SERVICE_REGION_MANAGE', 'SYSTEM_CONFIG_MANAGE', 'AUDIT_VIEW');

-- CreateEnum
CREATE TYPE "StaffProfileStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'DEACTIVATED');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "appleId" TEXT,
    "googleId" TEXT,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "dateOfBirth" TIMESTAMP(3),
    "profilePhoto" TEXT,
    "bio" TEXT,
    "passwordHash" TEXT,
    "authProviders" "AuthProvider"[],
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "phoneVerified" BOOLEAN NOT NULL DEFAULT false,
    "role" "Role" NOT NULL DEFAULT 'CLIENT',
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "preferredLanguage" TEXT NOT NULL DEFAULT 'en',
    "notificationsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "marketingEmails" BOOLEAN NOT NULL DEFAULT false,
    "smsNotifications" BOOLEAN NOT NULL DEFAULT true,
    "pushNotifications" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMP(3),
    "lastLoginMethod" TEXT,
    "loginAttempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "deactivatedAt" TIMESTAMP(3),
    "deletionRequestedAt" TIMESTAMP(3),
    "deletionScheduledFor" TIMESTAMP(3),
    "anonymizedAt" TIMESTAMP(3),
    "suspensionReason" TEXT,
    "banReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "client_profiles" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "address" TEXT,
    "city" TEXT,
    "district" TEXT,
    "preferredGender" "Gender",
    "emergencyContact" TEXT,
    "emergencyPhone" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "client_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "caretaker_candidates" (
    "id" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "dateOfBirth" TIMESTAMP(3),
    "gender" "Gender",
    "residentialLocation" TEXT,
    "educationLevel" "EducationLevel",
    "yearsOfExperience" INTEGER,
    "communicationAssessment" TEXT,
    "professionalismAssessment" TEXT,
    "safetyAssessment" TEXT,
    "experienceAssessment" TEXT,
    "documentAssessment" TEXT,
    "interviewNotes" TEXT,
    "internalNotes" TEXT,
    "status" "CandidateStatus" NOT NULL DEFAULT 'INTERVIEW_PENDING',
    "interviewAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "rejectedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "convertedCaretakerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "caretaker_candidates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "caretaker_profiles" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "publicCode" TEXT NOT NULL,
    "gender" "Gender",
    "nationality" TEXT,
    "residentialLocation" TEXT,
    "emergencyContact" TEXT,
    "emergencyPhone" TEXT,
    "nationalIdNumber" TEXT,
    "tinNumber" TEXT,
    "educationLevel" "EducationLevel",
    "nursingBackground" BOOLEAN NOT NULL DEFAULT false,
    "yearsOfExperience" INTEGER NOT NULL DEFAULT 0,
    "professionalBio" TEXT,
    "rating" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalRatings" INTEGER NOT NULL DEFAULT 0,
    "totalJobs" INTEGER NOT NULL DEFAULT 0,
    "totalHours" INTEGER NOT NULL DEFAULT 0,
    "completionRate" DOUBLE PRECISION NOT NULL DEFAULT 100,
    "availabilityStatus" "AvailabilityStatus" NOT NULL DEFAULT 'OFFLINE',
    "operationalStatus" "CaretakerStatus" NOT NULL DEFAULT 'INCOMPLETE_ACTIVATION',
    "registeredById" TEXT NOT NULL,
    "registeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "activatedAt" TIMESTAMP(3),
    "internalNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "caretaker_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "caretaker_services" (
    "id" TEXT NOT NULL,
    "caretakerId" TEXT NOT NULL,
    "serviceType" "ServiceType" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "approvedById" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "caretaker_services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "caretaker_languages" (
    "id" TEXT NOT NULL,
    "caretakerId" TEXT NOT NULL,
    "languageCode" TEXT NOT NULL,
    "languageName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "caretaker_languages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "availability_rules" (
    "id" TEXT NOT NULL,
    "caretakerId" TEXT NOT NULL,
    "dayOfWeek" "DayOfWeek" NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "effectiveFrom" TIMESTAMP(3),
    "effectiveUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "availability_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "availability_exceptions" (
    "id" TEXT NOT NULL,
    "caretakerId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "type" "AvailabilityExceptionType" NOT NULL,
    "startTime" TEXT,
    "endTime" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "availability_exceptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "caretaker_documents" (
    "id" TEXT NOT NULL,
    "caretakerId" TEXT NOT NULL,
    "type" "DocumentType" NOT NULL,
    "storageKey" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT,
    "fileSize" INTEGER,
    "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'PENDING',
    "verifiedById" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "verificationNotes" TEXT,
    "issuedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "caretaker_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_locations" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "serviceRegionId" TEXT,
    "label" TEXT,
    "addressText" TEXT NOT NULL,
    "city" TEXT,
    "district" TEXT,
    "region" TEXT,
    "country" TEXT NOT NULL DEFAULT 'Uganda',
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "providerPlaceId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "service_locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_regions" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "country" TEXT NOT NULL DEFAULT 'Uganda',
    "boundaryGeoJson" JSONB,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "service_regions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" TEXT NOT NULL,
    "publicCode" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "serviceType" "ServiceType" NOT NULL,
    "bookingMode" "BookingMode" NOT NULL,
    "matchingPreference" "MatchingPreference" NOT NULL,
    "preferredCaretakerId" TEXT,
    "careRecipientId" TEXT,
    "requestedStartAt" TIMESTAMP(3) NOT NULL,
    "requestedDurationMinutes" INTEGER NOT NULL,
    "serviceLocationId" TEXT NOT NULL,
    "specialInstructions" TEXT,
    "preferredGender" "Gender",
    "preferredLanguage" TEXT,
    "status" "BookingStatus" NOT NULL DEFAULT 'DRAFT',
    "pricingSnapshotId" TEXT,
    "contractId" TEXT,
    "contractSessionId" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "cancellationReason" TEXT,
    "cancelledById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_activities" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "source" "BookingActivitySource" NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT NOT NULL,
    "removedAt" TIMESTAMP(3),
    "removedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "booking_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assignment_attempts" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "caretakerId" TEXT NOT NULL,
    "sequenceNumber" INTEGER NOT NULL,
    "matchingRound" INTEGER NOT NULL DEFAULT 1,
    "status" "AssignmentAttemptStatus" NOT NULL DEFAULT 'OFFERED',
    "offeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "respondedAt" TIMESTAMP(3),
    "distanceMeters" INTEGER,
    "estimatedTravelMinutes" INTEGER,
    "matchingScore" DOUBLE PRECISION,
    "matchingDetails" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assignment_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "caretaker_reservations" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "caretakerId" TEXT NOT NULL,
    "assignmentAttemptId" TEXT NOT NULL,
    "scheduledStartAt" TIMESTAMP(3) NOT NULL,
    "scheduledEndAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'ACTIVE',
    "releasedAt" TIMESTAMP(3),
    "convertedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "caretaker_reservations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "care_recipients" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT,
    "dateOfBirth" TIMESTAMP(3),
    "gender" "Gender",
    "relationship" TEXT,
    "medicalNotes" TEXT,
    "allergies" TEXT,
    "emergencyInstructions" TEXT,
    "specialNeeds" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "care_recipients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "caretaker_assignments" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "caretakerId" TEXT NOT NULL,
    "type" "AssignmentType" NOT NULL,
    "status" "AssignmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "scheduledStartAt" TIMESTAMP(3) NOT NULL,
    "scheduledEndAt" TIMESTAMP(3) NOT NULL,
    "replacedAssignmentId" TEXT,
    "assignedByStaffId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "caretaker_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "publicCode" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "caretakerId" TEXT NOT NULL,
    "status" "SessionStatus" NOT NULL DEFAULT 'UPCOMING',
    "scheduledStartAt" TIMESTAMP(3) NOT NULL,
    "scheduledEndAt" TIMESTAMP(3) NOT NULL,
    "enRouteAt" TIMESTAMP(3),
    "arrivedAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "finishRequestedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "startMethod" "SessionStartMethod",
    "completionMethod" "SessionCompletionMethod",
    "actualWorkedSeconds" INTEGER,
    "overtimeStartedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_extensions" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "requestedMinutes" INTEGER NOT NULL,
    "proposedAdditionalAmount" INTEGER,
    "status" "SessionExtensionStatus" NOT NULL DEFAULT 'REQUESTED',
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedById" TEXT,
    "respondedAt" TIMESTAMP(3),
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "session_extensions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_pins" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "pinHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 5,
    "lockedUntil" TIMESTAMP(3),
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "session_pins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_activities" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "sourceBookingActivityId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "SessionActivityStatus" NOT NULL DEFAULT 'PENDING',
    "createdById" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "removedAt" TIMESTAMP(3),
    "removedById" TEXT,
    "removalReason" TEXT,
    "flaggedAt" TIMESTAMP(3),
    "flaggedById" TEXT,
    "flagReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "session_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_events" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "clientEventId" TEXT,
    "type" "SessionEventType" NOT NULL,
    "actorId" TEXT,
    "metadata" JSONB,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "serverReceivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdOffline" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "session_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evidence" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "activityId" TEXT,
    "uploadedById" TEXT NOT NULL,
    "type" "EvidenceType" NOT NULL,
    "policy" "EvidencePolicy" NOT NULL DEFAULT 'OPTIONAL',
    "uploadStatus" "EvidenceUploadStatus" NOT NULL DEFAULT 'PENDING_UPLOAD',
    "storageKey" TEXT,
    "mimeType" TEXT,
    "fileSize" INTEGER,
    "capturedAt" TIMESTAMP(3),
    "uploadedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "location_events" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "bookingId" TEXT,
    "sessionId" TEXT,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "accuracyMeters" DOUBLE PRECISION,
    "purpose" "LocationPurpose" NOT NULL,
    "precision" "LocationPrecision" NOT NULL DEFAULT 'EXACT',
    "capturedAt" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "location_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pricing_policies" (
    "id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "PricingPolicyStatus" NOT NULL DEFAULT 'DRAFT',
    "currency" TEXT NOT NULL DEFAULT 'UGX',
    "standardHourlyRate" INTEGER NOT NULL DEFAULT 7000,
    "minimumBookingMinutes" INTEGER NOT NULL DEFAULT 60,
    "shortSessionRules" JSONB,
    "threeDayWeeklyRate" INTEGER NOT NULL DEFAULT 110000,
    "fiveDayWeeklyRate" INTEGER NOT NULL DEFAULT 150000,
    "contractMinimumDailyMinutes" INTEGER NOT NULL DEFAULT 240,
    "normalPaidDailyMinutes" INTEGER NOT NULL DEFAULT 480,
    "freeDailyThresholdMinutes" INTEGER NOT NULL DEFAULT 540,
    "contractOvertimeHourlyRate" INTEGER,
    "commissionPercent" DECIMAL(5,2),
    "effectiveFrom" TIMESTAMP(3),
    "effectiveUntil" TIMESTAMP(3),
    "notes" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pricing_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pricing_snapshots" (
    "id" TEXT NOT NULL,
    "pricingPolicyId" TEXT NOT NULL,
    "calculationType" "PriceCalculationType" NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'UGX',
    "baseAmount" INTEGER NOT NULL,
    "adjustmentsAmount" INTEGER NOT NULL DEFAULT 0,
    "finalAmount" INTEGER NOT NULL,
    "durationMinutes" INTEGER,
    "appliedHourlyRate" INTEGER,
    "calculationDetails" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pricing_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pricing_adjustments" (
    "id" TEXT NOT NULL,
    "pricingSnapshotId" TEXT NOT NULL,
    "type" "PricingAdjustmentType" NOT NULL,
    "amount" INTEGER NOT NULL,
    "description" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pricing_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contracts" (
    "id" TEXT NOT NULL,
    "publicCode" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "serviceType" "ServiceType" NOT NULL,
    "primaryCaretakerId" TEXT,
    "duration" "ContractDuration" NOT NULL,
    "frequency" "ContractFrequency" NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "dailyDurationMinutes" INTEGER NOT NULL,
    "serviceLocationId" TEXT NOT NULL,
    "specialInstructions" TEXT,
    "status" "ContractStatus" NOT NULL DEFAULT 'DRAFT',
    "pricingSnapshotId" TEXT,
    "termsVersion" TEXT NOT NULL,
    "clientAcceptedAt" TIMESTAMP(3),
    "clientAcceptedIp" TEXT,
    "clientAcceptedDevice" TEXT,
    "caretakerAcceptedAt" TIMESTAMP(3),
    "activatedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "cancellationReason" TEXT,
    "terminatedAt" TIMESTAMP(3),
    "terminationReason" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contracts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_schedule_days" (
    "id" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "dayOfWeek" "DayOfWeek" NOT NULL,
    "startTime" TEXT NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contract_schedule_days_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_sessions" (
    "id" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "scheduleDayId" TEXT,
    "serviceDate" TIMESTAMP(3) NOT NULL,
    "scheduledStartAt" TIMESTAMP(3) NOT NULL,
    "scheduledEndAt" TIMESTAMP(3) NOT NULL,
    "assignedCaretakerId" TEXT,
    "isReliefCaretaker" BOOLEAN NOT NULL DEFAULT false,
    "status" "ContractSessionStatus" NOT NULL DEFAULT 'SCHEDULED',
    "clientConfirmedComingAt" TIMESTAMP(3),
    "clientCancelledAt" TIMESTAMP(3),
    "clientCancellationReason" TEXT,
    "timeChangeRequestedAt" TIMESTAMP(3),
    "requestedStartAt" TIMESTAMP(3),
    "timeChangeAcceptedAt" TIMESTAMP(3),
    "reliefRequestedAt" TIMESTAMP(3),
    "reliefApprovedAt" TIMESTAMP(3),
    "failureReason" "ContractFailureReason",
    "reminder24hSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contract_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_amendments" (
    "id" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "type" "ContractAmendmentType" NOT NULL,
    "requestedById" TEXT NOT NULL,
    "previousValues" JSONB NOT NULL,
    "proposedValues" JSONB NOT NULL,
    "reason" TEXT,
    "status" "ContractAmendmentStatus" NOT NULL DEFAULT 'PENDING',
    "clientAcknowledgedAt" TIMESTAMP(3),
    "caretakerAcknowledgedAt" TIMESTAMP(3),
    "approvedByStaffId" TEXT,
    "approvedAt" TIMESTAMP(3),
    "effectiveFrom" TIMESTAMP(3),
    "rejectedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contract_amendments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_billing_periods" (
    "id" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "periodNumber" INTEGER NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "baseAmount" INTEGER NOT NULL,
    "creditAmount" INTEGER NOT NULL DEFAULT 0,
    "amountDue" INTEGER NOT NULL,
    "amountConfirmedReceived" INTEGER NOT NULL DEFAULT 0,
    "outstandingAmount" INTEGER NOT NULL,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contract_billing_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_compensations" (
    "id" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "contractSessionId" TEXT,
    "failureReason" "ContractFailureReason" NOT NULL,
    "type" "ContractCompensationType" NOT NULL,
    "requestedAmount" INTEGER,
    "approvedAmount" INTEGER,
    "replacementDate" TIMESTAMP(3),
    "status" "CompensationStatus" NOT NULL DEFAULT 'REQUESTED',
    "requestedById" TEXT NOT NULL,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "reason" TEXT,
    "appliedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contract_compensations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "physical_payment_records" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT,
    "contractBillingPeriodId" TEXT,
    "clientId" TEXT NOT NULL,
    "caretakerId" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'UGX',
    "expectedAmount" INTEGER NOT NULL,
    "declaredAmount" INTEGER NOT NULL,
    "confirmedReceivedAmount" INTEGER NOT NULL DEFAULT 0,
    "status" "PhysicalPaymentStatus" NOT NULL DEFAULT 'DECLARED_BY_CLIENT',
    "declaredByClientAt" TIMESTAMP(3) NOT NULL,
    "caretakerConfirmedAt" TIMESTAMP(3),
    "disputedAt" TIMESTAMP(3),
    "disputeReason" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "physical_payment_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commission_obligations" (
    "id" TEXT NOT NULL,
    "caretakerId" TEXT NOT NULL,
    "physicalPaymentRecordId" TEXT,
    "contractBillingPeriodId" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'UGX',
    "sourceAmount" INTEGER NOT NULL,
    "commissionRate" DECIMAL(5,2) NOT NULL,
    "amountDue" INTEGER NOT NULL,
    "amountPaid" INTEGER NOT NULL DEFAULT 0,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "status" "CommissionStatus" NOT NULL DEFAULT 'DUE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "commission_obligations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_transactions" (
    "id" TEXT NOT NULL,
    "publicCode" TEXT NOT NULL,
    "caretakerId" TEXT NOT NULL,
    "provider" "TransactionProvider" NOT NULL DEFAULT 'FLUTTERWAVE',
    "providerTransactionId" TEXT,
    "providerReference" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'UGX',
    "amount" INTEGER NOT NULL,
    "status" "TransactionStatus" NOT NULL DEFAULT 'CREATED',
    "checkoutUrl" TEXT,
    "initiatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "verifiedAt" TIMESTAMP(3),
    "providerPayload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_transaction_items" (
    "id" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "commissionObligationId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_transaction_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_entries" (
    "id" TEXT NOT NULL,
    "entryType" "LedgerEntryType" NOT NULL,
    "direction" "LedgerDirection" NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'UGX',
    "amount" INTEGER NOT NULL,
    "userId" TEXT,
    "bookingId" TEXT,
    "sessionId" TEXT,
    "contractId" TEXT,
    "physicalPaymentId" TEXT,
    "commissionObligationId" TEXT,
    "paymentTransactionId" TEXT,
    "reversalOfEntryId" TEXT,
    "description" TEXT NOT NULL,
    "metadata" JSONB,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feedback" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "caretakerId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "editableUntil" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "complaints" (
    "id" TEXT NOT NULL,
    "publicCode" TEXT NOT NULL,
    "sessionId" TEXT,
    "bookingId" TEXT,
    "complainantId" TEXT NOT NULL,
    "caretakerId" TEXT,
    "subject" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" "ComplaintStatus" NOT NULL DEFAULT 'OPEN',
    "assignedStaffId" TEXT,
    "caretakerResponse" TEXT,
    "caretakerRespondedAt" TIMESTAMP(3),
    "resolution" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "complaints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "complaint_evidence" (
    "id" TEXT NOT NULL,
    "complaintId" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "fileName" TEXT,
    "mimeType" TEXT,
    "fileSize" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "complaint_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "incidents" (
    "id" TEXT NOT NULL,
    "publicCode" TEXT NOT NULL,
    "sessionId" TEXT,
    "bookingId" TEXT,
    "reporterId" TEXT NOT NULL,
    "caretakerId" TEXT,
    "clientId" TEXT,
    "type" "IncidentType" NOT NULL,
    "severity" "IncidentSeverity" NOT NULL DEFAULT 'MODERATE',
    "description" TEXT NOT NULL,
    "immediateActionTaken" TEXT,
    "status" "IncidentStatus" NOT NULL DEFAULT 'OPEN',
    "assignedStaffId" TEXT,
    "resolution" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "incidents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "incident_evidence" (
    "id" TEXT NOT NULL,
    "incidentId" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "fileName" TEXT,
    "mimeType" TEXT,
    "fileSize" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "incident_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversations" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "caretakerId" TEXT NOT NULL,
    "status" "ConversationStatus" NOT NULL DEFAULT 'ACTIVE',
    "writableUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "senderId" TEXT,
    "senderType" "MessageSenderType" NOT NULL,
    "type" "MessageType" NOT NULL DEFAULT 'TEXT',
    "body" TEXT NOT NULL,
    "metadata" JSONB,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "channel" "NotificationChannel" NOT NULL DEFAULT 'IN_APP',
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "data" JSONB,
    "referenceType" TEXT,
    "referenceId" TEXT,
    "actionRequired" BOOLEAN NOT NULL DEFAULT false,
    "readAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "scheduledFor" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_sessions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "refreshTokenHash" TEXT NOT NULL,
    "deviceId" TEXT,
    "deviceName" TEXT,
    "platform" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "otps" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "destination" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "type" "OTPType" NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 5,
    "lockedUntil" TIMESTAMP(3),
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "otps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "devices" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "pushToken" TEXT,
    "appVersion" TEXT,
    "osVersion" TEXT,
    "deviceModel" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastActiveAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_profiles" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "StaffProfileStatus" NOT NULL DEFAULT 'ACTIVE',
    "jobTitle" TEXT,
    "requiresMfa" BOOLEAN NOT NULL DEFAULT true,
    "mfaEnabledAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "staff_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_permission_assignments" (
    "id" TEXT NOT NULL,
    "staffProfileId" TEXT NOT NULL,
    "permission" "StaffPermission" NOT NULL,
    "grantedById" TEXT NOT NULL,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "staff_permission_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_configs" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "description" TEXT,
    "category" TEXT NOT NULL,
    "public" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "system_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_tickets" (
    "id" TEXT NOT NULL,
    "publicCode" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT,
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "assignedStaffId" TEXT,
    "resolution" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "actorRole" "Role",
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "reason" TEXT,
    "requestId" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "deviceId" TEXT,
    "beforeValues" JSONB,
    "afterValues" JSONB,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "login_history" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "method" TEXT NOT NULL,
    "success" BOOLEAN NOT NULL,
    "failureReason" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_appleId_key" ON "users"("appleId");

-- CreateIndex
CREATE UNIQUE INDEX "users_googleId_key" ON "users"("googleId");

-- CreateIndex
CREATE INDEX "users_phone_idx" ON "users"("phone");

-- CreateIndex
CREATE INDEX "users_email_idx" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_role_idx" ON "users"("role");

-- CreateIndex
CREATE INDEX "users_status_idx" ON "users"("status");

-- CreateIndex
CREATE INDEX "users_deletionScheduledFor_idx" ON "users"("deletionScheduledFor");

-- CreateIndex
CREATE INDEX "users_createdAt_idx" ON "users"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "client_profiles_userId_key" ON "client_profiles"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "caretaker_candidates_convertedCaretakerId_key" ON "caretaker_candidates"("convertedCaretakerId");

-- CreateIndex
CREATE INDEX "caretaker_candidates_status_idx" ON "caretaker_candidates"("status");

-- CreateIndex
CREATE INDEX "caretaker_candidates_phone_idx" ON "caretaker_candidates"("phone");

-- CreateIndex
CREATE INDEX "caretaker_candidates_createdAt_idx" ON "caretaker_candidates"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "caretaker_profiles_userId_key" ON "caretaker_profiles"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "caretaker_profiles_publicCode_key" ON "caretaker_profiles"("publicCode");

-- CreateIndex
CREATE INDEX "caretaker_profiles_publicCode_idx" ON "caretaker_profiles"("publicCode");

-- CreateIndex
CREATE INDEX "caretaker_profiles_operationalStatus_idx" ON "caretaker_profiles"("operationalStatus");

-- CreateIndex
CREATE INDEX "caretaker_profiles_availabilityStatus_idx" ON "caretaker_profiles"("availabilityStatus");

-- CreateIndex
CREATE INDEX "caretaker_profiles_rating_idx" ON "caretaker_profiles"("rating");

-- CreateIndex
CREATE INDEX "caretaker_services_serviceType_active_idx" ON "caretaker_services"("serviceType", "active");

-- CreateIndex
CREATE UNIQUE INDEX "caretaker_services_caretakerId_serviceType_key" ON "caretaker_services"("caretakerId", "serviceType");

-- CreateIndex
CREATE UNIQUE INDEX "caretaker_languages_caretakerId_languageCode_key" ON "caretaker_languages"("caretakerId", "languageCode");

-- CreateIndex
CREATE INDEX "availability_rules_caretakerId_dayOfWeek_idx" ON "availability_rules"("caretakerId", "dayOfWeek");

-- CreateIndex
CREATE INDEX "availability_rules_active_idx" ON "availability_rules"("active");

-- CreateIndex
CREATE INDEX "availability_exceptions_caretakerId_date_idx" ON "availability_exceptions"("caretakerId", "date");

-- CreateIndex
CREATE INDEX "caretaker_documents_caretakerId_idx" ON "caretaker_documents"("caretakerId");

-- CreateIndex
CREATE INDEX "caretaker_documents_type_idx" ON "caretaker_documents"("type");

-- CreateIndex
CREATE INDEX "caretaker_documents_verificationStatus_idx" ON "caretaker_documents"("verificationStatus");

-- CreateIndex
CREATE INDEX "caretaker_documents_expiresAt_idx" ON "caretaker_documents"("expiresAt");

-- CreateIndex
CREATE INDEX "service_locations_ownerId_idx" ON "service_locations"("ownerId");

-- CreateIndex
CREATE INDEX "service_locations_serviceRegionId_idx" ON "service_locations"("serviceRegionId");

-- CreateIndex
CREATE INDEX "service_locations_city_idx" ON "service_locations"("city");

-- CreateIndex
CREATE INDEX "service_locations_district_idx" ON "service_locations"("district");

-- CreateIndex
CREATE INDEX "service_regions_active_idx" ON "service_regions"("active");

-- CreateIndex
CREATE INDEX "service_regions_country_idx" ON "service_regions"("country");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_publicCode_key" ON "bookings"("publicCode");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_pricingSnapshotId_key" ON "bookings"("pricingSnapshotId");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_contractSessionId_key" ON "bookings"("contractSessionId");

-- CreateIndex
CREATE INDEX "bookings_clientId_idx" ON "bookings"("clientId");

-- CreateIndex
CREATE INDEX "bookings_status_idx" ON "bookings"("status");

-- CreateIndex
CREATE INDEX "bookings_serviceType_idx" ON "bookings"("serviceType");

-- CreateIndex
CREATE INDEX "bookings_bookingMode_idx" ON "bookings"("bookingMode");

-- CreateIndex
CREATE INDEX "bookings_careRecipientId_idx" ON "bookings"("careRecipientId");

-- CreateIndex
CREATE INDEX "bookings_requestedStartAt_idx" ON "bookings"("requestedStartAt");

-- CreateIndex
CREATE INDEX "bookings_preferredCaretakerId_idx" ON "bookings"("preferredCaretakerId");

-- CreateIndex
CREATE INDEX "bookings_contractId_idx" ON "bookings"("contractId");

-- CreateIndex
CREATE INDEX "booking_activities_bookingId_idx" ON "booking_activities"("bookingId");

-- CreateIndex
CREATE INDEX "booking_activities_createdAt_idx" ON "booking_activities"("createdAt");

-- CreateIndex
CREATE INDEX "assignment_attempts_bookingId_status_idx" ON "assignment_attempts"("bookingId", "status");

-- CreateIndex
CREATE INDEX "assignment_attempts_caretakerId_status_idx" ON "assignment_attempts"("caretakerId", "status");

-- CreateIndex
CREATE INDEX "assignment_attempts_expiresAt_idx" ON "assignment_attempts"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "assignment_attempts_bookingId_sequenceNumber_key" ON "assignment_attempts"("bookingId", "sequenceNumber");

-- CreateIndex
CREATE UNIQUE INDEX "caretaker_reservations_assignmentAttemptId_key" ON "caretaker_reservations"("assignmentAttemptId");

-- CreateIndex
CREATE INDEX "caretaker_reservations_caretakerId_status_idx" ON "caretaker_reservations"("caretakerId", "status");

-- CreateIndex
CREATE INDEX "caretaker_reservations_scheduledStartAt_scheduledEndAt_idx" ON "caretaker_reservations"("scheduledStartAt", "scheduledEndAt");

-- CreateIndex
CREATE INDEX "caretaker_reservations_expiresAt_idx" ON "caretaker_reservations"("expiresAt");

-- CreateIndex
CREATE INDEX "care_recipients_clientId_idx" ON "care_recipients"("clientId");

-- CreateIndex
CREATE INDEX "care_recipients_clientId_isActive_idx" ON "care_recipients"("clientId", "isActive");

-- CreateIndex
CREATE INDEX "caretaker_assignments_bookingId_status_idx" ON "caretaker_assignments"("bookingId", "status");

-- CreateIndex
CREATE INDEX "caretaker_assignments_caretakerId_status_idx" ON "caretaker_assignments"("caretakerId", "status");

-- CreateIndex
CREATE INDEX "caretaker_assignments_scheduledStartAt_scheduledEndAt_idx" ON "caretaker_assignments"("scheduledStartAt", "scheduledEndAt");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_publicCode_key" ON "sessions"("publicCode");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_bookingId_key" ON "sessions"("bookingId");

-- CreateIndex
CREATE INDEX "sessions_clientId_idx" ON "sessions"("clientId");

-- CreateIndex
CREATE INDEX "sessions_caretakerId_idx" ON "sessions"("caretakerId");

-- CreateIndex
CREATE INDEX "sessions_status_idx" ON "sessions"("status");

-- CreateIndex
CREATE INDEX "sessions_scheduledStartAt_idx" ON "sessions"("scheduledStartAt");

-- CreateIndex
CREATE INDEX "session_extensions_sessionId_idx" ON "session_extensions"("sessionId");

-- CreateIndex
CREATE INDEX "session_extensions_status_idx" ON "session_extensions"("status");

-- CreateIndex
CREATE INDEX "session_extensions_requestedAt_idx" ON "session_extensions"("requestedAt");

-- CreateIndex
CREATE UNIQUE INDEX "session_pins_sessionId_key" ON "session_pins"("sessionId");

-- CreateIndex
CREATE INDEX "session_pins_expiresAt_idx" ON "session_pins"("expiresAt");

-- CreateIndex
CREATE INDEX "session_activities_sessionId_idx" ON "session_activities"("sessionId");

-- CreateIndex
CREATE INDEX "session_activities_status_idx" ON "session_activities"("status");

-- CreateIndex
CREATE UNIQUE INDEX "session_events_clientEventId_key" ON "session_events"("clientEventId");

-- CreateIndex
CREATE INDEX "session_events_sessionId_occurredAt_idx" ON "session_events"("sessionId", "occurredAt");

-- CreateIndex
CREATE INDEX "session_events_type_idx" ON "session_events"("type");

-- CreateIndex
CREATE INDEX "evidence_sessionId_idx" ON "evidence"("sessionId");

-- CreateIndex
CREATE INDEX "evidence_activityId_idx" ON "evidence"("activityId");

-- CreateIndex
CREATE INDEX "evidence_uploadedById_idx" ON "evidence"("uploadedById");

-- CreateIndex
CREATE INDEX "evidence_uploadStatus_idx" ON "evidence"("uploadStatus");

-- CreateIndex
CREATE INDEX "location_events_userId_capturedAt_idx" ON "location_events"("userId", "capturedAt");

-- CreateIndex
CREATE INDEX "location_events_bookingId_idx" ON "location_events"("bookingId");

-- CreateIndex
CREATE INDEX "location_events_sessionId_idx" ON "location_events"("sessionId");

-- CreateIndex
CREATE INDEX "location_events_purpose_idx" ON "location_events"("purpose");

-- CreateIndex
CREATE UNIQUE INDEX "pricing_policies_version_key" ON "pricing_policies"("version");

-- CreateIndex
CREATE INDEX "pricing_policies_status_idx" ON "pricing_policies"("status");

-- CreateIndex
CREATE INDEX "pricing_policies_effectiveFrom_idx" ON "pricing_policies"("effectiveFrom");

-- CreateIndex
CREATE INDEX "pricing_snapshots_pricingPolicyId_idx" ON "pricing_snapshots"("pricingPolicyId");

-- CreateIndex
CREATE INDEX "pricing_snapshots_createdAt_idx" ON "pricing_snapshots"("createdAt");

-- CreateIndex
CREATE INDEX "pricing_adjustments_pricingSnapshotId_idx" ON "pricing_adjustments"("pricingSnapshotId");

-- CreateIndex
CREATE UNIQUE INDEX "contracts_publicCode_key" ON "contracts"("publicCode");

-- CreateIndex
CREATE UNIQUE INDEX "contracts_pricingSnapshotId_key" ON "contracts"("pricingSnapshotId");

-- CreateIndex
CREATE INDEX "contracts_clientId_idx" ON "contracts"("clientId");

-- CreateIndex
CREATE INDEX "contracts_primaryCaretakerId_idx" ON "contracts"("primaryCaretakerId");

-- CreateIndex
CREATE INDEX "contracts_status_idx" ON "contracts"("status");

-- CreateIndex
CREATE INDEX "contracts_startDate_endDate_idx" ON "contracts"("startDate", "endDate");

-- CreateIndex
CREATE INDEX "contract_schedule_days_contractId_idx" ON "contract_schedule_days"("contractId");

-- CreateIndex
CREATE UNIQUE INDEX "contract_schedule_days_contractId_dayOfWeek_key" ON "contract_schedule_days"("contractId", "dayOfWeek");

-- CreateIndex
CREATE INDEX "contract_sessions_contractId_serviceDate_idx" ON "contract_sessions"("contractId", "serviceDate");

-- CreateIndex
CREATE INDEX "contract_sessions_scheduleDayId_idx" ON "contract_sessions"("scheduleDayId");

-- CreateIndex
CREATE INDEX "contract_sessions_assignedCaretakerId_idx" ON "contract_sessions"("assignedCaretakerId");

-- CreateIndex
CREATE INDEX "contract_sessions_status_idx" ON "contract_sessions"("status");

-- CreateIndex
CREATE UNIQUE INDEX "contract_sessions_contractId_serviceDate_key" ON "contract_sessions"("contractId", "serviceDate");

-- CreateIndex
CREATE INDEX "contract_amendments_contractId_idx" ON "contract_amendments"("contractId");

-- CreateIndex
CREATE INDEX "contract_amendments_status_idx" ON "contract_amendments"("status");

-- CreateIndex
CREATE INDEX "contract_billing_periods_contractId_idx" ON "contract_billing_periods"("contractId");

-- CreateIndex
CREATE INDEX "contract_billing_periods_dueAt_idx" ON "contract_billing_periods"("dueAt");

-- CreateIndex
CREATE UNIQUE INDEX "contract_billing_periods_contractId_periodNumber_key" ON "contract_billing_periods"("contractId", "periodNumber");

-- CreateIndex
CREATE INDEX "contract_compensations_contractId_idx" ON "contract_compensations"("contractId");

-- CreateIndex
CREATE INDEX "contract_compensations_contractSessionId_idx" ON "contract_compensations"("contractSessionId");

-- CreateIndex
CREATE INDEX "contract_compensations_status_idx" ON "contract_compensations"("status");

-- CreateIndex
CREATE INDEX "physical_payment_records_bookingId_idx" ON "physical_payment_records"("bookingId");

-- CreateIndex
CREATE INDEX "physical_payment_records_contractBillingPeriodId_idx" ON "physical_payment_records"("contractBillingPeriodId");

-- CreateIndex
CREATE INDEX "physical_payment_records_clientId_idx" ON "physical_payment_records"("clientId");

-- CreateIndex
CREATE INDEX "physical_payment_records_caretakerId_idx" ON "physical_payment_records"("caretakerId");

-- CreateIndex
CREATE INDEX "physical_payment_records_status_idx" ON "physical_payment_records"("status");

-- CreateIndex
CREATE INDEX "commission_obligations_caretakerId_status_idx" ON "commission_obligations"("caretakerId", "status");

-- CreateIndex
CREATE INDEX "commission_obligations_dueAt_idx" ON "commission_obligations"("dueAt");

-- CreateIndex
CREATE INDEX "commission_obligations_physicalPaymentRecordId_idx" ON "commission_obligations"("physicalPaymentRecordId");

-- CreateIndex
CREATE INDEX "commission_obligations_contractBillingPeriodId_idx" ON "commission_obligations"("contractBillingPeriodId");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_publicCode_key" ON "payment_transactions"("publicCode");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_providerTransactionId_key" ON "payment_transactions"("providerTransactionId");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_providerReference_key" ON "payment_transactions"("providerReference");

-- CreateIndex
CREATE INDEX "payment_transactions_caretakerId_idx" ON "payment_transactions"("caretakerId");

-- CreateIndex
CREATE INDEX "payment_transactions_status_idx" ON "payment_transactions"("status");

-- CreateIndex
CREATE INDEX "payment_transactions_createdAt_idx" ON "payment_transactions"("createdAt");

-- CreateIndex
CREATE INDEX "payment_transaction_items_commissionObligationId_idx" ON "payment_transaction_items"("commissionObligationId");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transaction_items_transactionId_commissionObligatio_key" ON "payment_transaction_items"("transactionId", "commissionObligationId");

-- CreateIndex
CREATE INDEX "ledger_entries_userId_idx" ON "ledger_entries"("userId");

-- CreateIndex
CREATE INDEX "ledger_entries_bookingId_idx" ON "ledger_entries"("bookingId");

-- CreateIndex
CREATE INDEX "ledger_entries_contractId_idx" ON "ledger_entries"("contractId");

-- CreateIndex
CREATE INDEX "ledger_entries_entryType_idx" ON "ledger_entries"("entryType");

-- CreateIndex
CREATE INDEX "ledger_entries_createdAt_idx" ON "ledger_entries"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_sessionId_key" ON "feedback"("sessionId");

-- CreateIndex
CREATE INDEX "feedback_clientId_idx" ON "feedback"("clientId");

-- CreateIndex
CREATE INDEX "feedback_caretakerId_idx" ON "feedback"("caretakerId");

-- CreateIndex
CREATE INDEX "feedback_rating_idx" ON "feedback"("rating");

-- CreateIndex
CREATE UNIQUE INDEX "complaints_publicCode_key" ON "complaints"("publicCode");

-- CreateIndex
CREATE INDEX "complaints_sessionId_idx" ON "complaints"("sessionId");

-- CreateIndex
CREATE INDEX "complaints_bookingId_idx" ON "complaints"("bookingId");

-- CreateIndex
CREATE INDEX "complaints_complainantId_idx" ON "complaints"("complainantId");

-- CreateIndex
CREATE INDEX "complaints_caretakerId_idx" ON "complaints"("caretakerId");

-- CreateIndex
CREATE INDEX "complaints_status_idx" ON "complaints"("status");

-- CreateIndex
CREATE INDEX "complaints_assignedStaffId_idx" ON "complaints"("assignedStaffId");

-- CreateIndex
CREATE INDEX "complaint_evidence_complaintId_idx" ON "complaint_evidence"("complaintId");

-- CreateIndex
CREATE UNIQUE INDEX "incidents_publicCode_key" ON "incidents"("publicCode");

-- CreateIndex
CREATE INDEX "incidents_sessionId_idx" ON "incidents"("sessionId");

-- CreateIndex
CREATE INDEX "incidents_bookingId_idx" ON "incidents"("bookingId");

-- CreateIndex
CREATE INDEX "incidents_reporterId_idx" ON "incidents"("reporterId");

-- CreateIndex
CREATE INDEX "incidents_caretakerId_idx" ON "incidents"("caretakerId");

-- CreateIndex
CREATE INDEX "incidents_clientId_idx" ON "incidents"("clientId");

-- CreateIndex
CREATE INDEX "incidents_severity_idx" ON "incidents"("severity");

-- CreateIndex
CREATE INDEX "incidents_status_idx" ON "incidents"("status");

-- CreateIndex
CREATE INDEX "incidents_assignedStaffId_idx" ON "incidents"("assignedStaffId");

-- CreateIndex
CREATE INDEX "incidents_createdAt_idx" ON "incidents"("createdAt");

-- CreateIndex
CREATE INDEX "incident_evidence_incidentId_idx" ON "incident_evidence"("incidentId");

-- CreateIndex
CREATE UNIQUE INDEX "conversations_bookingId_key" ON "conversations"("bookingId");

-- CreateIndex
CREATE INDEX "conversations_clientId_idx" ON "conversations"("clientId");

-- CreateIndex
CREATE INDEX "conversations_caretakerId_idx" ON "conversations"("caretakerId");

-- CreateIndex
CREATE INDEX "conversations_status_idx" ON "conversations"("status");

-- CreateIndex
CREATE INDEX "messages_conversationId_createdAt_idx" ON "messages"("conversationId", "createdAt");

-- CreateIndex
CREATE INDEX "messages_senderId_idx" ON "messages"("senderId");

-- CreateIndex
CREATE INDEX "notifications_userId_createdAt_idx" ON "notifications"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "notifications_userId_readAt_idx" ON "notifications"("userId", "readAt");

-- CreateIndex
CREATE INDEX "notifications_type_idx" ON "notifications"("type");

-- CreateIndex
CREATE INDEX "notifications_scheduledFor_idx" ON "notifications"("scheduledFor");

-- CreateIndex
CREATE UNIQUE INDEX "auth_sessions_refreshTokenHash_key" ON "auth_sessions"("refreshTokenHash");

-- CreateIndex
CREATE INDEX "auth_sessions_userId_idx" ON "auth_sessions"("userId");

-- CreateIndex
CREATE INDEX "auth_sessions_expiresAt_idx" ON "auth_sessions"("expiresAt");

-- CreateIndex
CREATE INDEX "auth_sessions_revokedAt_idx" ON "auth_sessions"("revokedAt");

-- CreateIndex
CREATE INDEX "otps_userId_idx" ON "otps"("userId");

-- CreateIndex
CREATE INDEX "otps_destination_idx" ON "otps"("destination");

-- CreateIndex
CREATE INDEX "otps_expiresAt_idx" ON "otps"("expiresAt");

-- CreateIndex
CREATE INDEX "devices_userId_idx" ON "devices"("userId");

-- CreateIndex
CREATE INDEX "devices_pushToken_idx" ON "devices"("pushToken");

-- CreateIndex
CREATE UNIQUE INDEX "devices_userId_deviceId_key" ON "devices"("userId", "deviceId");

-- CreateIndex
CREATE UNIQUE INDEX "staff_profiles_userId_key" ON "staff_profiles"("userId");

-- CreateIndex
CREATE INDEX "staff_profiles_status_idx" ON "staff_profiles"("status");

-- CreateIndex
CREATE INDEX "staff_permission_assignments_permission_idx" ON "staff_permission_assignments"("permission");

-- CreateIndex
CREATE UNIQUE INDEX "staff_permission_assignments_staffProfileId_permission_key" ON "staff_permission_assignments"("staffProfileId", "permission");

-- CreateIndex
CREATE UNIQUE INDEX "system_configs_key_key" ON "system_configs"("key");

-- CreateIndex
CREATE INDEX "system_configs_category_idx" ON "system_configs"("category");

-- CreateIndex
CREATE UNIQUE INDEX "support_tickets_publicCode_key" ON "support_tickets"("publicCode");

-- CreateIndex
CREATE INDEX "support_tickets_userId_idx" ON "support_tickets"("userId");

-- CreateIndex
CREATE INDEX "support_tickets_status_idx" ON "support_tickets"("status");

-- CreateIndex
CREATE INDEX "support_tickets_assignedStaffId_idx" ON "support_tickets"("assignedStaffId");

-- CreateIndex
CREATE INDEX "audit_logs_actorId_idx" ON "audit_logs"("actorId");

-- CreateIndex
CREATE INDEX "audit_logs_entityType_entityId_idx" ON "audit_logs"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "audit_logs_action_idx" ON "audit_logs"("action");

-- CreateIndex
CREATE INDEX "audit_logs_createdAt_idx" ON "audit_logs"("createdAt");

-- CreateIndex
CREATE INDEX "login_history_userId_idx" ON "login_history"("userId");

-- CreateIndex
CREATE INDEX "login_history_createdAt_idx" ON "login_history"("createdAt");

-- CreateIndex
CREATE INDEX "login_history_success_idx" ON "login_history"("success");

-- AddForeignKey
ALTER TABLE "client_profiles" ADD CONSTRAINT "client_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caretaker_candidates" ADD CONSTRAINT "caretaker_candidates_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caretaker_candidates" ADD CONSTRAINT "caretaker_candidates_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caretaker_candidates" ADD CONSTRAINT "caretaker_candidates_convertedCaretakerId_fkey" FOREIGN KEY ("convertedCaretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caretaker_profiles" ADD CONSTRAINT "caretaker_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caretaker_profiles" ADD CONSTRAINT "caretaker_profiles_registeredById_fkey" FOREIGN KEY ("registeredById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caretaker_services" ADD CONSTRAINT "caretaker_services_caretakerId_fkey" FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caretaker_languages" ADD CONSTRAINT "caretaker_languages_caretakerId_fkey" FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "availability_rules" ADD CONSTRAINT "availability_rules_caretakerId_fkey" FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "availability_exceptions" ADD CONSTRAINT "availability_exceptions_caretakerId_fkey" FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caretaker_documents" ADD CONSTRAINT "caretaker_documents_caretakerId_fkey" FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caretaker_documents" ADD CONSTRAINT "caretaker_documents_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_locations" ADD CONSTRAINT "service_locations_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_locations" ADD CONSTRAINT "service_locations_serviceRegionId_fkey" FOREIGN KEY ("serviceRegionId") REFERENCES "service_regions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_preferredCaretakerId_fkey" FOREIGN KEY ("preferredCaretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_serviceLocationId_fkey" FOREIGN KEY ("serviceLocationId") REFERENCES "service_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_pricingSnapshotId_fkey" FOREIGN KEY ("pricingSnapshotId") REFERENCES "pricing_snapshots"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "contracts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_contractSessionId_fkey" FOREIGN KEY ("contractSessionId") REFERENCES "contract_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_careRecipientId_fkey" FOREIGN KEY ("careRecipientId") REFERENCES "care_recipients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_activities" ADD CONSTRAINT "booking_activities_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignment_attempts" ADD CONSTRAINT "assignment_attempts_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignment_attempts" ADD CONSTRAINT "assignment_attempts_caretakerId_fkey" FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caretaker_reservations" ADD CONSTRAINT "caretaker_reservations_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caretaker_reservations" ADD CONSTRAINT "caretaker_reservations_caretakerId_fkey" FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caretaker_reservations" ADD CONSTRAINT "caretaker_reservations_assignmentAttemptId_fkey" FOREIGN KEY ("assignmentAttemptId") REFERENCES "assignment_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "care_recipients" ADD CONSTRAINT "care_recipients_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caretaker_assignments" ADD CONSTRAINT "caretaker_assignments_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caretaker_assignments" ADD CONSTRAINT "caretaker_assignments_caretakerId_fkey" FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_caretakerId_fkey" FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_extensions" ADD CONSTRAINT "session_extensions_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_pins" ADD CONSTRAINT "session_pins_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_activities" ADD CONSTRAINT "session_activities_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_activities" ADD CONSTRAINT "session_activities_sourceBookingActivityId_fkey" FOREIGN KEY ("sourceBookingActivityId") REFERENCES "booking_activities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_events" ADD CONSTRAINT "session_events_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "session_activities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "location_events" ADD CONSTRAINT "location_events_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "location_events" ADD CONSTRAINT "location_events_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "location_events" ADD CONSTRAINT "location_events_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pricing_snapshots" ADD CONSTRAINT "pricing_snapshots_pricingPolicyId_fkey" FOREIGN KEY ("pricingPolicyId") REFERENCES "pricing_policies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pricing_adjustments" ADD CONSTRAINT "pricing_adjustments_pricingSnapshotId_fkey" FOREIGN KEY ("pricingSnapshotId") REFERENCES "pricing_snapshots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_primaryCaretakerId_fkey" FOREIGN KEY ("primaryCaretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_serviceLocationId_fkey" FOREIGN KEY ("serviceLocationId") REFERENCES "service_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_pricingSnapshotId_fkey" FOREIGN KEY ("pricingSnapshotId") REFERENCES "pricing_snapshots"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_schedule_days" ADD CONSTRAINT "contract_schedule_days_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "contracts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_sessions" ADD CONSTRAINT "contract_sessions_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "contracts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_sessions" ADD CONSTRAINT "contract_sessions_scheduleDayId_fkey" FOREIGN KEY ("scheduleDayId") REFERENCES "contract_schedule_days"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_sessions" ADD CONSTRAINT "contract_sessions_assignedCaretakerId_fkey" FOREIGN KEY ("assignedCaretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_amendments" ADD CONSTRAINT "contract_amendments_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "contracts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_billing_periods" ADD CONSTRAINT "contract_billing_periods_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "contracts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_compensations" ADD CONSTRAINT "contract_compensations_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "contracts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_compensations" ADD CONSTRAINT "contract_compensations_contractSessionId_fkey" FOREIGN KEY ("contractSessionId") REFERENCES "contract_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_payment_records" ADD CONSTRAINT "physical_payment_records_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_payment_records" ADD CONSTRAINT "physical_payment_records_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_payment_records" ADD CONSTRAINT "physical_payment_records_caretakerId_fkey" FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_payment_records" ADD CONSTRAINT "physical_payment_records_contractBillingPeriodId_fkey" FOREIGN KEY ("contractBillingPeriodId") REFERENCES "contract_billing_periods"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_obligations" ADD CONSTRAINT "commission_obligations_caretakerId_fkey" FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_obligations" ADD CONSTRAINT "commission_obligations_physicalPaymentRecordId_fkey" FOREIGN KEY ("physicalPaymentRecordId") REFERENCES "physical_payment_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_obligations" ADD CONSTRAINT "commission_obligations_contractBillingPeriodId_fkey" FOREIGN KEY ("contractBillingPeriodId") REFERENCES "contract_billing_periods"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_caretakerId_fkey" FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transaction_items" ADD CONSTRAINT "payment_transaction_items_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "payment_transactions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transaction_items" ADD CONSTRAINT "payment_transaction_items_commissionObligationId_fkey" FOREIGN KEY ("commissionObligationId") REFERENCES "commission_obligations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_caretakerId_fkey" FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_complainantId_fkey" FOREIGN KEY ("complainantId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_caretakerId_fkey" FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaint_evidence" ADD CONSTRAINT "complaint_evidence_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "complaints"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_caretakerId_fkey" FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incident_evidence" ADD CONSTRAINT "incident_evidence_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "incidents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_caretakerId_fkey" FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "otps" ADD CONSTRAINT "otps_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "devices" ADD CONSTRAINT "devices_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_profiles" ADD CONSTRAINT "staff_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_permission_assignments" ADD CONSTRAINT "staff_permission_assignments_staffProfileId_fkey" FOREIGN KEY ("staffProfileId") REFERENCES "staff_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
