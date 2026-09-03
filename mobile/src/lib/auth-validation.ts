export function normalizeIdentifier(value: string): string {
  const trimmed = value.trim();

  if (trimmed.includes('@')) {
    return trimmed.toLowerCase();
  }

  const compact = trimmed.replace(/[\s()-]/g, '');

  if (/^07\d{8}$/.test(compact)) {
    return `+256${compact.slice(1)}`;
  }

  if (/^2567\d{8}$/.test(compact)) {
    return `+${compact}`;
  }

  return compact;
}

export function validateIdentifier(value: string): string | null {
  const normalized = normalizeIdentifier(value);

  if (!normalized) {
    return 'Enter your email address or phone number.';
  }

  if (normalized.includes('@')) {
    if (normalized.length > 254) {
      return 'Email address is too long.';
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailPattern.test(normalized)
      ? null
      : 'Enter a valid email address.';
  }

  if (!/^\+2567\d{8}$/.test(normalized)) {
    return 'Use 07XXXXXXXX or +2567XXXXXXXX.';
  }

  return null;
}

export function validateLoginPassword(value: string): string | null {
  if (!value) {
    return 'Enter your password.';
  }

  // Login should not reject an existing valid backend password based on
  // newer password-creation rules. The server remains authoritative here.
  if (value.length > 200) {
    return 'Password is too long.';
  }

  return null;
}
