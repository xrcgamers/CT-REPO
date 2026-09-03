import { SetMetadata } from '@nestjs/common';
import { StaffPermission } from '@prisma/client';

export const STAFF_PERMISSIONS_KEY = 'caretake_staff_permissions';

export const StaffPermissions = (...permissions: StaffPermission[]) =>
  SetMetadata(STAFF_PERMISSIONS_KEY, permissions);
