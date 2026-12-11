<script setup lang="ts">
useHead({ title: 'Game modes · PokerManic' });

const modes = [
  {
    name: 'Manic',
    path: '/manic',
    description: 'Build powerful poker hands in a solo roguelite. Cast Materia spells, upgrade your run, and earn permanent perks.',
  },
  {
    name: 'Best Hand',
    path: '/best-hand?start=1',
    description: 'Challenge the AI across Poker, Blackjack, Golf, and High Card. Manage your discards to win the match.',
  },
] as const;

type Mode = typeof modes[number];
const router = useRouter();
const heading = ref<HTMLHeadingElement | null>(null);
const selected = ref<Mode['path'] | null>(null);

onMounted(() => heading.value?.focus({ preventScroll: true }));

async function openGame(path: Mode['path']) {
  try {
    if (await router.push(path)) selected.value = null;
  } catch (error) {
    selected.value = null;
    throw error;
  }
}
</script>

<template>
  <main class="mode-picker">
    <h1 ref="heading" tabindex="-1" class="sr-only">Choose a game mode</h1>
    <div class="mode-cards">
      <div
        v-for="mode in modes"
        :key="mode.path"
        class="mode-card"
        :class="{
          'mode-card-selected': selected === mode.path,
          'mode-card-dismissed': selected && selected !== mode.path,
        }"
        @animationend.self="selected === mode.path && openGame(mode.path)"
      >
        <button
          type="button"
          class="mode-button"
          :disabled="selected !== null"
          @click="selected = mode.path"
        >
          <span class="mode-name">{{ mode.name }}</span>
          <span class="mode-description">{{ mode.description }}</span>
        </button>
      </div>
    </div>
  </main>
</template>

<style scoped>
.mode-picker {
  display: grid;
  place-items: center;
  min-height: 100svh;
  overflow-x: clip;
  padding: 3rem clamp(1.5rem, 6vw, 4rem);
  background: radial-gradient(ellipse at center, #0c201b, #060a10 75%);
}

.mode-cards {
  display: grid;
  gap: clamp(1.5rem, 4vw, 3rem);
  width: min(100%, 52rem);
}

@media (min-width: 40rem) {
  .mode-cards {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.mode-card {
  display: grid;
  --selection-duration: 360ms;
}

.mode-button {
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 0.875rem;
  min-height: clamp(12rem, 27vw, 16rem);
  padding: clamp(1.25rem, 3vw, 2.5rem);
  border: 2px solid #55ef99;
  border-radius: 1rem;
  background: transparent;
  box-shadow: 0 0 1.125rem #31e98647, inset 0 0 1rem #31e9861a;
  color: #f4fff7;
  text-align: center;
  cursor: pointer;
  transition: border-color 140ms ease, box-shadow 140ms ease;
}

.mode-button:focus-visible,
.mode-card-selected .mode-button {
  border-color: #ffdf62;
  box-shadow: 0 0 1.5rem #ffdf6266, inset 0 0 1rem #ffdf622e;
}

@media (hover: hover) {
  .mode-button:enabled:hover {
    border-color: #ffdf62;
    box-shadow: 0 0 1.5rem #ffdf6266, inset 0 0 1rem #ffdf622e;
  }
}

.mode-button:focus-visible {
  outline: 2px solid #ffdf62;
  outline-offset: 4px;
}

.mode-name {
  font-family: Georgia, "Times New Roman", serif;
  font-size: clamp(2rem, 5vw, 3rem);
  font-weight: 700;
  line-height: 1.1;
}

.mode-description {
  max-width: 28ch;
  color: #d3e4da;
  font-size: 1rem;
  line-height: 1.5;
}

.mode-card-selected {
  z-index: 1;
  animation: grow var(--selection-duration) ease-out both;
}

.mode-card-dismissed {
  animation: shrink var(--selection-duration) ease-out both;
}

@keyframes grow {
  to { transform: scale(1.12); }
}

@keyframes shrink {
  to {
    transform: scale(0.72);
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .mode-card {
    --selection-duration: 1ms;
  }

  .mode-card-selected,
  .mode-card-dismissed {
    animation-name: fade;
  }

  .mode-button {
    transition: none;
  }
}

@keyframes fade {
  from { opacity: 1; }
  to { opacity: 0; }
}
</style>
