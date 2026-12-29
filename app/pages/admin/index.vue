<script setup lang="ts">
import { useTemplateRef } from "vue";
import AdminCacheSection from "~/components/admin/AdminCacheSection.vue";
import AdminItemList from "~/components/admin/AdminItemList.vue";
import AdminNewItem from "~/components/admin/AdminNewItem.vue";
import AdminShell from "~/components/admin/AdminShell.vue";
import { useAdminApi } from "~/composables/useAdminApi";
import { useAdminLists } from "~/composables/useAdminLists";
import { useHashPosition } from "~/composables/useHashPosition";
import { itemTitle } from "~/utils/admin/itemTitle";

// The ids are the hashes of the shell's section links.
const LISTS = [
  { type: "work", name: "Work" },
  { type: "writing", name: "Writing" },
] as const;
const PAGES = ["about", "resume", "site"] as const;

const { lists, status, load } = useAdminLists(useAdminApi());
useHashPosition(() => lists.value !== null);
const heading = useTemplateRef("heading");

function tryAgain() {
  // The button goes away while the lists load.
  heading.value?.focus({ preventScroll: true });
  void load();
}
</script>

<template>
  <AdminShell>
    <h1 ref="heading" tabindex="-1">Content</h1>
    <p class="admin-load admin-load--lists" role="status">{{ status === "loading" ? "Loading the lists" : "" }}</p>
    <div v-if="status === 'failed'" class="admin-error">
      <p role="alert">The lists did not load. Check the connection, then try again.</p>
      <button type="button" class="admin-button" @click="tryAgain">Try again</button>
    </div>
    <section v-for="{ type, name } in LISTS" :key="type" class="admin-section" :aria-labelledby="type">
      <div class="admin-section__head">
        <h2 :id="type">{{ name }}</h2>
        <AdminNewItem :type="type" @changed="load" />
      </div>
      <AdminItemList v-if="lists" :type="type" :items="lists[type]" />
    </section>
    <section class="admin-section" aria-labelledby="pages">
      <div class="admin-section__head"><h2 id="pages">Pages</h2></div>
      <ul class="admin-items" role="list">
        <li v-for="page in PAGES" :key="page" class="admin-items__row">
          <NuxtLink :to="`/admin/${page}`" :prefetch="false" class="admin-items__title">{{ itemTitle({ type: page }) }}</NuxtLink>
        </li>
      </ul>
    </section>
    <AdminCacheSection />
  </AdminShell>
</template>
