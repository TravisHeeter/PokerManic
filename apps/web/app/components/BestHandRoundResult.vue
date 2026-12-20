<script setup lang="ts">
import { cardIdentity, sortHandForDisplay, type BestHandMatch, type HandSortMode } from '@pokermanic/engine';
import { cardLabel, sortOptions, suitColors, suitSymbols } from '../utils/best-hand-display';

const props = withDefaults(defineProps<{ match: BestHandMatch; sortable?: boolean; hideScore?: boolean; showCardPoints?: boolean; showDiscards?: boolean }>(), { sortable: true });
const resultSortMode = defineModel<HandSortMode>('sortMode', { required: true });
defineSlots<{ cards?: (props: { play: NonNullable<BestHandMatch['result']>['player'] }) => unknown }>();
const result = computed(() => props.match.result);
const roundMessage = computed(() => {
  if (!result.value) return '';
  if (result.value.replayOpeningPoker) return 'Opening Poker hand tied';
  if (props.match.outcome === 'player') return 'You win the match';
  if (props.match.outcome === 'opponent') return 'AI wins the match';
  if (props.match.outcome === 'draw') return 'Match drawn';
  if (result.value.outcome === 'player') return 'You win the round';
  if (result.value.outcome === 'opponent') return 'AI wins the round';
  return 'Round drawn';
});
const revealedPlays = computed(() => result.value
  ? [
      { label: 'You', play: result.value.player, won: result.value.outcome === 'player' },
      { label: 'AI', play: result.value.opponent, won: result.value.outcome === 'opponent' },
    ]
  : []);
</script>

<template>
  <section v-if="result" data-testid="best-hand-reveal" aria-labelledby="best-hand-result" class="space-y-4">
    <div role="status">
      <h2 id="best-hand-result" class="text-xl font-semibold">{{ roundMessage }}</h2>
      <p v-if="result.replayOpeningPoker" class="text-sm text-muted">
        Both decks are at the same position. Play another Poker hand in Round 1.
      </p>
      <p v-if="result.redrawRefill" class="text-sm text-muted">
        You and the AI each gained {{ result.redrawRefill }} discards.
      </p>
      <p v-if="result.cardPointsBrokeTie" class="text-sm text-muted" data-testid="best-hand-round-tiebreak">
        Card-point tiebreak · You {{ result.player.score.cardPoints }} · AI {{ result.opponent.score.cardPoints }}
      </p>
      <p v-if="match.outcome && match.playerWins === match.opponentWins" class="text-sm text-muted">
        Match card points · You {{ match.playerCardPoints }} · AI {{ match.opponentCardPoints }}
      </p>
    </div>
    <div v-if="sortable && revealedPlays.some(({ play }) => play.cards.length > 1)"
      role="group" aria-label="Sort revealed cards" class="flex flex-wrap gap-2">
      <UButton v-for="{ mode, label } in sortOptions" :key="mode" size="sm" color="neutral"
        :variant="resultSortMode === mode ? 'solid' : 'outline'" :aria-pressed="resultSortMode === mode"
        @click="resultSortMode = mode">{{ label }}</UButton>
    </div>
    <div class="grid gap-3 sm:grid-cols-2">
      <section v-for="{ label, play, won } in revealedPlays" :key="label" :aria-label="label + ' played'"
        class="space-y-3 rounded-xl border p-4"
        :class="won ? 'border-success bg-success/10' : 'border-default bg-elevated/30'">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <div class="flex flex-wrap items-baseline gap-2">
            <h3 class="text-sm font-semibold">{{ label }}</h3>
            <span v-if="won" class="text-xs font-medium text-success">Round winner</span>
          </div>
          <strong v-if="!hideScore" class="tabular-nums">{{ play.score.score }} points</strong>
        </div>
        <p class="text-sm text-muted">
          {{ play.score.label }}<template v-if="showCardPoints"> · {{ play.score.cardPoints }} card points</template>
        </p>
        <slot name="cards" :play="play">
        <ul class="flex flex-wrap gap-1.5" aria-label="Revealed cards">
          <li v-for="{ card } in sortHandForDisplay(play.cards, resultSortMode)" :key="cardIdentity(card)"
            class="flex h-14 w-10 flex-col items-center justify-center gap-1 rounded-md border border-stone-300 bg-stone-50 shadow-sm sm:h-16 sm:w-12"
            :style="{ color: suitColors[card.suit] }">
            <span class="sr-only">{{ card.rank }} of {{ card.suit }}</span>
            <span aria-hidden="true" class="font-serif text-lg leading-none font-bold">{{ card.rank }}</span>
            <span aria-hidden="true" class="pm-card-suit text-xl leading-none">{{ suitSymbols[card.suit] }}</span>
          </li>
        </ul>
        </slot>
      </section>
    </div>
    <div v-if="showDiscards" data-testid="best-hand-ai-discards" class="text-sm text-muted">
      <p v-if="!result.opponentDiscards.length">AI used no discards.</p>
      <template v-else>
        <p class="font-medium text-default">AI discards</p>
        <ol class="list-decimal space-y-1 pl-5">
          <li v-for="(cards, index) in result.opponentDiscards" :key="index">
            <span v-for="card in cards" :key="cardIdentity(card)"
              class="me-1 inline-block rounded bg-stone-50 px-1.5 font-semibold"
              :style="{ color: suitColors[card.suit] }">{{ cardLabel(card) }}</span>
          </li>
        </ol>
      </template>
    </div>
  </section>
</template>
