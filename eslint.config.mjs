import withNuxt from "./.nuxt/eslint.config.mjs";

export default withNuxt(
  // Local agent scratch dir, untracked.
  { ignores: [".remember/**"] },
  {
    // Vue 3 supports fragment roots; this rule only applies to Vue 2.
    rules: { "vue/no-multiple-template-root": "off" },
  },
);
