import type { SignInPayload, SignUpPayload, AuthUser } from "@/types/auth";
import { api, setToken } from "./apiClient";

interface AuthResponse {
  id: string;
  email: string;
  name: string;
  role: AuthUser["role"];
  token: string;
  emailVerified?: boolean;
}

function toAuthUser(data: AuthResponse, status?: "pending" | "verified"): AuthUser {
  return {
    id: data.id,
    name: data.name,
    email: data.email,
    role: data.role,
    verificationStatus: status,
    emailVerified: data.emailVerified,
  };
}

export async function signUpRequest(payload: SignUpPayload): Promise<AuthUser> {
  const data = await api.post<AuthResponse & { verificationStatus?: "pending" | "verified" }>("/auth/sign-up", {
    email: payload.email,
    password: payload.password,
    name: payload.name,
    role: payload.role,
    vendorVerification: payload.vendorVerification,
  });
  setToken(data.token);
  return toAuthUser(data, data.verificationStatus);
}

export async function signInRequest(payload: SignInPayload): Promise<AuthUser> {
  const data = await api.post<AuthResponse & { verificationStatus?: "pending" | "verified" }>("/auth/sign-in", {
    email: payload.email,
    password: payload.password,
  });
  setToken(data.token);
  return toAuthUser(data, data.verificationStatus);
}

export async function getMe(): Promise<AuthUser> {
  const data = await api.get<AuthResponse & { verificationStatus?: "pending" | "verified" }>("/auth/me");
  return toAuthUser(data, data.verificationStatus);
}

export async function requestPasswordReset(email: string): Promise<{ message: string }> {
  const data = await api.post<{ message: string }>("/auth/request-password-reset", { email });
  return data;
}

export async function resetPassword(token: string, password: string): Promise<{ message: string }> {
  const data = await api.post<{ message: string }>("/auth/reset-password", { token, password });
  return data;
}

export async function verifyEmail(token: string): Promise<{ message: string }> {
  return api.post<{ message: string }>("/auth/verify-email", { token });
}

export async function resendVerification(): Promise<{ message: string }> {
  return api.post<{ message: string }>("/auth/resend-verification", {});
}
