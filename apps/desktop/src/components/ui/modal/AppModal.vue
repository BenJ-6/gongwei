<script setup lang="ts">
import { onBeforeUnmount, watch } from "vue";
import { X } from "lucide-vue-next";

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    description?: string;
    width?: string;
    closeOnBackdrop?: boolean;
    closeOnEscape?: boolean;
    drawer?: boolean;
  }>(),
  { description: "", width: "max-w-[560px]", closeOnBackdrop: true, closeOnEscape: true },
);

const emit = defineEmits<{ close: [] }>();

function close(): void {
  emit("close");
}

function onBackdrop(): void {
  if (props.closeOnBackdrop) close();
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape" && props.closeOnEscape) close();
}

watch(
  () => props.open,
  (open) => {
    if (open) window.addEventListener("keydown", onKeydown);
    else window.removeEventListener("keydown", onKeydown);
  },
);

onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition duration-100 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="open"
        class="fixed inset-0 z-50 flex bg-black/35"
        :class="drawer ? 'items-stretch justify-end' : 'items-start justify-center overflow-y-auto p-6 backdrop-blur-sm'"
        @click.self="onBackdrop"
      >
        <div
          class="flex w-full flex-col overflow-hidden border border-border bg-card shadow-2xl"
          :class="[width, drawer ? 'h-full rounded-none' : 'my-auto max-h-[calc(100vh-48px)] rounded-[var(--radius)]']"
          role="dialog"
          aria-modal="true"
        >
          <header class="flex items-start gap-3 border-b border-border px-5 py-4">
            <div class="min-w-0 flex-1">
              <h2 class="text-[15px] font-bold tracking-[-0.01em]">{{ title }}</h2>
              <p v-if="description" class="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
                {{ description }}
              </p>
            </div>
            <button
              type="button"
              class="flex size-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              aria-label="关闭"
              @click="close"
            >
              <X :size="15" />
            </button>
          </header>

          <div class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            <slot />
          </div>

          <footer
            v-if="$slots.footer"
            class="flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3"
          >
            <slot name="footer" />
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
