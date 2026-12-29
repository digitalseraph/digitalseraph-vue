<script setup lang="ts">
import "~/assets/css/admin.css";
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useAdminApi } from "~/composables/useAdminApi";
import { useThemeStore } from "~/stores/theme";
import { THEME_PENDING_CLASS } from "~/themes/headScript";
import { ADMIN_SECTIONS, currentSection } from "~/utils/admin/sections";
import AdminCacheWarning from "./AdminCacheWarning.vue";

const props = defineProps<{
  /** Asked before the session ends: false stays on the page. */
  beforeSignOut?: () => Promise<boolean>;
  /** For a page that shows the cache warning in a place of its own. */
  hidesCacheWarning?: boolean;
}>();

const theme = useThemeStore();
const route = useRoute();
const { signOut } = useAdminApi();
const section = computed(() => currentSection(route.path, route.hash));
const otherMode = computed(() => (theme.mode === "dark" ? "light" : "dark"));
const signOutFailed = ref(false);
let isSigningOut = false;

useHead({
  htmlAttrs: { "data-admin": "" },
  title: "Admin - digitalseraph",
  meta: [{ name: "robots", content: "noindex, nofollow" }],
});

onMounted(() => {
  // The head script hides the page while a stored public theme loads; the admin never loads one.
  document.documentElement.classList.remove(THEME_PENDING_CLASS);
  theme.init();
});

/** The browser can keep a page and show it again after a sign-out, drafts included. */
const reloadKeptPage = ({ persisted }: PageTransitionEvent) => {
  if (persisted) window.location.reload();
};
onMounted(() => window.addEventListener("pageshow", reloadKeptPage));
onBeforeUnmount(() => window.removeEventListener("pageshow", reloadKeptPage));

async function onSignOut() {
  if (isSigningOut) return;
  isSigningOut = true;
  signOutFailed.value = false;
  try {
    if ((await props.beforeSignOut?.()) ?? true) await signOut();
  } catch {
    signOutFailed.value = true;
  } finally {
    isSigningOut = false;
  }
}
</script>

<template>
  <a href="#admin-main" class="admin-skip">Skip to content</a>
  <header class="admin-bar">
    <!-- external: the public site needs its own page load (see app.vue). -->
    <NuxtLink to="/" external class="admin-bar__name">digitalseraph</NuxtLink>
    <nav class="admin-bar__sections" aria-label="Sections">
      <!-- No prefetch: an editor is large, and /admin works without one. -->
      <NuxtLink
        v-for="{ id, label, to } in ADMIN_SECTIONS"
        :key="id"
        :to="to"
        :prefetch="false"
        :aria-current="id === section ? 'page' : undefined"
      >{{ label }}</NuxtLink>
    </nav>
    <div class="admin-bar__status"><slot name="status" /></div>
    <div class="admin-bar__tools">
      <button type="button" :aria-label="`Switch to ${otherMode} mode`" @click="theme.toggle()">
        {{ otherMode === "light" ? "Light mode" : "Dark mode" }}
      </button>
      <button type="button" @click="onSignOut">Sign out</button>
    </div>
    <p v-if="signOutFailed" class="admin-bar__error" role="alert">Sign out failed. Try again.</p>
  </header>
  <main id="admin-main" class="admin-main" tabindex="-1">
    <AdminCacheWarning v-if="!hidesCacheWarning" />
    <slot />
  </main>
</template>
