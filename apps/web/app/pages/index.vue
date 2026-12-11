<script setup lang="ts">
useSeoMeta({
  title: 'PokerManic',
  description: 'Play Manic, a solo poker roguelite, or challenge the AI in Best Hand.',
});
</script>

<template>
  <main class="splash">
    <h1 class="sr-only">PokerManic</h1>
    <img
      src="/pokermanic-splash.webp"
      alt=""
      width="1200"
      height="600"
      fetchpriority="high"
      class="splash-art"
    >
    <NuxtLink to="/modes" class="continue">Continue</NuxtLink>
  </main>
</template>

<style scoped>
.splash {
  display: grid;
  justify-items: center;
  align-content: center;
  gap: clamp(1.25rem, 4vw, 2.5rem);
  min-height: 100svh;
  padding: clamp(1.25rem, 4vw, 3rem);
  background: #060a10;
}

.splash-art {
  width: min(100%, 72rem);
  height: auto;
  border-radius: 0.75rem;
}

.continue {
  display: grid;
  place-items: center;
  min-height: 3.25rem;
  min-width: 11rem;
  padding: 0.75rem 1.75rem;
  border: 1px solid #ffdf96;
  border-radius: 0.5rem;
  background: #ffcf74;
  color: #261306;
  font-size: 1.125rem;
  font-weight: 700;
  box-shadow: 0 0 1.25rem #ffad532e;
}

.continue:hover,
.continue:focus-visible {
  background: #ffe1a3;
}

.continue:focus-visible {
  outline: 2px solid #ffe1a3;
  outline-offset: 4px;
}
</style>
