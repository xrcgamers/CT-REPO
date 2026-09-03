'use client';

import type { StaffSession } from '@/types/staff';

const KEY = 'caretake_staff_session';

export function saveStaffSession(session: StaffSession) {
  sessionStorage.setItem(KEY, JSON.stringify(session));
}

export function getStaffSession(): StaffSession | null {
  if (typeof window === 'undefined') return null;
  const raw = sessionStorage.getItem(KEY);
  if (!raw) return null;

  try {
    return JSON.parse(raw) as StaffSession;
  } catch {
    sessionStorage.removeItem(KEY);
    return null;
  }
}

export function clearStaffSession() {
  if (typeof window !== 'undefined') {
    sessionStorage.removeItem(KEY);
  }
}

export function staffDisplayName(session: StaffSession | null) {
  if (!session) return 'Staff';
  const name = [
    session.user.firstName,
    session.user.lastName,
  ].filter(Boolean).join(' ');
  return name || session.user.email;
}
