<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { Bot, Check, Copy, KeyRound, LoaderCircle, LogOut, Plus, Trash2 } from "lucide-vue-next";
import { AppModal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { tokenApi } from "@/api";
import { errorMessage, getApiBaseUrl } from "@/api/client";
import type { ApiToken, ApiTokenScope, CreatedApiToken } from "@/api/types";
import { initials } from "@/modules/projects/format";
import { useAuthStore } from "@/stores/auth";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();

const auth = useAuthStore();

const tokens = ref<ApiToken[]>([]);
const loading = ref(false);
const listError = ref<string | null>(null);

const createOpen = ref(false);
const name = ref("");
const scope = ref<ApiTokenScope>("write");
const expiry = ref("never");
const creating = ref(false);
const createError = ref<string | null>(null);
const created = ref<CreatedApiToken | null>(null);
const copied = ref<"token" | "guide" | "config" | null>(null);

const pendingRevoke = ref<string | null>(null);
const revoking = ref<string | null>(null);

const accountLabel = computed(() => auth.displayName || auth.user?.username || "");
const canCreate = computed(() => !creating.value && name.value.trim().length > 0);

const mcpUrl = computed(() => `${getApiBaseUrl()}/mcp`);
const guideToken = computed(() => created.value?.token ?? "");

const clientConfig = computed(() =>
  JSON.stringify(
    {
      mcpServers: {
        gongwei: {
          type: "http",
          url: mcpUrl.value,
          headers: { Authorization: `Bearer ${guideToken.value}` },
        },
      },
    },
    null,
    2,
  ),
);

/** 直接发给 AI 的说明：带上地址、传输方式和完整配置，AI 可以据此改配置文件。 */
const guideText = computed(() =>
  [
    "请把「工位」加入你的 MCP 配置，服务信息如下：",
    "",
    "- 名称：gongwei",
    `- 地址：${mcpUrl.value}`,
    "- 传输：Streamable HTTP",
    `- 请求头：Authorization: Bearer ${guideToken.value}`,
    "",
    "对应的 JSON 配置：",
    clientConfig.value,
    "",
    "如果 MCP 配置需要写入文件，请直接修改对应客户端的配置文件；完成后提醒我重启客户端。",
    "配置生效后先调用 whoami 验证身份，再帮我浏览或创建项目、模块、需求。",
  ].join("\n"),
);

let copyTimer: number | undefined;

onBeforeUnmount(() => window.clearTimeout(copyTimer));

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    createOpen.value = false;
    resetCreateForm();
    pendingRevoke.value = null;
    listError.value = null;
    void loadTokens();
  },
);

function resetCreateForm(): void {
  name.value = "";
  scope.value = "write";
  expiry.value = "never";
  createError.value = null;
  created.value = null;
  copied.value = null;
}

function openCreate(): void {
  resetCreateForm();
  createOpen.value = true;
}

function closeCreate(): void {
  createOpen.value = false;
  resetCreateForm();
}

async function loadTokens(): Promise<void> {
  loading.value = true;
  listError.value = null;
  try {
    tokens.value = (await tokenApi.list()).items;
  } catch (value) {
    listError.value = errorMessage(value, "加载 API 令牌失败");
  } finally {
    loading.value = false;
  }
}

async function createToken(): Promise<void> {
  createError.value = null;
  const trimmed = name.value.trim();
  if (!trimmed) {
    createError.value = "请填写令牌名称";
    return;
  }
  creating.value = true;
  try {
    created.value = await tokenApi.create({
      name: trimmed,
      scope: scope.value,
      expiresInDays: expiry.value === "never" ? undefined : Number(expiry.value),
    });
    name.value = "";
    await loadTokens();
  } catch (value) {
    createError.value = errorMessage(value, "创建令牌失败");
  } finally {
    creating.value = false;
  }
}

async function copyText(
  value: string,
  target: "token" | "guide" | "config",
): Promise<void> {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const area = document.createElement("textarea");
    area.value = value;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
  copied.value = target;
  window.clearTimeout(copyTimer);
  copyTimer = window.setTimeout(() => {
    if (copied.value === target) copied.value = null;
  }, 2000);
}

async function copyToken(): Promise<void> {
  if (created.value) await copyText(created.value.token, "token");
}

async function copyGuide(): Promise<void> {
  await copyText(guideText.value, "guide");
}

async function copyConfig(): Promise<void> {
  await copyText(clientConfig.value, "config");
}

async function revokeToken(token: ApiToken): Promise<void> {
  if (pendingRevoke.value !== token.id) {
    pendingRevoke.value = token.id;
    return;
  }
  revoking.value = token.id;
  listError.value = null;
  try {
    await tokenApi.remove(token.id);
    pendingRevoke.value = null;
    await loadTokens();
  } catch (value) {
    listError.value = errorMessage(value, "撤销令牌失败");
  } finally {
    revoking.value = null;
  }
}

function formatDate(value: string | null): string {
  return value ? new Date(value).toLocaleDateString("zh-CN") : "—";
}

async function logout(): Promise<void> {
  emit("close");
  await auth.logout();
}
</script>

<template>
  <AppModal
    :open="open"
    title="我的账号"
    description="账号信息与 API 令牌；令牌供 MCP / AI 客户端接入使用。"
    width="max-w-[660px]"
    :close-on-backdrop="!createOpen"
    :close-on-escape="!createOpen"
    @close="emit('close')"
  >
    <section class="flex items-center gap-3 rounded-xl border bg-sidebar px-3.5 py-3">
      <span class="account-avatar" aria-hidden="true">{{ initials(accountLabel) }}</span>
      <div class="min-w-0 flex-1">
        <strong class="block truncate text-[13px]">{{ accountLabel }}</strong>
        <p class="truncate text-[11px] text-muted-foreground">
          {{ auth.user?.username }}
          <span v-if="auth.user?.email"> · {{ auth.user.email }}</span>
        </p>
      </div>
      <Badge variant="secondary">{{ auth.isAdmin ? "管理员" : "成员" }}</Badge>
    </section>

    <section class="mt-5">
      <header class="flex items-center gap-2">
        <h3 class="text-[13px] font-semibold">API 令牌</h3>
        <div class="ml-auto flex items-center gap-1.5">
          <Button variant="ghost" size="sm" class="h-7 px-2 text-[11px]" :disabled="loading" @click="loadTokens">
            刷新
          </Button>
          <Button size="sm" class="h-7 gap-1 px-2.5 text-[11px]" @click="openCreate">
            <Plus class="size-3.5" aria-hidden="true" />
            创建令牌
          </Button>
        </div>
      </header>
      <p class="mt-1 text-[11px] leading-relaxed text-muted-foreground">
        用于 Claude Desktop、CodeBuddy 等 MCP 客户端。令牌明文只在创建后显示一次，服务端只保存哈希。
      </p>

      <p
        v-if="listError"
        role="alert"
        class="mt-3 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-[11.5px] text-destructive"
      >
        {{ listError }}
      </p>

      <div class="mt-3 space-y-2">
        <div
          v-if="loading && tokens.length === 0"
          class="flex items-center gap-2 rounded-xl border px-3 py-4 text-[11.5px] text-muted-foreground"
        >
          <LoaderCircle class="size-3.5 animate-spin" aria-hidden="true" /> 正在加载令牌…
        </div>

        <p
          v-else-if="tokens.length === 0"
          class="rounded-xl border border-dashed px-3 py-4 text-[11.5px] text-muted-foreground"
        >
          还没有令牌。创建后把令牌填入 MCP 客户端配置的 Authorization 头。
        </p>

        <div
          v-for="token in tokens"
          :key="token.id"
          class="flex items-center gap-3 rounded-xl border px-3 py-2.5"
        >
          <KeyRound class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <strong class="truncate text-[12px]">{{ token.name }}</strong>
              <Badge variant="secondary" class="text-[10px]">
                {{ token.scope === "read" ? "只读" : "读写" }}
              </Badge>
            </div>
            <p class="mt-0.5 text-[10.5px] text-muted-foreground">
              创建 {{ formatDate(token.createdAt) }} · 最近使用 {{ formatDate(token.lastUsedAt) }}
              <span v-if="token.expiresAt"> · {{ formatDate(token.expiresAt) }} 过期</span>
              <span v-else> · 永不过期</span>
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            class="h-7 shrink-0 gap-1 px-2 text-[11px]"
            :class="pendingRevoke === token.id ? 'text-destructive' : 'text-muted-foreground'"
            :disabled="revoking === token.id"
            @click="revokeToken(token)"
          >
            <LoaderCircle v-if="revoking === token.id" class="size-3.5 animate-spin" aria-hidden="true" />
            <Trash2 v-else class="size-3.5" aria-hidden="true" />
            {{ pendingRevoke === token.id ? "确认撤销" : "撤销" }}
          </Button>
        </div>
      </div>

      <p class="mt-3 text-[10.5px] leading-relaxed text-muted-foreground">
        需要接入 AI 时点击「创建令牌」，创建完成后会给出可直接发给 AI 的 MCP 配置说明。
      </p>
    </section>

    <template #footer>
      <Button variant="ghost" size="sm" class="mr-auto gap-1.5 text-muted-foreground" @click="logout">
        <LogOut class="size-3.5" aria-hidden="true" />
        退出登录
      </Button>
      <Button variant="outline" size="sm" @click="emit('close')">关闭</Button>
    </template>
  </AppModal>

  <AppModal
    :open="createOpen"
    title="创建 API 令牌"
    description="令牌供 MCP / AI 客户端接入使用，明文只在创建后显示一次。"
    width="max-w-[560px]"
    @close="closeCreate"
  >
    <div v-if="!created" class="space-y-3">
      <label class="block">
        <span class="text-[11px] font-medium text-muted-foreground">名称</span>
        <Input
          v-model="name"
          class="mt-1 h-9 text-xs"
          placeholder="例如 Claude Desktop"
          aria-label="令牌名称"
          @keydown.enter="canCreate && createToken()"
        />
      </label>

      <div class="grid gap-3 sm:grid-cols-2">
        <label class="block">
          <span class="text-[11px] font-medium text-muted-foreground">权限</span>
          <Select v-model="scope">
            <SelectTrigger size="sm" class="mt-1 h-9 w-full text-xs" aria-label="令牌权限">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="write">读写</SelectItem>
              <SelectItem value="read">只读</SelectItem>
            </SelectContent>
          </Select>
        </label>
        <label class="block">
          <span class="text-[11px] font-medium text-muted-foreground">有效期</span>
          <Select v-model="expiry">
            <SelectTrigger size="sm" class="mt-1 h-9 w-full text-xs" aria-label="有效期">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="never">永不过期</SelectItem>
              <SelectItem value="30">30 天</SelectItem>
              <SelectItem value="90">90 天</SelectItem>
              <SelectItem value="365">1 年</SelectItem>
            </SelectContent>
          </Select>
        </label>
      </div>

      <p v-if="createError" role="alert" class="text-[11px] text-destructive">
        {{ createError }}
      </p>

      <p class="text-[10.5px] leading-relaxed text-muted-foreground">
        只读令牌只能查询项目与需求，写操作会被服务端拒绝；权限仍受你在各项目中的角色限制。
      </p>
    </div>

    <div v-else class="space-y-3">
      <div class="rounded-xl border border-primary/40 bg-primary/5 px-3 py-2.5">
        <p class="text-[11px] font-semibold text-primary">令牌已创建，请立即复制</p>
        <p class="mt-0.5 text-[10.5px] text-muted-foreground">
          {{ created.apiToken.name }} · 关闭后明文不再显示
        </p>
        <div class="mt-2 flex gap-2">
          <Input
            :model-value="created.token"
            readonly
            class="h-8 flex-1 font-mono text-[11px]"
            aria-label="新令牌"
            @focus="($event.target as HTMLInputElement).select()"
          />
          <Button size="sm" variant="outline" class="h-8 shrink-0 gap-1.5" @click="copyToken">
            <Check v-if="copied === 'token'" class="size-3.5" aria-hidden="true" />
            <Copy v-else class="size-3.5" aria-hidden="true" />
            {{ copied === "token" ? "已复制" : "复制" }}
          </Button>
        </div>
      </div>

      <section class="rounded-xl border bg-sidebar px-3 py-3">
        <header class="flex items-center gap-2">
          <Bot class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <h3 class="text-[12.5px] font-semibold">用 AI 管理项目（MCP）</h3>
        </header>
        <p class="mt-1 text-[11px] leading-relaxed text-muted-foreground">
          把下面的说明直接发给 Claude Desktop、CodeBuddy 等 AI 客户端，令牌已包含在内；重启客户端后即可浏览和创建项目、模块、需求。
        </p>

        <pre class="mt-2 max-h-40 overflow-auto rounded-lg border bg-card p-2.5 font-mono text-[10.5px] leading-relaxed whitespace-pre-wrap break-all">{{ guideText }}</pre>

        <div class="mt-2 flex flex-wrap gap-2">
          <Button size="sm" class="h-8 gap-1.5" @click="copyGuide">
            <Check v-if="copied === 'guide'" class="size-3.5" aria-hidden="true" />
            <Copy v-else class="size-3.5" aria-hidden="true" />
            {{ copied === "guide" ? "已复制" : "复制给 AI" }}
          </Button>
          <Button size="sm" variant="outline" class="h-8 gap-1.5" @click="copyConfig">
            <Check v-if="copied === 'config'" class="size-3.5" aria-hidden="true" />
            <Copy v-else class="size-3.5" aria-hidden="true" />
            {{ copied === "config" ? "已复制" : "复制 JSON" }}
          </Button>
        </div>

        <p class="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
          上面的说明已包含这个新令牌，直接粘贴给 AI 即可；发送后请及时清理对话记录。
        </p>
      </section>
    </div>

    <template #footer>
      <template v-if="!created">
        <Button variant="outline" size="sm" @click="closeCreate">取消</Button>
        <Button size="sm" class="gap-1.5" :disabled="!canCreate" @click="createToken">
          <LoaderCircle v-if="creating" class="size-3.5 animate-spin" aria-hidden="true" />
          创建
        </Button>
      </template>
      <Button v-else size="sm" @click="closeCreate">完成</Button>
    </template>
  </AppModal>
</template>

<style scoped>
.account-avatar {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  flex: none;
  border-radius: 50%;
  background: var(--accent);
  color: var(--accent-foreground);
  font-size: 13px;
  font-weight: 700;
}
</style>
