<script setup lang="ts">
import type { Card } from '@pokermanic/contracts';
import {
  BEST_HAND_RULES, advanceBestHandRound, scoreBestGolf, scoreBestHand, startBestHandMatch,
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

const sortMode = ref<HandSortMode>('rank');
const resultSortMode = ref<HandSortMode>('dealt');
const roundKey = computed(() => match.value ? `${match.value.seed}:${match.value.round}:${match.value.openingPokerReplays}` : '');

function startMatch() {
  const [seed] = crypto.getRandomValues(new Uint32Array(1));
  match.value = startBestHandMatch(seed!);
}

onMounted(() => {
  if (route.query.start === '1') startMatch();
});

function nextRound() {
  if (!match.value) return;
  match.value = advanceBestHandRound(match.value);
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

      <BestHandPoker v-if="match.game === 'poker'" :key="'Poker-' + roundKey" :match="match" v-model:sort-mode="sortMode" v-model:result-sort-mode="resultSortMode" @update="applyRoundResult" />
      <BestHandGolf v-else-if="match.game === 'golf'" :key="'Golf-' + roundKey" :match="match" v-model:sort-mode="sortMode" v-model:result-sort-mode="resultSortMode" @update="applyRoundResult" />
      <BestHandRun21 v-else-if="match.game === 'blackjack'" :key="'Run21-' + roundKey" :match="match" v-model:result-sort-mode="resultSortMode" @update="applyRoundResult" />
      <BestHandHighCard v-else :key="'HighCard-' + roundKey" :match="match" v-model:result-sort-mode="resultSortMode" @update="applyRoundResult" />

      <template v-if="match.result">
        <UButton v-if="match.outcome" icon="i-lucide-rotate-ccw" @click="startMatch">Rematch</UButton>
        <UButton v-else-if="match.result.replayOpeningPoker" icon="i-lucide-arrow-right" @click="nextRound">Play another Poker hand</UButton>
        <UButton v-else icon="i-lucide-arrow-right" @click="nextRound">Next round</UButton>
      </template>
    </template>
  </UContainer>
</template>
