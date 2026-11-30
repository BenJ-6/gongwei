import { api, unwrap } from "./client";
import type { LoginInput, LoginResult, RegisterInput, User } from "./types";

export const authApi = {
  async login(input: LoginInput): Promise<LoginResult> {
    return unwrap(await api.api.auth.login.post(input));
  },

  async register(input: RegisterInput): Promise<User> {
    return unwrap(await api.api.auth.register.post(input));
  },

  async me(): Promise<User> {
    return unwrap(await api.api.auth.me.get());
  },

  async logout(): Promise<null> {
    return unwrap(await api.api.auth.logout.post());
  },
};
