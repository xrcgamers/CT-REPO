export type MobileRole = 'CLIENT' | 'CARETAKER';

export interface AuthUser {
  id: string;
  email?: string | null;
  phone?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  role: MobileRole;
  status?: string;
  [key: string]: unknown;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer' | string;
  expiresIn: number;
}

export interface LoginResponse {
  success: true;
  message: string;
  data: {
    user: AuthUser;
    accessToken: string;
    refreshToken: string;
    tokenType: string;
    expiresIn: number;
  };
}

export interface RefreshResponse {
  success: true;
  data: AuthTokens;
}

export interface ProfileResponse {
  success: true;
  data: AuthUser;
}

export interface MobileSession {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresAt: number;
}
