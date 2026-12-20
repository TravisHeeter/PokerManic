<script setup lang="ts">
import type { Card } from '@pokermanic/contracts';
import {
  BEST_HAND_RULES, advanceBestHandRound, bestHandDrawsRemaining, cardIdentity, commitBestHand, discardBestHandCards,
  hitBestHand, scoreRun21Hand, scoreRun21, scoreBestGolf, scoreBestHand, bestHandPlayableCards, bestGolfCards, sortHandForDisplay, startBestHandMatch,
  type BestHandMatch, type HandSortMode,
} from '@pokermanic/engine';

useHead({ title: 'Best Hand vs. AI · PokerManic' });

const route = useRoute();
const toast = useToast();
const match = shallowRef<BestHandMatch | null>(null);
const recordKey = 'pokermanic.best-hand.record.v1';
const matchRecord = ref({
  wins: 0, losses: 0, draws: 0,
  games: { wins: 0, losses: 0, draws: 0 },
  winsByGame: { poker: 0, blackjack: 0, golf: 0, 'high-card': 0 },
  lifetimeCardPoints: 0,
  feats: { justBarely: false, sonOfA: false, cuuute: false, hellaPosh: false, skinAndBones: false, monkey: false },
});
const achievements = computed(() => [
  { id: 'first-game', name: 'First Hand', goal: 'Win a game.', progress: matchRecord.value.games.wins, target: 1 },
  { id: 'ten-games', name: 'On a Roll', goal: 'Win 10 games.', progress: matchRecord.value.games.wins, target: 10 },
  { id: 'first-match', name: 'First Match', goal: 'Win a match.', progress: matchRecord.value.wins, target: 1 },
  { id: 'five-matches', name: 'Table Regular', goal: 'Win 5 matches.', progress: matchRecord.value.wins, target: 5 },
  { id: 'poker', name: 'Poker Winner', goal: 'Win a Poker game.', progress: matchRecord.value.winsByGame.poker, target: 1 },
  { id: 'blackjack', name: 'Run 21 Winner', goal: 'Win a Run 21 game.', progress: matchRecord.value.winsByGame.blackjack, target: 1 },
  { id: 'golf', name: 'Golf Winner', goal: 'Win a Golf game.', progress: matchRecord.value.winsByGame.golf, target: 1 },
  { id: 'high-card', name: 'High Card Winner', goal: 'Win a High Card game.', progress: matchRecord.value.winsByGame['high-card'], target: 1 },
  {
    id: 'all-games', name: 'All-Rounder', goal: 'Win a game in each of the four modes.',
    progress: Object.values(matchRecord.value.winsByGame).filter(wins => wins > 0).length, target: 4,
  },
  { id: 'just-barely', name: 'Just Barely', goal: 'Win a match tied on round wins by 1–10 card points.', progress: Number(matchRecord.value.feats.justBarely), target: 1 },
  { id: 'son-of-a', name: 'Son of a', goal: 'Lose a match tied on round wins by 1–10 card points.', progress: Number(matchRecord.value.feats.sonOfA), target: 1 },
  ...[1000, 2000, 3000].map(target => ({
    id: `card-points-${target}`, name: 'M'.repeat(target / 1000),
    goal: `Score ${target} lifetime card points.`, progress: matchRecord.value.lifetimeCardPoints, target,
  })),
  { id: 'cuuute', name: 'Cuuute', goal: 'Finish a Golf hand with fewer than 20 card points.', progress: Number(matchRecord.value.feats.cuuute), target: 1 },
  { id: 'hella-posh', name: 'Hella Posh', goal: 'Score a Royal Flush in Poker.', progress: Number(matchRecord.value.feats.hellaPosh), target: 1 },
  { id: 'skin-and-bones', name: 'Skin and Bones', goal: 'Score four 2s in Golf or Poker.', progress: Number(matchRecord.value.feats.skinAndBones), target: 1 },
  { id: 'monkey', name: "This Monkey's Gone to Heaven", goal: 'Score a Poker straight containing 5, 6, and 7.', progress: Number(matchRecord.value.feats.monkey), target: 1 },
].map(entry => ({ ...entry, unlocked: entry.progress >= entry.target })));
const unlockedAchievements = computed(() => achievements.value.filter(entry => entry.unlocked));
function showAchievementToast(name: string) {
  toast.add({ title: 'Achievement unlocked', description: name, icon: 'i-lucide-trophy', color: 'success' });
}

function storedCount(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}
const outcomeCounter = { player: 'wins', opponent: 'losses', draw: 'draws' } as const;

onMounted(() => {
  try {
    const stored = JSON.parse(localStorage.getItem(recordKey) ?? '{}');
    if (Number.isSafeInteger(stored?.wins) && stored.wins >= 0 &&
        Number.isSafeInteger(stored?.losses) && stored.losses >= 0) {
      matchRecord.value = {
        wins: stored.wins,
        losses: stored.losses,
        draws: Number.isSafeInteger(stored.draws) && stored.draws >= 0 ? stored.draws : 0,
        games: {
          wins: Number.isSafeInteger(stored.games?.wins) && stored.games.wins >= 0 ? stored.games.wins : 0,
          losses: Number.isSafeInteger(stored.games?.losses) && stored.games.losses >= 0 ? stored.games.losses : 0,
          draws: Number.isSafeInteger(stored.games?.draws) && stored.games.draws >= 0 ? stored.games.draws : 0,
        },
        winsByGame: {
          poker: storedCount(stored.winsByGame?.poker),
          blackjack: storedCount(stored.winsByGame?.blackjack),
          golf: storedCount(stored.winsByGame?.golf),
          'high-card': storedCount(stored.winsByGame?.['high-card']),
        },
        lifetimeCardPoints: storedCount(stored.lifetimeCardPoints),
        feats: {
          justBarely: stored.feats?.justBarely === true,
          sonOfA: stored.feats?.sonOfA === true,
          cuuute: stored.feats?.cuuute === true,
          hellaPosh: stored.feats?.hellaPosh === true,
          skinAndBones: stored.feats?.skinAndBones === true,
          monkey: stored.feats?.monkey === true,
        },
      };
    }
  } catch {
    // The record still works for the current session when storage is unavailable.
  }
});

function recordAchievementProgress(match: BestHandMatch, play: NonNullable<BestHandMatch['result']>['player']) {
  const record = matchRecord.value;
  const golfTotal = match.game === 'golf' ? scoreBestGolf(play.cards).total : null;
  record.lifetimeCardPoints += golfTotal ?? play.score.cardPoints;

  const margin = match.playerCardPoints - match.opponentCardPoints;
  if (match.outcome && match.playerWins === match.opponentWins && Math.abs(margin) <= 10) {
    record.feats.justBarely ||= match.outcome === 'player' && margin > 0;
    record.feats.sonOfA ||= match.outcome === 'opponent' && margin < 0;
  }

  const pokerScore = match.game === 'poker' ? scoreBestHand(play.cards) : null;
  if (golfTotal !== null) record.feats.cuuute ||= golfTotal < 20;
  if (golfTotal !== null || pokerScore) {
    const scoringCards = pokerScore ? pokerScore.scoringCardIndices.map(index => play.cards[index]!) : play.cards;
    record.feats.skinAndBones ||= scoringCards.filter(card => card.rank === '2').length === 4;
    record.feats.hellaPosh ||= pokerScore?.category === 'royal_flush';
    if (pokerScore?.category === 'straight' || pokerScore?.category === 'straight_flush') {
      const ranks = new Set<Card['rank']>(scoringCards.map(card => card.rank));
      record.feats.monkey ||= ranks.has('5') && ranks.has('6') && ranks.has('7');
    }
  }
}

function applyRoundResult(next: BestHandMatch) {
  const previous = match.value;
  match.value = next;
  if (previous?.result || !next.result || next.result.replayOpeningPoker) return;
  const previouslyUnlocked = new Set(unlockedAchievements.value.map(entry => entry.id));
  matchRecord.value.games[outcomeCounter[next.result.outcome]]++;
  if (next.result.outcome === 'player') matchRecord.value.winsByGame[next.game]++;
  if (next.outcome && !previous?.outcome) matchRecord.value[outcomeCounter[next.outcome]]++;
  recordAchievementProgress(next, next.result.player);
  unlockedAchievements.value
    .filter(entry => !previouslyUnlocked.has(entry.id))
    .forEach(entry => showAchievementToast(entry.name));
  try {
    localStorage.setItem(recordKey, JSON.stringify(matchRecord.value));
  } catch {
    // Keep the in-memory record if the browser blocks storage.
  }
}

const selected = ref<number[]>([]);
const sortMode = ref<HandSortMode>('rank');
const resultSortMode = ref<HandSortMode>('dealt');
const sortOptions = [
  { mode: 'dealt', label: 'Dealt order' },
  { mode: 'rank', label: 'Rank' },
  { mode: 'suit', label: 'Suit' },
] as const;
const gameDetails = {
  poker: { title: 'Best Poker Hand', rules: 'Draw seven cards from your deck. Use personal cards and the shared pool to play up to five cards. Only personal cards may be discarded. Card points break equal scores. Face cards count 10 and aces 11.' },
  blackjack: { title: 'Run 21', rules: 'Build five independent hands. Hits use the discard pool. Exactly 21 or five cards locks for 21 points; busts lock for zero. Play all five hands together.' },
  'high-card': { title: 'High Card', rules: 'Each side reveals the next card from their deck. Highest rank wins, with ace high. Equal ranks draw.' },
  golf: { title: 'Golf', rules: 'Choose five cards from your hand and the shared pool for the lowest total. Only personal cards may be discarded (up to two actions). Your score is 100 minus your total. Face cards count 10 and aces 11.' },
} as const;
const game = computed(() => match.value ? gameDetails[match.value.game] : null);
const playerHand = computed(() => match.value?.player.hand ?? []);
const availableCards = computed(() => match.value ? bestHandPlayableCards(match.value) : []);
const sharedPool = computed(() => match.value && (match.value.game === 'poker' || match.value.game === 'golf') ? match.value.cardPool : []);
const personalSelected = computed(() => selected.value.filter(index => index < playerHand.value.length));
const displayedCards = computed(() => sortHandForDisplay(playerHand.value, sortMode.value));
const result = computed(() => match.value?.result);
const discardsLeft = computed(() => BEST_HAND_RULES.discards - (match.value?.player.discards.length ?? 0));
const lastDiscardCount = computed(() => match.value?.player.discards.at(-1)?.length ?? 0);
const redrawsLeft = computed(() => match.value?.player.redrawsLeft ?? 0);
const drawsLeft = computed(() => match.value ? bestHandDrawsRemaining(match.value) : 0);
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
const run21Hands = computed(() => match.value?.game === 'blackjack' ? match.value.player.run21Hands ?? [] : []);
const blackjack = computed(() => match.value?.game === 'blackjack' ? scoreRun21(run21Hands.value) : null);
const golf = computed(() => {
  if (match.value?.game !== 'golf') return null;
  const picked = availableCards.value.filter((_, index) => selected.value.includes(index));
  return picked.length === 5 ? scoreBestGolf(picked) : scoreBestGolf(bestGolfCards(availableCards.value));
});
const preview = computed(() => {
  if (match.value?.game !== 'poker') return null;
  const cards = availableCards.value.filter((_, index) => selected.value.includes(index));
  return cards.length ? scoreBestHand(cards) : null;
});
const roundMessage = computed(() => {
  if (!result.value || !match.value) return '';
  if (result.value.replayOpeningPoker) return 'Opening Poker hand tied';
  if (match.value.outcome === 'player') return 'You win the match';
  if (match.value.outcome === 'opponent') return 'AI wins the match';
  if (match.value.outcome === 'draw') return 'Match drawn';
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

function startMatch() {
  const [seed] = crypto.getRandomValues(new Uint32Array(1));
  match.value = startBestHandMatch(seed!);
  selected.value = [];
}

onMounted(() => {
  if (route.query.start === '1') startMatch();
});

function toggleCard(index: number) {
  if (selected.value.includes(index)) {
    selected.value = selected.value.filter(value => value !== index);
  } else if (selected.value.length < BEST_HAND_RULES.maxCards) {
    selected.value = [...selected.value, index];
  }
}

function discardSelection() {
  if (!match.value || discardBlockReason.value) return;
  match.value = discardBestHandCards(match.value, selected.value);
  selected.value = [];
}

function commitSelection() {
  if (!match.value || (match.value.game === 'poker' && !selected.value.length) ||
      (match.value.game === 'golf' && selected.value.length !== 5)) return;
  applyRoundResult(commitBestHand(match.value, match.value.game === 'poker' || match.value.game === 'golf' ? selected.value : []));
  selected.value = [];
}

function hitCard(handIndex: number) {
  if (!match.value) return;
  match.value = hitBestHand(match.value, handIndex);
  selected.value = [];
}

function nextRound() {
  if (!match.value) return;
  match.value = advanceBestHandRound(match.value);
  selected.value = [];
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
      <UButton to="/modes" variant="ghost" color="neutral" icon="i-lucide-arrow-left">Game modes</UButton>
    </nav>

    <header class="space-y-2">
      <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 class="text-3xl font-bold sm:text-5xl">Best Hand vs. AI</h1>
        <UModal title="Best Hand achievements">
          <UButton color="neutral" variant="outline" icon="i-lucide-trophy">
            Achievements ({{ unlockedAchievements.length }}/{{ achievements.length }})
          </UButton>
          <template #body>
            <ul class="divide-y divide-default">
              <li v-for="entry in achievements" :key="entry.id" class="flex items-center gap-3 py-3">
                <UIcon
                  :name="entry.unlocked ? 'i-lucide-trophy' : 'i-lucide-lock'"
                  :class="entry.unlocked ? 'text-amber-500' : 'text-muted'"
                  class="size-5 shrink-0"
                  aria-hidden="true"
                />
                <div class="min-w-0 flex-1">
                  <p class="font-semibold">{{ entry.name }}</p>
                  <p class="text-sm text-muted">{{ entry.goal }}</p>
                </div>
                <span class="shrink-0 text-sm tabular-nums">
                  {{ entry.unlocked ? 'Unlocked' : `${entry.progress}/${entry.target}` }}
                </span>
              </li>
            </ul>
            <UButton class="mt-4" color="neutral" variant="outline" @click="showAchievementToast('Test')">
              Test
            </UButton>
          </template>
        </UModal>
        <UModal title="Best Hand rules">
          <UButton label="Rules" color="neutral" variant="outline" />
          <template #body>
            <p class="max-w-xl text-muted">
              Open with Poker, then mix in Run 21, Golf, and High Card. Four cards are reserved as the shared pool for Poker and Golf for the entire match. You and the AI each draw from your own copy of the same shuffled deck. Each side starts with {{ BEST_HAND_RULES.redrawBudget }} redraws to spend across Poker, Golf, and Run 21. If both pools are empty and both decks are at the same position after a round, each side gets {{ BEST_HAND_RULES.redrawRefill }} more redraws before the next round. High Card only comes up when your discard counts and deck positions differ.
            </p>
          </template>
        </UModal>
      </div>
      <div aria-live="polite" class="max-w-xs overflow-hidden rounded-lg border border-default">
        <table class="w-full text-center text-sm tabular-nums">
          <caption class="sr-only">Best Hand records</caption>
          <thead class="bg-elevated text-muted">
            <tr>
              <th scope="col" class="px-3 py-2 text-left"><span class="sr-only">Record</span></th>
              <th scope="col" class="border-l border-default px-3 py-2"><abbr title="Wins" class="no-underline">W</abbr></th>
              <th scope="col" class="border-l border-default px-3 py-2"><abbr title="Losses" class="no-underline">L</abbr></th>
              <th scope="col" class="border-l border-default px-3 py-2"><abbr title="Draws" class="no-underline">D</abbr></th>
            </tr>
          </thead>
          <tbody>
            <tr class="border-t border-default">
              <th scope="row" class="px-3 py-2 text-left font-semibold">Match</th>
              <td class="border-l border-default px-3 py-2">{{ matchRecord.wins }}</td>
              <td class="border-l border-default px-3 py-2">{{ matchRecord.losses }}</td>
              <td class="border-l border-default px-3 py-2">{{ matchRecord.draws }}</td>
            </tr>
            <tr class="border-t border-default">
              <th scope="row" class="px-3 py-2 text-left font-semibold">Games</th>
              <td class="border-l border-default px-3 py-2">{{ matchRecord.games.wins }}</td>
              <td class="border-l border-default px-3 py-2">{{ matchRecord.games.losses }}</td>
              <td class="border-l border-default px-3 py-2">{{ matchRecord.games.draws }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </header>

    <div v-if="!match && route.query.start !== '1'">
      <UButton size="lg" icon="i-lucide-play" @click="startMatch">Start match</UButton>
    </div>

    <template v-if="match">
      <div class="grid grid-cols-3 items-center gap-2 rounded-xl border border-default bg-elevated/40 p-4 text-center">
        <div class="text-sm text-muted">
          You
          <strong data-testid="best-hand-player-wins" class="block text-2xl tabular-nums text-default">{{ match.playerWins }}</strong>
          <span class="block">Discard Pool: {{ match.player.redrawsLeft }}</span>
        </div>
        <p class="text-sm font-semibold">Round {{ match.round }} of {{ BEST_HAND_RULES.rounds }}</p>
        <div class="text-sm text-muted">
          AI
          <strong data-testid="best-hand-ai-wins" class="block text-2xl tabular-nums text-default">{{ match.opponentWins }}</strong>
          <span class="block">Discard Pool: {{ match.opponent.redrawsLeft }}</span>
        </div>
      </div>

      <div v-if="game" class="space-y-1">
        <h2 class="text-xl font-semibold" data-testid="best-hand-round-game">{{ game.title }}</h2>
        <p v-if="!result" class="text-sm text-muted">{{ game.rules }}</p>
      </div>

      <UButton v-if="!result && match.game === 'high-card'" icon="i-lucide-eye" @click="commitSelection">
        Reveal cards
      </UButton>

      <section v-else-if="!result && blackjack" class="space-y-4" aria-label="Run 21 hands">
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
          <strong class="text-5xl font-bold tabular-nums text-success">{{ blackjack.score }}</strong>
          <span class="text-muted"> / 105</span>
        </p>
        <UButton block size="xl" icon="i-lucide-play" @click="commitSelection">PLAY</UButton>
      </section>
      <section v-else-if="!result" aria-labelledby="best-hand-cards" class="space-y-4">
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
          <p v-if="!blackjack" class="text-sm text-muted" data-testid="best-hand-discards">{{ discardsLeft }} {{ discardsLeft === 1 ? 'discard' : 'discards' }} left</p>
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

        <p v-if="golf" aria-live="polite" aria-atomic="true" class="space-y-1" data-testid="best-hand-preview">
          <span class="block text-sm font-medium text-muted">{{ selected.length === 5 ? 'Hand score' : 'Best available score' }}</span>
          <strong class="block text-5xl leading-none font-bold text-success tabular-nums">{{ golf.score }}</strong>
          <span class="block text-sm text-muted">{{ golf.total }} card points</span>
        </p>

        <div class="flex flex-wrap items-center gap-2">
            <UButton :disabled="golf ? selected.length !== 5 : !preview" icon="i-lucide-play" @click="commitSelection">Play hand</UButton>
            <UButton :disabled="Boolean(discardBlockReason)" variant="outline" color="neutral"
              aria-describedby="best-hand-discard-help" icon="i-lucide-trash-2" @click="discardSelection">Discard</UButton>
            <UButton v-if="selected.length" variant="ghost" color="neutral" @click="selected = []">Clear</UButton>
        </div>
        <p v-if="!blackjack" id="best-hand-discard-help" aria-live="polite" class="text-sm text-muted">
          <span class="font-semibold text-default">Discard Pool: {{ selected.length ? `${selected.length}/${redrawsLeft}` : redrawsLeft }}</span>
          <span v-if="lastDiscardCount && !selected.length" class="block">
            Last discard replaced {{ lastDiscardCount }} {{ lastDiscardCount === 1 ? 'card' : 'cards' }}.
          </span>
          {{ discardBlockReason || `Discarding ${selected.length} will use ${selected.length} ${selected.length === 1 ? 'redraw' : 'redraws'}.` }}
        </p>
        <p v-if="!golf" aria-live="polite" class="min-h-6 text-sm text-muted" data-testid="best-hand-preview">
          <template v-if="preview">
            {{ preview.label }} · {{ preview.score }} points · {{ preview.cardPoints }} card points
          </template>
          <template v-else>Select cards to play or discard.</template>
        </p>
      </section>

      <section v-else data-testid="best-hand-reveal" aria-labelledby="best-hand-result" class="space-y-4">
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
        <div v-if="match.game !== 'blackjack' && revealedPlays.some(({ play }) => play.cards.length > 1)"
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
              <strong v-if="match.game !== 'high-card'" class="tabular-nums">{{ play.score.score }} points</strong>
            </div>
            <p class="text-sm text-muted">
              {{ play.score.label }}<template v-if="match.game === 'poker'"> · {{ play.score.cardPoints }} card points</template>
            </p>
            <div v-if="play.run21Hands" class="space-y-2">
              <div v-for="(cards, index) in play.run21Hands" :key="index" class="rounded-md border p-2"
                :class="scoreRun21Hand(cards).bust ? 'border-red-500' : scoreRun21Hand(cards).locked ? 'border-amber-400' : 'border-default'">
                <div class="flex flex-wrap items-center gap-1.5">
                  <strong class="w-8 tabular-nums" :class="scoreRun21Hand(cards).bust ? 'text-error' : scoreRun21Hand(cards).locked ? 'text-amber-400' : ''">{{ scoreRun21Hand(cards).score }}</strong>
                  <span v-for="card in cards" :key="cardIdentity(card)" class="rounded bg-stone-50 px-1.5 py-1 font-bold" :style="{ color: suitColors[card.suit] }">{{ cardLabel(card) }}</span>
                </div>
              </div>
            </div>
            <ul v-else class="flex flex-wrap gap-1.5" aria-label="Revealed cards">
              <li v-for="{ card } in sortHandForDisplay(play.cards, resultSortMode)" :key="cardIdentity(card)"
                class="flex h-14 w-10 flex-col items-center justify-center gap-1 rounded-md border border-stone-300 bg-stone-50 shadow-sm sm:h-16 sm:w-12"
                :style="{ color: suitColors[card.suit] }">
                <span class="sr-only">{{ card.rank }} of {{ card.suit }}</span>
                <span aria-hidden="true" class="font-serif text-lg leading-none font-bold">{{ card.rank }}</span>
                <span aria-hidden="true" class="pm-card-suit text-xl leading-none">{{ suitSymbols[card.suit] }}</span>
              </li>
            </ul>
          </section>
        </div>
        <div v-if="match.game === 'poker' || match.game === 'golf'" data-testid="best-hand-ai-discards" class="text-sm text-muted">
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
        <UButton v-if="match.outcome" icon="i-lucide-rotate-ccw" @click="startMatch">Rematch</UButton>
        <UButton v-else-if="result.replayOpeningPoker" icon="i-lucide-arrow-right" @click="nextRound">Play another Poker hand</UButton>
        <UButton v-else icon="i-lucide-arrow-right" @click="nextRound">Next round</UButton>
      </section>
    </template>
  </UContainer>
</template>
