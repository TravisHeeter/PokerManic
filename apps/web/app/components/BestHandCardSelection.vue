<script setup lang="ts">
import { BEST_HAND_RULES, bestHandDrawsRemaining, cardIdentity, discardBestHandCards, sortHandForDisplay, type BestHandMatch, type HandSortMode } from '@pokermanic/engine';
import { sortOptions, suitColors } from '../utils/best-hand-display';

const props = defineProps<{ match: BestHandMatch; canPlay: boolean }>();
const emit = defineEmits<{ update: [next: BestHandMatch]; play: [] }>();
const selected = defineModel<number[]>({ required: true });
const sortMode = defineModel<HandSortMode>('sortMode', { required: true });
const playerHand = computed(() => props.match.player.hand);
const sharedPool = computed(() => props.match.cardPool);
const personalSelected = computed(() => selected.value.filter(index => index < playerHand.value.length));
const displayedCards = computed(() => sortHandForDisplay(playerHand.value, sortMode.value));
const discardsLeft = computed(() => BEST_HAND_RULES.discards - props.match.player.discards.length);
const lastDiscardCount = computed(() => props.match.player.discards.at(-1)?.length ?? 0);
const redrawsLeft = computed(() => props.match.player.redrawsLeft);
const drawsLeft = computed(() => bestHandDrawsRemaining(props.match));
const discardCapacity = computed(() => discardsLeft.value > 0
  ? Math.max(0, Math.min(BEST_HAND_RULES.maxCards, playerHand.value.length, drawsLeft.value, redrawsLeft.value))
  : 0);
const discardBlockReason = computed(() => {
  if (!discardsLeft.value) return 'You’ve used both discard actions this round.';
  if (!redrawsLeft.value) return 'You’ve used all eight redraws for this match.';
  if (!drawsLeft.value) return 'The remaining cards are reserved for later rounds.';
  if (selected.value.some(index => index >= playerHand.value.length)) return 'Shared pool cards cannot be discarded.';
  if (!personalSelected.value.length) return 'Select the cards you want to replace.';
  const limit = discardCapacity.value;
  if (selected.value.length > limit) {
    return `You selected ${selected.value.length} cards. Select ${limit} or fewer to discard.`;
  }
  return '';
});

function toggleCard(index: number) {
  if (selected.value.includes(index)) {
    selected.value = selected.value.filter(value => value !== index);
  } else if (selected.value.length < BEST_HAND_RULES.maxCards) {
    selected.value = [...selected.value, index];
  }
}

function discardSelection() {
  if (discardBlockReason.value) return;
  emit('update', discardBestHandCards(props.match, selected.value));
  selected.value = [];
}
</script>

<template>
  <section aria-labelledby="best-hand-cards" class="space-y-4">
    <div v-if="sharedPool.length" class="space-y-2 rounded-xl border border-amber-400/60 p-3">
      <h2 class="font-semibold text-amber-400">Shared card pool</h2>
      <div class="grid grid-cols-4 gap-2 pt-3 [--card-width:min(100%,4.5rem)] sm:[--card-width:min(100%,6.5rem)]" data-card-style="classic">
        <PokerCard v-for="(card, index) in sharedPool" :key="cardIdentity(card)" :card="card"
          :custom-color="suitColors[card.suit]" :selected="selected.includes(playerHand.length + index)"
          :disabled="selected.length === BEST_HAND_RULES.maxCards && !selected.includes(playerHand.length + index)"
          @toggle="toggleCard(playerHand.length + index)" />
      </div>
    </div>
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="best-hand-cards" class="text-lg font-semibold">Your hand</h2>
      <p class="text-sm text-muted" data-testid="best-hand-discards">{{ discardsLeft }} {{ discardsLeft === 1 ? 'discard' : 'discards' }} left</p>
    </div>

    <div role="group" aria-label="Sort cards" class="flex flex-wrap gap-2">
      <UButton v-for="{ mode, label } in sortOptions" :key="mode" size="sm" color="neutral"
        :variant="sortMode === mode ? 'solid' : 'outline'" :aria-pressed="sortMode === mode"
        @click="sortMode = mode">{{ label }}</UButton>
    </div>

    <div class="grid grid-cols-5 justify-items-start gap-2 pt-3 [--card-width:min(100%,3.8rem)] sm:grid-cols-7 sm:[--card-width:min(100%,6.5rem)]"
      data-card-style="classic" data-testid="best-hand-cards">
      <PokerCard v-for="{ card, originalIndex } in displayedCards" :key="cardIdentity(card)"
        :card="card" :custom-color="suitColors[card.suit]" :selected="selected.includes(originalIndex)"
        variant="hand"
        :disabled="selected.length === BEST_HAND_RULES.maxCards && !selected.includes(originalIndex)"
        @toggle="toggleCard(originalIndex)" />
    </div>

    <slot name="before-actions" />

    <div class="flex flex-wrap items-center gap-2">
        <UButton :disabled="!canPlay" icon="i-lucide-play" @click="emit('play')">Play hand</UButton>
        <UButton :disabled="Boolean(discardBlockReason)" variant="outline" color="neutral"
          aria-describedby="best-hand-discard-help" icon="i-lucide-trash-2" @click="discardSelection">Discard</UButton>
        <UButton v-if="selected.length" variant="ghost" color="neutral" @click="selected = []">Clear</UButton>
    </div>
    <p id="best-hand-discard-help" aria-live="polite" class="text-sm text-muted">
      <span class="font-semibold text-default">Discard Pool: {{ selected.length ? `${selected.length}/${redrawsLeft}` : redrawsLeft }}</span>
      <span v-if="lastDiscardCount && !selected.length" class="block">
        Last discard replaced {{ lastDiscardCount }} {{ lastDiscardCount === 1 ? 'card' : 'cards' }}.
      </span>
      {{ discardBlockReason || `Discarding ${selected.length} will use ${selected.length} ${selected.length === 1 ? 'redraw' : 'redraws'}.` }}
    </p>
    <slot name="after-actions" />
  </section>
</template>
