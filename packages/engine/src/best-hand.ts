import { CARD_RANKS, CARD_SUITS, type Card } from '@pokermanic/contracts';
import { listEligiblePokerHands, type ScoringOption } from './choices.js';
import { createStandardDeck, dealCards, shuffleDeck } from './deck.js';
import { cardIdentity } from './modifiers.js';

export const BEST_HAND_RULES = { handSize: 7, maxCards: 5, discards: 2, rounds: 5 } as const;
type Outcome = 'player' | 'opponent' | 'draw';

interface Seat {
  readonly hand: readonly Card[];
  readonly drawPile: readonly Card[];
  readonly discards: readonly (readonly Card[])[];
}

export interface BestHandMatch {
  readonly seed: number;
  readonly round: number;
  readonly player: Seat;
  readonly opponent: Seat;
  readonly playerWins: number;
  readonly opponentWins: number;
  readonly playerCardPoints: number;
  readonly opponentCardPoints: number;
  readonly result: BestHandRoundResult | null;
  readonly outcome: Outcome | null;
}

interface BestHandScore extends ScoringOption {
  readonly cardPoints: number;
}

const CARD_POINTS: Record<Card['rank'], number> = {
  '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10,
  J: 10, Q: 10, K: 10, A: 11,
};

interface BestHandPlay {
  readonly cards: readonly Card[];
  readonly score: BestHandScore;
}

interface BestHandRoundResult {
  readonly player: BestHandPlay;
  readonly opponent: BestHandPlay;
  readonly opponentDiscards: Seat['discards'];
  readonly outcome: Outcome;
}

interface OpponentView {
  readonly hand: Seat['hand'];
  readonly discards: Seat['discards'];
}

// Separate deterministic random streams keep the opponent's estimates independent of the deal.
function seededRandom(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let value = Math.imul(seed ^ (seed >>> 15), seed | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 0x100000000;
  };
}

function dealRound(seed: number, round: number) {
  const random = seededRandom(seed ^ Math.imul(round, 0x9e3779b9));
  const { hand, remainingDeck } = dealCards(shuffleDeck(createStandardDeck(), random), BEST_HAND_RULES.handSize);
  return {
    player: { hand, drawPile: remainingDeck, discards: [] },
    opponent: { hand: [...hand], drawPile: [...remainingDeck], discards: [] },
  };
}

export function startBestHandMatch(seed: number): BestHandMatch {
  const round = 1;
  return {
    seed, round, ...dealRound(seed, round),
    playerWins: 0, opponentWins: 0, playerCardPoints: 0, opponentCardPoints: 0,
    result: null, outcome: null,
  };
}

export function scoreBestHand(cards: readonly Card[]): BestHandScore {
  const options = listEligiblePokerHands(cards);
  // Score a full house once when its five cards also form overlapping smaller hands.
  const fullHouses = new Set(options.filter(option => option.category === 'full_house')
    .map(option => option.scoringCardIndices.join(',')));
  const best = options.reduce<BestHandScore | undefined>((highest, option) => {
    if (option.scoringCardIndices.length > BEST_HAND_RULES.maxCards) return highest;
    if (option.category === 'combination' && fullHouses.has(option.scoringCardIndices.join(','))) return highest;
    if (highest && option.score < highest.score) return highest;
    const cardPoints = option.scoringCardIndices.reduce((sum, index) => sum + CARD_POINTS[cards[index]!.rank], 0);
    return !highest || option.score > highest.score || cardPoints > highest.cardPoints
      ? { ...option, cardPoints } : highest;
  }, undefined);
  if (!best) throw new RangeError('Select cards to score.');
  return best;
}

function validateSelection(hand: readonly Card[], indices: readonly number[]): void {
  if (indices.length < 1 || indices.length > BEST_HAND_RULES.maxCards ||
    new Set(indices).size !== indices.length ||
    indices.some(index => !Number.isInteger(index) || index < 0 || index >= hand.length)) {
    throw new RangeError('Select one to five distinct cards from the hand.');
  }
}

function replaceCards(hand: readonly Card[], indices: readonly number[], replacements: readonly Card[]): Card[] {
  const chosen = new Set(indices);
  let next = 0;
  return hand.map((card, index) => chosen.has(index) ? replacements[next++]! : card);
}

function discard(seat: Seat, indices: readonly number[]): Seat {
  validateSelection(seat.hand, indices);
  if (seat.discards.length >= BEST_HAND_RULES.discards) throw new Error('No discards remaining.');
  return {
    hand: replaceCards(seat.hand, indices, seat.drawPile),
    drawPile: seat.drawPile.slice(indices.length),
    discards: [...seat.discards, seat.hand.filter((_, index) => indices.includes(index))],
  };
}

export function discardBestHandCards(match: BestHandMatch, indices: readonly number[]): BestHandMatch {
  if (match.result) throw new Error('This round is complete.');
  return { ...match, player: discard(match.player, indices) };
}

export function chooseBestHandDiscard(view: OpponentView, random: () => number): number[] {
  const { hand, discards } = view;
  const seen = new Set([...hand, ...discards.flat()].map(cardIdentity));
  const unseen = createStandardDeck().filter(card => !seen.has(cardIdentity(card)));
  const current = scoreBestHand(hand);
  const suited = CARD_SUITS.map(suit => hand.flatMap((card, index) => card.suit === suit ? [index] : []));
  const ranks = ['A', ...CARD_RANKS.filter(rank => rank !== 'A'), 'A'] as const;
  const straights = Array.from({ length: 10 }, (_, start) => {
    const window = ranks.slice(start, start + 5);
    return window.flatMap(rank => {
      const index = hand.findIndex(card => card.rank === rank);
      return index === -1 ? [] : [index];
    });
  });
  // Consider made hands, pair-to-trips draws, and nearby flushes and straights.
  const pairs = CARD_RANKS.map(rank => hand.flatMap((card, index) => card.rank === rank ? [index] : []));
  const highCards = hand.map((_, index) => index)
    .sort((a, b) => CARD_RANKS.indexOf(hand[b]!.rank) - CARD_RANKS.indexOf(hand[a]!.rank))
    .slice(0, 2);
  const holds = [
    current.scoringCardIndices, highCards, ...pairs.filter(pair => pair.length >= 2),
    ...[...suited, ...straights].filter(group => group.length >= 3),
  ];
  const candidates = new Map(holds.map(hold => {
    const indices = hand.flatMap((_, index) => hold.includes(index) ? [] : [index]);
    return [indices.join(','), indices] as const;
  }));
  const samples = Array.from({ length: 16 }, () => shuffleDeck(unseen, random));
  let best: number[] = [];
  let highestScore = current.score * samples.length;
  let highestCardPoints = current.cardPoints * samples.length;
  for (const indices of candidates.values()) {
    if (indices.length < 1 || indices.length > BEST_HAND_RULES.maxCards) continue;
    const estimates = samples.map(sample => scoreBestHand(replaceCards(hand, indices, sample)));
    const score = estimates.reduce((sum, hand) => sum + hand.score, 0);
    const cardPoints = estimates.reduce((sum, hand) => sum + hand.cardPoints, 0);
    const comparison = compareScores(score, highestScore, cardPoints, highestCardPoints);
    if (comparison === 'player' || (comparison === 'draw' && indices.length < best.length)) {
      highestScore = score;
      highestCardPoints = cardPoints;
      best = indices;
    }
  }
  return best;
}

function compareScores(player: number, opponent: number, playerCardPoints: number, opponentCardPoints: number): Outcome {
  if (player !== opponent) return player > opponent ? 'player' : 'opponent';
  if (playerCardPoints === opponentCardPoints) return 'draw';
  return playerCardPoints > opponentCardPoints ? 'player' : 'opponent';
}

export function commitBestHand(match: BestHandMatch, indices: readonly number[]): BestHandMatch {
  if (match.result) throw new Error('This round is complete.');
  validateSelection(match.player.hand, indices);
  const playerCards = match.player.hand.filter((_, index) => indices.includes(index));
  const player = { cards: playerCards, score: scoreBestHand(playerCards) };
  const random = seededRandom(match.seed ^ Math.imul(match.round, 0x85ebca6b));
  let opponentSeat = match.opponent;
  while (opponentSeat.discards.length < BEST_HAND_RULES.discards) {
    const chosen = chooseBestHandDiscard({ hand: opponentSeat.hand, discards: opponentSeat.discards }, random);
    if (!chosen.length) break;
    opponentSeat = discard(opponentSeat, chosen);
  }
  const best = scoreBestHand(opponentSeat.hand);
  const opponentCards = best.scoringCardIndices.map(index => opponentSeat.hand[index]!);
  const opponent = { cards: opponentCards, score: scoreBestHand(opponentCards) };
  const outcome = compareScores(player.score.score, opponent.score.score, player.score.cardPoints, opponent.score.cardPoints);
  const playerWins = match.playerWins + Number(outcome === 'player');
  const opponentWins = match.opponentWins + Number(outcome === 'opponent');
  const playerCardPoints = match.playerCardPoints + player.score.cardPoints;
  const opponentCardPoints = match.opponentCardPoints + opponent.score.cardPoints;
  const remainingRounds = BEST_HAND_RULES.rounds - match.round;
  const complete = remainingRounds === 0 || Math.abs(playerWins - opponentWins) > remainingRounds;
  return {
    ...match, playerWins, opponentWins, playerCardPoints, opponentCardPoints,
    result: { player, opponent, opponentDiscards: opponentSeat.discards, outcome },
    outcome: complete ? compareScores(playerWins, opponentWins, playerCardPoints, opponentCardPoints) : null,
  };
}

export function advanceBestHandRound(match: BestHandMatch): BestHandMatch {
  if (!match.result || match.outcome) throw new Error('There is no next round.');
  const round = match.round + 1;
  return { ...match, round, ...dealRound(match.seed, round), result: null };
}
