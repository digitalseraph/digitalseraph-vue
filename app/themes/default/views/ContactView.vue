<script setup lang="ts">
import PageHeader from "~/components/primitives/PageHeader.vue";
import EmailLink from "~/components/primitives/EmailLink.vue";
import PillLink from "~/components/primitives/PillLink.vue";
</script>

<template>
  <section class="max-w-2xl mx-auto px-6 md:px-8 py-24">
    <PageHeader command="contact" title="contact" />

    <p class="text-[var(--text-muted)] mb-8">The simplest way is email. If you prefer something else, pick a link below.</p>

    <div class="font-mono text-mono-l mb-10">
      <EmailLink address="hello@digitalseraph.com" />
    </div>

    <div class="flex flex-wrap gap-3 mb-12">
      <PillLink href="https://github.com/digitalseraph" external>github</PillLink>
      <PillLink href="https://linkedin.com/in/davidthedeveloper" external>linkedin</PillLink>
      <PillLink href="/resume">interactive résumé →</PillLink>
    </div>

    <dl class="space-y-4 font-mono text-mono border-t border-[var(--line)] pt-8">
      <div class="flex flex-wrap gap-x-4">
        <dt class="text-[var(--text-dim)] min-w-[140px]">response time</dt>
        <dd class="basis-0 grow min-w-[12rem] text-[var(--text-muted)]">within 2 business days</dd>
      </div>
      <div class="flex flex-wrap gap-x-4">
        <dt class="text-[var(--text-dim)] min-w-[140px]">timezone</dt>
        <dd class="basis-0 grow min-w-[12rem] text-[var(--text-muted)]">EST · UTC-5 (flexible for scheduled calls)</dd>
      </div>
      <div class="flex flex-wrap gap-x-4">
        <dt class="text-[var(--text-dim)] min-w-[140px]">happy to hear about</dt>
        <dd class="basis-0 grow min-w-[12rem] text-[var(--text-muted)]">senior/staff/principal IC roles · full-time or contract · remote or Atlanta metro · interesting technical problems</dd>
      </div>
      <div class="flex flex-wrap gap-x-4">
        <dt class="text-[var(--text-dim)] min-w-[140px]">please skip</dt>
        <dd class="basis-0 grow min-w-[12rem] text-[var(--text-muted)]">cold sales, crypto/web3, mandatory on-site outside Atlanta metro</dd>
      </div>
    </dl>
  </section>
</template>
