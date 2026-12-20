import { CARD_RANKS, CARD_SUITS, type Card } from '@pokermanic/contracts';
import { listEligiblePokerHands, type ScoringOption } from './choices.js';
import { createStandardDeck, dealCards, shuffleDeck } from './deck.js';
import { cardIdentity } from './modifiers.js';

export const BEST_HAND_RULES = { handSize: 7, poolSize: 4, maxCards: 5, discards: 2, redrawBudget: 8, redrawRefill: 3, rounds: 5 } as const;
type Outcome = 'player' | 'opponent' | 'draw';
const SIDE_GAMES = ['blackjack', 'high-card', 'golf'] as const;
const ROUND_GAMES = ['poker', ...SIDE_GAMES] as const;
type RoundGame = typeof ROUND_GAMES[number];

interface Seat {
  readonly hand: readonly Card[];
  readonly drawPile: readonly Card[];
  readonly redrawsLeft: number;
  readonly discards: readonly (readonly Card[])[];
  readonly run21Hands?: readonly (readonly Card[])[];
}

export interface BestHandMatch {
  readonly seed: number;
  readonly round: number;
  readonly openingPokerReplays: number;
  readonly game: RoundGame;
  readonly gameOrder: readonly RoundGame[];
  readonly cardPool: readonly Card[];
  readonly player: Seat;
  readonly opponent: Seat;
  readonly playerWins: number;
  readonly opponentWins: number;
  readonly playerCardPoints: number;
  readonly opponentCardPoints: number;
  readonly discardDifference: number;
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
  readonly run21Hands?: readonly (readonly Card[])[];
  readonly score: { readonly score: number; readonly label: string; readonly cardPoints: number };
}

interface BestHandRoundResult {
  readonly player: BestHandPlay;
  readonly opponent: BestHandPlay;
  readonly opponentDiscards: Seat['discards'];
  readonly cardPointsBrokeTie: boolean;
  readonly redrawRefill: number;
  readonly replayOpeningPoker: boolean;
  readonly outcome: Outcome;
}

interface OpponentView {
  readonly hand: Seat['hand'];
  readonly discards: Seat['discards'];
  readonly cardPool?: readonly Card[];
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

const OPENING_CARDS: Record<RoundGame, number> = {
  poker: BEST_HAND_RULES.handSize, blackjack: 5, 'high-card': 1, golf: BEST_HAND_RULES.handSize,
};

type DrawState = Pick<Seat, 'drawPile' | 'redrawsLeft'>;

function dealRound(player: DrawState, opponent: DrawState, plannedGame: RoundGame, discardDifference: number) {
  const game = plannedGame === 'high-card' && (discardDifference === 0 || player.drawPile.length === opponent.drawPile.length)
    ? 'blackjack' : plannedGame;
  const dealSeat = ({ drawPile, redrawsLeft }: DrawState): Seat => {
    const { hand, remainingDeck } = dealCards(drawPile, OPENING_CARDS[game]);
    return { hand, redrawsLeft, drawPile: remainingDeck, discards: [], ...(game === 'blackjack' ? { run21Hands: hand.map(card => [card]) } : {}) };
  };
  return { game, player: dealSeat(player), opponent: dealSeat(opponent) };
}

function reservedCards(match: BestHandMatch): number {
  // Reserve five cards for High Card slots that may become Run 21.
  return match.gameOrder.slice(match.round).reduce((count, game) =>
    count + OPENING_CARDS[game === 'high-card' ? 'blackjack' : game], 0);
}

export function bestHandDrawsRemaining(match: BestHandMatch): number {
  return match.player.drawPile.length - reservedCards(match);
}

export function startBestHandMatch(seed: number): BestHandMatch {
  const round = 1;
  const randomGames = seededRandom(seed ^ 0x27d4eb2d);
  const gameOrder: RoundGame[] = [
    'poker', ...shuffleDeck(SIDE_GAMES, randomGames),
    ...shuffleDeck(ROUND_GAMES, randomGames),
  ];
  const matchGames = gameOrder.slice(0, BEST_HAND_RULES.rounds);
  const shuffled = shuffleDeck(createStandardDeck(), seededRandom(seed ^ 0x9e3779b9));
  const cardPool = shuffled.slice(0, BEST_HAND_RULES.poolSize);
  const startingDraws = {
    drawPile: shuffled.slice(BEST_HAND_RULES.poolSize),
    redrawsLeft: BEST_HAND_RULES.redrawBudget,
  };
  return {
    seed, round, openingPokerReplays: 0, gameOrder: matchGames, cardPool, ...dealRound(startingDraws, startingDraws, 'poker', 0),
    playerWins: 0, opponentWins: 0, playerCardPoints: 0, opponentCardPoints: 0,
    discardDifference: 0, result: null, outcome: null,
  };
}

export function scoreBestHand(cards: readonly Card[]): BestHandScore {
  const options = listEligiblePokerHands(cards, {}, BEST_HAND_RULES.maxCards);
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

export function scoreBestBlackjack(cards: readonly Card[]) {
  let total = cards.reduce((sum, card) => sum + CARD_POINTS[card.rank], 0);
  let softAces = cards.filter(card => card.rank === 'A').length;
  while (total > 21 && softAces > 0) {
    total -= 10;
    softAces--;
  }
  const bust = total > 21;
  return {
    score: total,
    label: bust ? 'Bust' : total === 21 ? 'Twenty-one' : softAces > 0 ? 'Soft hand' : 'Blackjack hand',
    cardPoints: bust ? 0 : total,
  };
}

export function scoreBestGolf(cards: readonly Card[]) {
  if (cards.length !== BEST_HAND_RULES.maxCards) throw new RangeError('Golf scores exactly five cards.');
  const total = cards.reduce((sum, card) => sum + CARD_POINTS[card.rank], 0);
  const score = 100 - total;
  return { score, total, label: `${total} card points`, cardPoints: score };
}

export function bestHandPlayableCards(match: BestHandMatch): readonly Card[] {
  return match.game === 'poker' || match.game === 'golf' ? [...match.player.hand, ...match.cardPool] : match.player.hand;
}

export function bestGolfCards(cards: readonly Card[]): Card[] {
  return [...cards].sort((a, b) => CARD_POINTS[a.rank] - CARD_POINTS[b.rank]).slice(0, BEST_HAND_RULES.maxCards);
}

export function scoreRun21Hand(cards: readonly Card[]) {
  const raw = scoreBestBlackjack(cards);
  if (cards.length === BEST_HAND_RULES.maxCards) return { score: 21, label: 'Five-card 21', locked: true, bust: false };
  const bust = raw.score > 21;
  return { score: bust ? 0 : raw.score, label: raw.label, locked: bust || raw.score === 21, bust };
}

export function scoreRun21(hands: readonly (readonly Card[])[]) {
  const score = hands.reduce((sum, cards) => sum + scoreRun21Hand(cards).score, 0);
  return { score, cardPoints: score, label: 'Run 21' };
}

function scoreHighCard(card: Card) {
  return { score: CARD_RANKS.indexOf(card.rank) + 2, label: card.rank + ' high', cardPoints: CARD_POINTS[card.rank] };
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
  if (indices.length > seat.redrawsLeft) throw new Error('Not enough redraws remaining in the match.');
  if (indices.length > seat.drawPile.length) throw new Error('Not enough cards to discard.');
  return {
    hand: replaceCards(seat.hand, indices, seat.drawPile),
    drawPile: seat.drawPile.slice(indices.length),
    redrawsLeft: seat.redrawsLeft - indices.length,
    discards: [...seat.discards, seat.hand.filter((_, index) => indices.includes(index))],
  };
}

export function discardBestHandCards(match: BestHandMatch, indices: readonly number[]): BestHandMatch {
  if (match.result) throw new Error('This round is complete.');
  if (match.game === 'high-card') throw new Error('High Card has no discards.');
  if (match.game === 'blackjack') throw new Error('Blackjack has no discards.');
  if (indices.length > bestHandDrawsRemaining(match)) throw new Error('Not enough cards to discard.');
  return { ...match, player: discard(match.player, indices) };
}

function hit(seat: Seat, handIndex: number): Seat {
  const hands = seat.run21Hands;
  if (!hands || !hands[handIndex] || scoreRun21Hand(hands[handIndex]!).locked) throw new Error('This hand cannot hit.');
  const { hand, remainingDeck } = dealCards(seat.drawPile, 1);
  return { ...seat, run21Hands: hands.map((cards, index) => index === handIndex ? [...cards, ...hand] : cards),
    drawPile: remainingDeck, redrawsLeft: seat.redrawsLeft - 1 };
}

export function hitBestHand(match: BestHandMatch, handIndex: number): BestHandMatch {
  if (match.game !== 'blackjack' || match.result || match.player.redrawsLeft <= 0 || bestHandDrawsRemaining(match) <= 0) {
    throw new Error('You cannot hit now.');
  }
  return { ...match, player: hit(match.player, handIndex) };
}

function unseenCards({ hand, discards, cardPool = [] }: OpponentView): Card[] {
  const seen = new Set([...hand, ...discards.flat(), ...cardPool].map(cardIdentity));
  return createStandardDeck().filter(card => !seen.has(cardIdentity(card)));
}

export function chooseBestHandDiscard(
  view: OpponentView, random: () => number, maxCards: number = BEST_HAND_RULES.maxCards,
): number[] {
  const { hand, cardPool = [] } = view;
  const available = [...hand, ...cardPool];
  const unseen = unseenCards(view);
  const current = scoreBestHand(available);
  const suited = CARD_SUITS.map(suit => available.flatMap((card, index) => card.suit === suit ? [index] : []));
  const ranks = ['A', ...CARD_RANKS.filter(rank => rank !== 'A'), 'A'] as const;
  const straights = Array.from({ length: 10 }, (_, start) => {
    const window = ranks.slice(start, start + 5);
    return window.flatMap(rank => {
      const index = available.findIndex(card => card.rank === rank);
      return index === -1 ? [] : [index];
    });
  });
  // Consider made hands, pair-to-trips draws, and nearby flushes and straights.
  const pairs = CARD_RANKS.map(rank => available.flatMap((card, index) => card.rank === rank ? [index] : []));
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
    if (indices.length < 1 || indices.length > maxCards) continue;
    const estimates = samples.map(sample => scoreBestHand([...replaceCards(hand, indices, sample), ...cardPool]));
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

function playRun21Opponent(seat: Seat, reserved: number, cardPool: readonly Card[]): Seat {
  // Choose the hit offering the highest expected immediate gain using visible cards only.
  while (seat.redrawsLeft > 0 && seat.drawPile.length > reserved) {
    const hands = seat.run21Hands!;
    const unseen = unseenCards({ hand: hands.flat(), discards: [], cardPool });
    const choices = hands.map((cards, index) => {
      const current = scoreRun21Hand(cards);
      const gain = current.locked || !unseen.length ? -Infinity : unseen.reduce((sum, card) =>
        sum + scoreRun21Hand([...cards, card]).score - current.score, 0) / unseen.length;
      return { index, gain };
    }).sort((a, b) => b.gain - a.gain);
    if (!choices[0] || choices[0].gain <= 0) break;
    seat = hit(seat, choices[0].index);
  }
  return seat;
}

function playGolfOpponent(seat: Seat, reserved: number, cardPool: readonly Card[]): Seat {
  while (seat.discards.length < BEST_HAND_RULES.discards && seat.redrawsLeft > 0 && seat.drawPile.length > reserved) {
    const unseen = unseenCards({ ...seat, cardPool });
    const available = [...seat.hand, ...cardPool];
    const cutoff = CARD_POINTS[bestGolfCards(available).at(-1)!.rank];
    if (!unseen.some(card => CARD_POINTS[card.rank] < cutoff)) break;
    const indices = seat.hand.map((card, index) => ({ index, points: CARD_POINTS[card.rank] }))
      .filter(({ points }) => points >= cutoff)
      .sort((a, b) => b.points - a.points)
      .slice(0, Math.min(BEST_HAND_RULES.maxCards, seat.redrawsLeft, seat.drawPile.length - reserved))
      .map(({ index }) => index);
    if (!indices.length) break;
    seat = discard(seat, indices);
  }
  return seat;
}

export function commitBestHand(match: BestHandMatch, indices: readonly number[] = []): BestHandMatch {
  if (match.result) throw new Error('This round is complete.');
  if (match.game !== 'poker' && match.game !== 'golf' && indices.length) throw new RangeError('This game plays the entire hand.');
  if (match.game === 'high-card') {
    const player = { cards: match.player.hand, score: scoreHighCard(match.player.hand[0]!) };
    const opponent = { cards: match.opponent.hand, score: scoreHighCard(match.opponent.hand[0]!) };
    return finishRound(match, player, opponent, match.opponent, compareScores(player.score.score, opponent.score.score, 0, 0));
  }
  if (match.game === 'blackjack') {
    const seat = playRun21Opponent(match.opponent, reservedCards(match), match.cardPool);
    const playerHands = match.player.run21Hands!;
    const opponentHands = seat.run21Hands!;
    const player = { cards: playerHands.flat(), run21Hands: playerHands, score: scoreRun21(playerHands) };
    const opponent = { cards: opponentHands.flat(), run21Hands: opponentHands, score: scoreRun21(opponentHands) };
    return finishRound(match, player, opponent, seat,
      compareScores(player.score.cardPoints, opponent.score.cardPoints, 0, 0));
  }
  if (match.game === 'golf') {
    const available = bestHandPlayableCards(match);
    validateSelection(available, indices);
    if (indices.length !== BEST_HAND_RULES.maxCards) throw new RangeError('Select five cards for Golf.');
    const seat = playGolfOpponent(match.opponent, reservedCards(match), match.cardPool);
    const playerCards = indices.map(index => available[index]!);
    const opponentCards = bestGolfCards([...seat.hand, ...match.cardPool]);
    const player = { cards: playerCards, score: scoreBestGolf(playerCards) };
    const opponent = { cards: opponentCards, score: scoreBestGolf(opponentCards) };
    return finishRound(match, player, opponent, seat, compareScores(player.score.score, opponent.score.score, 0, 0));
  }
  const available = bestHandPlayableCards(match);
  validateSelection(available, indices);
  const playerCards = available.filter((_, index) => indices.includes(index));
  const player = { cards: playerCards, score: scoreBestHand(playerCards) };
  const random = seededRandom(match.seed ^ Math.imul(match.round, 0x85ebca6b));
  let opponentSeat = match.opponent;
  const reserved = reservedCards(match);
  while (opponentSeat.discards.length < BEST_HAND_RULES.discards && opponentSeat.redrawsLeft > 0 &&
    opponentSeat.drawPile.length > reserved) {
    const chosen = chooseBestHandDiscard({ hand: opponentSeat.hand, discards: opponentSeat.discards, cardPool: match.cardPool }, random,
      Math.min(BEST_HAND_RULES.maxCards, opponentSeat.redrawsLeft, opponentSeat.drawPile.length - reserved));
    if (!chosen.length) break;
    opponentSeat = discard(opponentSeat, chosen);
  }
  const opponentAvailable = [...opponentSeat.hand, ...match.cardPool];
  const best = scoreBestHand(opponentAvailable);
  const opponentCards = best.scoringCardIndices.map(index => opponentAvailable[index]!);
  const opponent = { cards: opponentCards, score: scoreBestHand(opponentCards) };
  const outcome = compareScores(player.score.score, opponent.score.score, player.score.cardPoints, opponent.score.cardPoints);
  const cardPointsBrokeTie = player.score.score === opponent.score.score && outcome !== 'draw';
  return finishRound(match, player, opponent, opponentSeat, outcome, cardPointsBrokeTie);
}

function finishRound(
  match: BestHandMatch,
  player: BestHandPlay,
  opponent: BestHandPlay,
  opponentSeat: Seat,
  outcome: Outcome,
  cardPointsBrokeTie = false,
): BestHandMatch {
  const playerWins = match.playerWins + Number(outcome === 'player');
  const opponentWins = match.opponentWins + Number(outcome === 'opponent');
  const remainingRounds = BEST_HAND_RULES.rounds - match.round;
  const decksAligned = match.player.drawPile.length === opponentSeat.drawPile.length;
  const replayOpeningPoker = match.round === 1 && match.game === 'poker' && outcome === 'draw' && decksAligned;
  const playerCardPoints = match.playerCardPoints + (replayOpeningPoker ? 0 : player.score.cardPoints);
  const opponentCardPoints = match.opponentCardPoints + (replayOpeningPoker ? 0 : opponent.score.cardPoints);
  const complete = remainingRounds === 0 || Math.abs(playerWins - opponentWins) > remainingRounds;
  const redrawRefill = !complete && decksAligned &&
    match.player.redrawsLeft === 0 && opponentSeat.redrawsLeft === 0
    ? BEST_HAND_RULES.redrawRefill : 0;
  return {
    ...match, playerWins, opponentWins, playerCardPoints, opponentCardPoints,
    player: redrawRefill ? { ...match.player, redrawsLeft: redrawRefill } : match.player,
    opponent: redrawRefill ? { ...opponentSeat, redrawsLeft: redrawRefill } : opponentSeat,
    discardDifference: match.discardDifference + match.player.discards.flat().length - opponentSeat.discards.flat().length,
    result: { player, opponent, opponentDiscards: opponentSeat.discards, outcome, cardPointsBrokeTie, redrawRefill, replayOpeningPoker },
    outcome: complete ? compareScores(playerWins, opponentWins, playerCardPoints, opponentCardPoints) : null,
  };
}

export function advanceBestHandRound(match: BestHandMatch): BestHandMatch {
  if (!match.result || match.outcome) throw new Error('There is no next round.');
  if (match.result.replayOpeningPoker) {
    const openingPokerReplays = match.openingPokerReplays + 1;
    // Keep later rounds' cards available if the opening hand uses up the deck.
    const freshDeck = bestHandDrawsRemaining(match) < OPENING_CARDS.poker
      ? shuffleDeck(createStandardDeck().filter(card => !match.cardPool.some(pool => cardIdentity(pool) === cardIdentity(card))), seededRandom(match.seed ^ Math.imul(openingPokerReplays, 0x9e3779b9)))
      : null;
    const player = { ...match.player, drawPile: freshDeck ?? match.player.drawPile };
    const opponent = { ...match.opponent, drawPile: freshDeck ?? match.opponent.drawPile };
    return {
      ...match, openingPokerReplays,
      ...dealRound(player, opponent, 'poker', match.discardDifference),
      result: null,
    };
  }
  const round = match.round + 1;
  return {
    ...match, round,
    ...dealRound(match.player, match.opponent, match.gameOrder[round - 1]!, match.discardDifference),
    result: null,
  };
}
