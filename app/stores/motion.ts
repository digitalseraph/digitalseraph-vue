import { defineStore } from "pinia";

// Guards against registering the matchMedia listener more than once.
let isListening = false;

export const useMotionStore = defineStore("motion", {
  state: () => ({
    reduced: false,
  }),
  actions: {
    init() {
      if (typeof window === "undefined" || isListening) return;
      isListening = true;
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      this.reduced = mq.matches;
      mq.addEventListener("change", (e) => { this.reduced = e.matches; });
    },
  },
});
