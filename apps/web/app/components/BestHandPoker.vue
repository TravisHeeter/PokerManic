<script setup lang="ts">
import { bestHandPlayableCards, scoreBestHand } from '@pokermanic/engine';
import { commitBestHand, type BestHandMatch, type HandSortMode } from '@pokermanic/engine';
const props = defineProps<{ match: BestHandMatch }>();
const emit = defineEmits<{ update: [next: BestHandMatch] }>();
const sortMode = defineModel<HandSortMode>('sortMode', { required: true });
const resultSortMode = defineModel<HandSortMode>('resultSortMode', { required: true });
const selected = ref<number[]>([]);
const preview = computed(() => {
  const cards = bestHandPlayableCards(props.match).filter((_, index) => selected.value.includes(index));
  return cards.length ? scoreBestHand(cards) : null;
});
function play() {
  if (!preview.value) return;
  emit('update', commitBestHand(props.match, selected.value));
  selected.value = [];
}
</script>

<template>
  <div class="space-y-4">
    <div class="space-y-1">
      <h2 class="text-xl font-semibold" data-testid="best-hand-round-game">Best Poker Hand</h2>
      <p v-if="!match.result" class="text-sm text-muted">Draw seven cards from your deck. Use personal cards and the shared pool to play up to five cards. Only personal cards may be discarded. Card points break equal scores. Face cards count 10 and aces 11.</p>
    </div>
    <BestHandRoundResult v-if="match.result" :match="match" v-model:sort-mode="resultSortMode" show-card-points show-discards />
    <BestHandCardSelection v-else :match="match" v-model="selected" v-model:sort-mode="sortMode" :can-play="Boolean(preview)" @update="emit('update', $event)" @play="play">
      <template #after-actions>
        <p aria-live="polite" class="min-h-6 text-sm text-muted" data-testid="best-hand-preview">
          <template v-if="preview">
            {{ preview.label }} · {{ preview.score }} points · {{ preview.cardPoints }} card points
          </template>
          <template v-else>Select cards to play or discard.</template>
        </p>
      </template>
    </BestHandCardSelection>
  </div>
</template>
