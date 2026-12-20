<script setup lang="ts">
import { BEST_HAND_RULES, bestGolfCards, bestHandPlayableCards, scoreBestGolf } from '@pokermanic/engine';
import { commitBestHand, type BestHandMatch, type HandSortMode } from '@pokermanic/engine';
const props = defineProps<{ match: BestHandMatch }>();
const emit = defineEmits<{ update: [next: BestHandMatch] }>();
const sortMode = defineModel<HandSortMode>('sortMode', { required: true });
const resultSortMode = defineModel<HandSortMode>('resultSortMode', { required: true });
const selected = ref<number[]>([]);
const canPlay = computed(() => selected.value.length === BEST_HAND_RULES.maxCards);
const golf = computed(() => {
  const available = bestHandPlayableCards(props.match);
  const picked = available.filter((_, index) => selected.value.includes(index));
  return scoreBestGolf(canPlay.value ? picked : bestGolfCards(available));
});
function play() {
  if (!canPlay.value) return;
  emit('update', commitBestHand(props.match, selected.value));
  selected.value = [];
}
</script>

<template>
  <div class="space-y-4">
    <div class="space-y-1">
      <h2 class="text-xl font-semibold" data-testid="best-hand-round-game">Golf</h2>
      <p v-if="!match.result" class="text-sm text-muted">Choose five cards from your hand and the shared pool for the lowest total. Only personal cards may be discarded (up to two actions). Your score is 100 minus your total. Face cards count 10 and aces 11.</p>
    </div>
    <BestHandRoundResult v-if="match.result" :match="match" v-model:sort-mode="resultSortMode" show-discards />
    <BestHandCardSelection v-else :match="match" v-model="selected" v-model:sort-mode="sortMode" :can-play="canPlay" @update="emit('update', $event)" @play="play">
      <template #before-actions>
        <p v-if="golf" aria-live="polite" aria-atomic="true" class="space-y-1" data-testid="best-hand-preview">
          <span class="block text-sm font-medium text-muted">{{ selected.length === 5 ? 'Hand score' : 'Best available score' }}</span>
          <strong class="block text-5xl leading-none font-bold text-success tabular-nums">{{ golf.score }}</strong>
          <span class="block text-sm text-muted">{{ golf.total }} card points</span>
        </p>
      </template>
    </BestHandCardSelection>
  </div>
</template>
