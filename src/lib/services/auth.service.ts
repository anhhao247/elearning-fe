import { api } from "../axios";
import { User } from "@/store/useAuthStore";

export interface LoginPayload {
  username: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
}

export interface ChangePasswordPayload {
  oldPassword: string;
  newPassword: string;
}

export const AuthService = {
  login: async (payload: LoginPayload): Promise<LoginResponse> => {
    const response = await api.post<LoginResponse>("/auth/login", payload);
    return response.data;
  },

  logout: async (): Promise<void> => {
    try {
      await api.post("/auth/logout");
    } catch {
      // Ignored if network fails or already unauthenticated
    }
    if (typeof window !== "undefined") {
      await fetch("/api/auth/clear-cookie", { method: "POST" }).catch(() => {});
    }
  },

  getMe: async (): Promise<User> => {
    const response = await api.get<User>("/users/me");
    return response.data;
  },

  changePassword: async (payload: ChangePasswordPayload): Promise<void> => {
    await api.post("/auth/change-password", payload);
  },
};
