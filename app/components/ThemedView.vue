<script setup lang="ts">
import { computed, defineAsyncComponent, type Component } from "vue";
import { viewLoader, type ViewLoader, type ViewName } from "~/themes/registry";
import { useThemeStore } from "~/stores/theme";

const props = defineProps<{ name: ViewName }>();
const store = useThemeStore();

// Keyed by loader identity, so each view is wrapped once and a theme that falls back to
// default shares its wrapper. Holds stateless component definitions only, so a module-level
// map is safe across server-rendered requests; the lookup is just a pure function of the loader.
const wrappers = new WeakMap<ViewLoader, Component>();

const view = computed(() => {
  const loader = viewLoader(store.active, props.name);
  let wrapper = wrappers.get(loader);
  if (!wrapper) {
    // Unwrap the module here: in the Worker bundle a lazy chunk's namespace object has no
    // Symbol.toStringTag "Module", so defineAsyncComponent would take it for the component
    // itself and render nothing on the server.
    wrapper = defineAsyncComponent(() => loader().then((mod) => mod.default));
    wrappers.set(loader, wrapper);
  }
  return wrapper;
});
</script>

<template>
  <component :is="view">
    <template v-for="(_, slotName) in $slots" #[slotName]="slotProps">
      <slot :name="slotName" v-bind="slotProps ?? {}" />
    </template>
  </component>
</template>
