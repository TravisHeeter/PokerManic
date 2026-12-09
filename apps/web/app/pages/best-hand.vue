<script setup lang="ts">
import type { Card } from '@pokermanic/contracts';
import {
  BEST_HAND_RULES, advanceBestHandRound, cardIdentity, commitBestHand, discardBestHandCards,
  scoreBestHand, sortHandForDisplay, startBestHandMatch, type BestHandMatch, type HandSortMode,
} from '@pokermanic/engine';

useHead({ title: 'Best Hand vs. AI · PokerManic' });

const match = shallowRef<BestHandMatch | null>(null);
const selected = ref<number[]>([]);
const sortMode = ref<HandSortMode>('rank');
const sortOptions = [
  { mode: 'dealt', label: 'Dealt order' },
  { mode: 'rank', label: 'Rank' },
  { mode: 'suit', label: 'Suit' },
] as const;
const playerHand = computed(() => match.value?.player.hand ?? []);
const displayedCards = computed(() => sortHandForDisplay(playerHand.value, sortMode.value));
const result = computed(() => match.value?.result);
const discardsLeft = computed(() => BEST_HAND_RULES.discards - (match.value?.player.discards.length ?? 0));
const preview = computed(() => {
  const cards = playerHand.value.filter((_, index) => selected.value.includes(index));
  return cards.length ? scoreBestHand(cards) : null;
});
const roundMessage = computed(() => {
  if (!result.value || !match.value) return '';
  if (match.value.outcome === 'player') return 'You win the match';
  if (match.value.outcome === 'opponent') return 'AI wins the match';
  if (match.value.outcome === 'draw') return 'Match drawn';
  if (result.value.outcome === 'player') return 'You win the round';
  if (result.value.outcome === 'opponent') return 'AI wins the round';
  return 'Round drawn';
});
const revealedPlays = computed(() => result.value
  ? [{ label: 'You', play: result.value.player }, { label: 'AI', play: result.value.opponent }]
  : []);

function startMatch() {
  const [seed] = crypto.getRandomValues(new Uint32Array(1));
  match.value = startBestHandMatch(seed!);
  selected.value = [];
}

function toggleCard(index: number) {
  if (selected.value.includes(index)) {
    selected.value = selected.value.filter(value => value !== index);
  } else if (selected.value.length < BEST_HAND_RULES.maxCards) {
    selected.value = [...selected.value, index];
  }
}

function discardSelection() {
  if (!match.value || !selected.value.length || !discardsLeft.value) return;
  match.value = discardBestHandCards(match.value, selected.value);
  selected.value = [];
}

function commitSelection() {
  if (!match.value || !selected.value.length) return;
  match.value = commitBestHand(match.value, selected.value);
  selected.value = [];
}

function nextRound() {
  if (!match.value) return;
  match.value = advanceBestHandRound(match.value);
}

const suitColors: Record<Card['suit'], string> = {
  spades: '#000000',
  hearts: '#b91c1c',
  diamonds: '#15803d',
  clubs: '#1d4ed8',
};
const suitSymbols: Record<Card['suit'], string> = { clubs: '♣', diamonds: '♦', hearts: '♥', spades: '♠' };
function cardLabel(card: Card): string {
  return card.rank + suitSymbols[card.suit];
}
</script>

<template>
  <UContainer class="max-w-4xl space-y-6 py-8 sm:py-14">
    <nav aria-label="Game modes">
      <UButton to="/" variant="ghost" color="neutral" icon="i-lucide-arrow-left">Solo run</UButton>
    </nav>

    <header class="space-y-2">
      <h1 class="text-3xl font-bold sm:text-5xl">Best Hand vs. AI</h1>
      <p class="max-w-xl text-muted">
        You and the AI start each round with the same seven cards and draw from the same order.
        You each get two discards and one play of up to five cards.
        Card points break ties. Number cards count at face value, face cards are worth 10, and aces are worth 11.
      </p>
    </header>

    <UButton v-if="!match" size="lg" icon="i-lucide-play" @click="startMatch">Start match</UButton>

    <template v-else>
      <div class="grid grid-cols-3 items-center gap-2 rounded-xl border border-default bg-elevated/40 p-4 text-center">
        <div class="text-sm text-muted">
          You
          <strong data-testid="best-hand-player-wins" class="block text-2xl tabular-nums text-default">{{ match.playerWins }}</strong>
        </div>
        <p class="text-sm font-semibold">Round {{ match.round }} of {{ BEST_HAND_RULES.rounds }}</p>
        <div class="text-sm text-muted">
          AI
          <strong data-testid="best-hand-ai-wins" class="block text-2xl tabular-nums text-default">{{ match.opponentWins }}</strong>
        </div>
      </div>

      <section v-if="!result" aria-labelledby="best-hand-cards" class="space-y-4">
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
            :disabled="selected.length === BEST_HAND_RULES.maxCards && !selected.includes(originalIndex)"
            @toggle="toggleCard(originalIndex)" />
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <UButton :disabled="!preview" icon="i-lucide-play" @click="commitSelection">Play hand</UButton>
          <UButton :disabled="!selected.length || !discardsLeft" variant="outline" color="neutral"
            icon="i-lucide-trash-2" @click="discardSelection">Discard</UButton>
          <UButton v-if="selected.length" variant="ghost" color="neutral" @click="selected = []">Clear</UButton>
        </div>
        <p aria-live="polite" class="min-h-6 text-sm text-muted" data-testid="best-hand-preview">
          <template v-if="preview">
            {{ preview.label }} · {{ preview.score }} points · {{ preview.cardPoints }} card points
          </template>
          <template v-else>Select cards to play or discard.</template>
        </p>
      </section>

      <section v-else data-testid="best-hand-reveal" aria-labelledby="best-hand-result" class="space-y-4">
        <div role="status">
          <h2 id="best-hand-result" class="text-xl font-semibold">{{ roundMessage }}</h2>
          <p v-if="result.player.score.score === result.opponent.score.score && result.outcome !== 'draw'"
            class="text-sm text-muted">Card points broke the round tie.</p>
          <p v-if="match.outcome && match.playerWins === match.opponentWins" class="text-sm text-muted">
            Match card points · You {{ match.playerCardPoints }} · AI {{ match.opponentCardPoints }}
          </p>
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          <section v-for="{ label, play } in revealedPlays" :key="label" :aria-label="label + ' played'"
            class="space-y-3 rounded-xl border border-default bg-elevated/30 p-4">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <h3 class="text-sm font-semibold">{{ label }}</h3>
              <strong class="tabular-nums">{{ play.score.score }} points</strong>
            </div>
            <p class="text-sm text-muted">{{ play.score.label }} · {{ play.score.cardPoints }} card points</p>
            <div class="flex gap-1.5" data-card-style="classic">
              <div v-for="card in play.cards" :key="cardIdentity(card)" class="w-10 sm:w-12">
                <PokerCard :card="card" :custom-color="suitColors[card.suit]" variant="preview" />
              </div>
            </div>
          </section>
        </div>
        <div data-testid="best-hand-ai-discards" class="text-sm text-muted">
          <p v-if="!result.opponentDiscards.length">AI kept its starting cards.</p>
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
        <UButton v-if="match.outcome" icon="i-lucide-rotate-ccw" @click="startMatch">Rematch</UButton>
        <UButton v-else icon="i-lucide-arrow-right" @click="nextRound">Next round</UButton>
      </section>
    </template>
  </UContainer>
</template>
