<script setup lang="ts">
import { bestHandDrawsRemaining, cardIdentity, hitBestHand, scoreRun21Hand, scoreRun21 } from '@pokermanic/engine';
import { commitBestHand, type BestHandMatch, type HandSortMode } from '@pokermanic/engine';
import { cardLabel, suitColors, suitSymbols } from '../utils/best-hand-display';
const props = defineProps<{ match: BestHandMatch }>();
const emit = defineEmits<{ update: [next: BestHandMatch] }>();
const resultSortMode = defineModel<HandSortMode>('resultSortMode', { required: true });
const run21Hands = computed(() => props.match.player.run21Hands ?? []);
const score = computed(() => scoreRun21(run21Hands.value));
const drawsLeft = computed(() => bestHandDrawsRemaining(props.match));
const redrawsLeft = computed(() => props.match.player.redrawsLeft);
function hitCard(index: number) {
  emit('update', hitBestHand(props.match, index));
}
function play() {
  emit('update', commitBestHand(props.match));
}
</script>

<template>
  <div class="space-y-4">
    <div class="space-y-1">
      <h2 class="text-xl font-semibold" data-testid="best-hand-round-game">Run 21</h2>
      <p v-if="!match.result" class="text-sm text-muted">Build five independent hands. Hits use the discard pool. Exactly 21 or five cards locks for 21 points; busts lock for zero. Play all five hands together.</p>
    </div>
    <BestHandRoundResult v-if="match.result" :match="match" v-model:sort-mode="resultSortMode" :sortable="false">
      <template #cards="{ play }">
            <div v-if="play.run21Hands" class="space-y-2">
              <div v-for="(cards, index) in play.run21Hands" :key="index" class="rounded-md border p-2"
                :class="scoreRun21Hand(cards).bust ? 'border-red-500' : scoreRun21Hand(cards).locked ? 'border-amber-400' : 'border-default'">
                <div class="flex flex-wrap items-center gap-1.5">
                  <strong class="w-8 tabular-nums" :class="scoreRun21Hand(cards).bust ? 'text-error' : scoreRun21Hand(cards).locked ? 'text-amber-400' : ''">{{ scoreRun21Hand(cards).score }}</strong>
                  <span v-for="card in cards" :key="cardIdentity(card)" class="rounded bg-stone-50 px-1.5 py-1 font-bold" :style="{ color: suitColors[card.suit] }">{{ cardLabel(card) }}</span>
                </div>
              </div>
            </div>
      </template>
    </BestHandRoundResult>
    <section v-else class="space-y-4" aria-label="Run 21 hands">
        <div class="space-y-2">
          <div v-for="(cards, index) in run21Hands" :key="index" class="flex flex-wrap items-center gap-3 rounded-xl border-2 p-3"
            :class="scoreRun21Hand(cards).bust ? 'border-red-500 bg-red-500/10' : scoreRun21Hand(cards).locked ? 'border-amber-400 bg-amber-400/10' : 'border-success/60'">
            <div class="w-16 shrink-0">
              <p class="text-xs text-muted">Hand {{ index + 1 }}</p>
              <strong class="text-2xl tabular-nums" :class="scoreRun21Hand(cards).bust ? 'text-error' : scoreRun21Hand(cards).locked ? 'text-amber-400' : 'text-success'">{{ scoreRun21Hand(cards).score }}</strong>
            </div>
            <div class="flex flex-1 flex-wrap gap-1.5" data-card-style="classic">
              <span v-for="card in cards" :key="cardIdentity(card)" class="flex h-14 w-10 flex-col items-center justify-center rounded-md border border-stone-300 bg-stone-50 font-bold shadow-sm" :style="{ color: suitColors[card.suit] }">
                <span>{{ card.rank }}</span><span class="pm-card-suit text-xl">{{ suitSymbols[card.suit] }}</span>
              </span>
            </div>
            <span v-if="scoreRun21Hand(cards).locked" :class="scoreRun21Hand(cards).bust ? 'text-error' : 'text-amber-400'" class="text-sm font-semibold">{{ scoreRun21Hand(cards).bust ? 'Bust' : '21 · Locked' }}</span>
            <UButton v-else :disabled="drawsLeft <= 0 || redrawsLeft <= 0" @click="hitCard(index)">HIT</UButton>
          </div>
        </div>
        <p class="text-center" aria-live="polite">
          <span class="block text-sm text-muted">Current score</span>
          <strong class="text-5xl font-bold tabular-nums text-success">{{ score.score }}</strong>
          <span class="text-muted"> / 105</span>
        </p>
        <UButton block size="xl" icon="i-lucide-play" @click="play">PLAY</UButton>
    </section>
  </div>
</template>
