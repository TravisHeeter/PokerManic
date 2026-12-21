<script setup lang="ts">
import { commitBestHand, type BestHandMatch, type HandSortMode } from '@pokermanic/engine';
const props = defineProps<{ match: BestHandMatch }>();
const emit = defineEmits<{ update: [next: BestHandMatch] }>();
const resultSortMode = defineModel<HandSortMode>('resultSortMode', { required: true });
function reveal() {
  emit('update', commitBestHand(props.match));
}
</script>

<template>
  <div class="space-y-4">
    <div class="space-y-1">
      <h2 class="text-xl font-semibold" data-testid="best-hand-round-game">High Card</h2>
      <p v-if="!match.result" class="text-sm text-muted">Each side reveals the next card from their deck. Highest rank wins, with ace high. Equal ranks draw.</p>
    </div>
    <BestHandRoundResult v-if="match.result" :match="match" v-model:sort-mode="resultSortMode" :sortable="false" hide-score />
    <UButton v-else icon="i-lucide-eye" @click="reveal">Reveal cards</UButton>
  </div>
</template>
