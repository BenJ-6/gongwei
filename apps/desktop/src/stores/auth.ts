import { computed, ref } from "vue";
import { defineStore } from "pinia";
import { authApi } from "@/api";
import { getToken, saveToken, setUnauthorizedHandler } from "@/api/client";
import type { LoginResult, User } from "@/api/types";

export const useAuthStore = defineStore("auth", () => {
  const token = ref<string | null>(getToken());
  const user = ref<User | null>(null);
  const ready = ref(false);
  const busy = ref(false);
  /** 登录是可选能力，需要登录的页面通过它打开统一登录弹窗。 */
  const loginOpen = ref(false);
  /** 点击侧边栏的账号卡片时打开「我的账号」。 */
  const accountOpen = ref(false);

  const isAuthenticated = computed(() => Boolean(token.value && user.value));
  const isAdmin = computed(() => user.value?.role === "admin");
  const displayName = computed(() => user.value?.displayName ?? user.value?.username ?? "");

  setUnauthorizedHandler(() => {
    saveToken(null);
    token.value = null;
    user.value = null;
    ready.value = true;
    // 会话失效只清状态；不要关掉登录弹窗，否则登录失败时用户看不到错误提示
  });

  /** 启动时用本地令牌换取当前用户；未登录或令牌失效时保持游客状态。 */
  async function restore(): Promise<void> {
    if (!token.value) {
      ready.value = true;
      return;
    }
    const restoringToken = token.value;
    try {
      const restoredUser = await authApi.me();
      if (token.value === restoringToken) user.value = restoredUser;
    } catch {
      if (token.value === restoringToken) clear();
    } finally {
      ready.value = true;
    }
  }

  async function syncSession(): Promise<void> {
    const sharedToken = getToken();
    if (sharedToken === token.value) return;
    token.value = sharedToken;
    user.value = null;
    await restore();
  }

  async function login(account: string, password: string): Promise<void> {
    busy.value = true;
    try {
      apply(await authApi.login({ account, password }));
      loginOpen.value = false;
    } finally {
      busy.value = false;
    }
  }

  async function logout(): Promise<void> {
    try {
      if (token.value) await authApi.logout();
    } catch {
      // 令牌已失效时也要清掉本地状态
    } finally {
      clear();
    }
  }

  function openLogin(): void {
    loginOpen.value = true;
  }

  function closeLogin(): void {
    loginOpen.value = false;
  }

  function openAccount(): void {
    accountOpen.value = true;
  }

  function closeAccount(): void {
    accountOpen.value = false;
  }

  function apply(result: LoginResult): void {
    saveToken(result.token);
    token.value = result.token;
    user.value = result.user;
    ready.value = true;
  }

  function clear(): void {
    saveToken(null);
    token.value = null;
    user.value = null;
    ready.value = true;
    loginOpen.value = false;
    accountOpen.value = false;
  }

  return {
    token,
    user,
    ready,
    busy,
    loginOpen,
    accountOpen,
    isAuthenticated,
    isAdmin,
    displayName,
    restore,
    syncSession,
    login,
    logout,
    openLogin,
    closeLogin,
    openAccount,
    closeAccount,
    clear,
  };
});
