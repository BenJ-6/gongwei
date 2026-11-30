import { computed, ref } from "vue";
import { defineStore } from "pinia";
import { authApi } from "@/api/auth";
import { getToken, saveToken } from "@/api/client";
import type { LoginInput, RegisterInput, User } from "@/api/types";

export const useAuthStore = defineStore("admin-auth", () => {
  const token = ref<string | null>(getToken());
  const user = ref<User | null>(null);
  const ready = ref(false);
  const isAuthenticated = computed(() => Boolean(token.value));
  const isAdmin = computed(() => user.value?.role === "admin");

  async function restore(): Promise<void> {
    if (!token.value) {
      ready.value = true;
      return;
    }

    try {
      user.value = await authApi.me();
    } catch {
      clear();
    } finally {
      ready.value = true;
    }
  }

  async function login(input: LoginInput): Promise<void> {
    const result = await authApi.login(input);
    saveToken(result.token);
    token.value = result.token;
    user.value = result.user;
    ready.value = true;
  }

  async function register(input: RegisterInput): Promise<void> {
    await authApi.register(input);
    await login({ account: input.email, password: input.password });
  }

  async function logout(): Promise<void> {
    try {
      await authApi.logout();
    } finally {
      clear();
    }
  }

  function clear(): void {
    saveToken(null);
    token.value = null;
    user.value = null;
    ready.value = true;
  }

  return {
    token,
    user,
    ready,
    isAuthenticated,
    isAdmin,
    restore,
    login,
    register,
    logout,
    clear,
  };
});
