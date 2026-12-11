import { describe, expect, it } from 'vitest';
import {
  BEST_HAND_RULES, advanceBestHandRound, commitBestHand, discardBestHandCards,
  hitBestHand, scoreBestBlackjack, scoreBestGolf, scoreBestHand, startBestHandMatch, type BestHandMatch,
} from '../src/index.js';
import { chooseBestHandDiscard } from '../src/best-hand.js';

function startWithGames(seed: number, ...games: BestHandMatch['gameOrder'][number][]): BestHandMatch {
  const match = startBestHandMatch(seed);
  return { ...match, gameOrder: ['poker', ...games, ...match.gameOrder.slice(games.length + 1)] };
}

describe('Best Hand vs. AI', () => {
  it('shares each seeded deal and consumes replacements independently', () => {
    expect(startBestHandMatch(66)).toEqual(startBestHandMatch(66));
    const match = startWithGames(66, 'high-card');
    expect(match.player.hand).toHaveLength(7);
    expect(match.player.hand).toEqual(match.opponent.hand);
    expect(match.player.drawPile).toEqual(match.opponent.drawPile);
    const discarded = discardBestHandCards(match, [3, 0]);
    expect(discarded.player.hand[0]).toEqual(match.player.drawPile[0]);
    expect(discarded.player.hand[3]).toEqual(match.player.drawPile[1]);
    expect(discarded.opponent).toEqual(match.opponent);
    expect(discarded.result).toBeNull();
    const completed = commitBestHand(discarded, [0]);
    const roundTwo = advanceBestHandRound(completed);
    expect(roundTwo.game).toBe('high-card');
    expect(roundTwo.player.hand).toEqual(completed.player.drawPile.slice(0, 1));
    expect(roundTwo.opponent.hand).toEqual(completed.opponent.drawPile.slice(0, 1));
    expect(roundTwo.player.hand).not.toEqual(roundTwo.opponent.hand);
    expect(roundTwo.player.drawPile).toEqual(completed.player.drawPile.slice(1));
  });

  it('opens with poker and shuffles blackjack, high card, and golf into the rotation', () => {
    const orders = new Set();
    for (const seed of [0, 1, 2, 3, 4, 5]) {
      const { gameOrder } = startBestHandMatch(seed);
      expect(gameOrder[0]).toBe('poker');
      expect(new Set(gameOrder.slice(1, 4))).toEqual(new Set(['blackjack', 'high-card', 'golf']));
      expect(gameOrder).toHaveLength(BEST_HAND_RULES.rounds);
      orders.add(gameOrder.slice(1, 4).join(','));
    }
    expect(orders.size).toBeGreaterThan(1);
  });

  it('replaces a scheduled high-card round when both sides made the same discards', () => {
    const initial = startWithGames(1, 'high-card');
    const reference = commitBestHand(initial, [0]);
    const discards = reference.result!.opponentDiscards;
    expect(discards).toHaveLength(2);
    const mirrored = discards.reduce((match, group) => {
      const indices = group.map(card => match.player.hand.findIndex(pick => pick.rank === card.rank && pick.suit === card.suit));
      return discardBestHandCards(match, indices);
    }, initial);
    const completed = commitBestHand(mirrored, [0]);
    expect(completed.discardDifference).toBe(0);
    expect(completed.gameOrder[1]).toBe('high-card');
    const blackjack = advanceBestHandRound(completed);
    expect(blackjack.game).toBe('blackjack');
    expect(blackjack.player.hand).toEqual(completed.player.drawPile.slice(0, 2));
    expect(blackjack.player.hand).toEqual(blackjack.opponent.hand);
  });

  it('keeps blackjack hit-or-stand for both sides and carries drawn cards into high card', () => {
    const round = advanceBestHandRound(commitBestHand(startWithGames(0, 'blackjack', 'high-card'), [0]));
    expect(round.game).toBe('blackjack');
    expect(round.player.hand).toHaveLength(2);
    expect(() => discardBestHandCards(round, [0])).toThrow('Blackjack has no discards.');
    const hit = hitBestHand(round);
    expect(hit.player.hand).toEqual([...round.player.hand, round.player.drawPile[0]]);
    const complete = hit.result ? hit : commitBestHand(hit);
    expect(complete.result?.player.cards).toEqual(hit.player.hand);
    expect(complete.result?.opponentDiscards).toEqual([]);
    expect(complete.opponent.hand.slice(0, 2)).toEqual(round.opponent.hand);
    expect(complete.opponent.hand.slice(2)).toEqual(round.opponent.drawPile.slice(0, complete.opponent.hand.length - 2));
    const highCard = advanceBestHandRound(complete);
    expect(highCard.player.hand).toEqual(round.player.drawPile.slice(1, 2));
    expect(highCard.opponent.hand).toEqual(complete.opponent.drawPile.slice(0, 1));
  });

  it('replaces scheduled high card when the decks align after unequal discards', () => {
    const poker = commitBestHand(startWithGames(8, 'blackjack', 'high-card'), [0]);
    const blackjack = advanceBestHandRound(poker);
    const hit = hitBestHand(hitBestHand(blackjack));
    const completed = hit.result ? hit : commitBestHand(hit);

    expect(completed.discardDifference).not.toBe(0);
    expect(completed.player.drawPile).toEqual(completed.opponent.drawPile);
    const next = advanceBestHandRound(completed);
    expect(next.game).toBe('blackjack');
    expect(next.player.hand).toEqual(completed.player.drawPile.slice(0, 2));
    expect(next.opponent.hand).toEqual(next.player.hand);
  });

  it('scores blackjack by total, softens aces, and draws on any equal non-bust total', () => {
    const hand = [
      { rank: 'A', suit: 'spades' }, { rank: 'A', suit: 'hearts' }, { rank: '9', suit: 'clubs' },
    ] as const;
    expect(scoreBestBlackjack(hand)).toMatchObject({ score: 21, cardPoints: 21 });
    const round = advanceBestHandRound(commitBestHand(startWithGames(0, 'blackjack', 'high-card'), [0]));
    const twoCard21 = [{ rank: 'A', suit: 'clubs' }, { rank: 'K', suit: 'clubs' }] as const;
    const player = { ...round.player, hand };
    const opponent = { ...round.opponent, hand: twoCard21 };
    expect(commitBestHand({ ...round, player, opponent }).result?.outcome).toBe('draw');

    const bust = [
      { rank: 'K', suit: 'spades' }, { rank: 'K', suit: 'hearts' }, { rank: '2', suit: 'spades' },
    ] as const;
    expect(scoreBestBlackjack(bust)).toMatchObject({ score: 22, cardPoints: 0, label: 'Bust' });
    expect(commitBestHand({ ...round, player: { ...player, hand: bust }, opponent }).result?.outcome).toBe('opponent');
  });

  it('deals five cards in golf, allows two discards, and awards the round to the lower total', () => {
    const round = advanceBestHandRound(commitBestHand(startWithGames(66, 'golf'), [0]));
    expect(round.game).toBe('golf');
    expect(round.player.hand).toHaveLength(5);
    expect(round.opponent.hand).toHaveLength(5);
    const once = discardBestHandCards(round, [0, 1]);
    const twice = discardBestHandCards(once, [0]);
    expect(twice.player.hand[0]).toEqual(round.player.drawPile[2]);
    expect(() => discardBestHandCards(twice, [0])).toThrow('No discards remaining.');

    const low = [{ suit: 'clubs', rank: '2' }, { suit: 'clubs', rank: '3' }, { suit: 'hearts', rank: '4' },
      { suit: 'spades', rank: '5' }, { suit: 'hearts', rank: '6' }] as const;
    const high = [{ suit: 'spades', rank: 'A' }, { suit: 'hearts', rank: 'K' }, { suit: 'clubs', rank: 'Q' },
      { suit: 'spades', rank: 'J' }, { suit: 'diamonds', rank: '10' }] as const;
    expect(scoreBestGolf(high)).toMatchObject({ total: 51, score: 49 });
    const result = commitBestHand({
      ...twice,
      player: { ...twice.player, hand: low },
      opponent: { ...twice.opponent, hand: high, discards: [[], []] },
    }).result;
    expect(result).toMatchObject({ outcome: 'player', player: { score: { score: 80 } }, opponent: { score: { score: 49 } } });
  });

  it('scores a full house once when overlapping trips and two pair use the same cards', () => {
    const hand = [
      { rank: 'K', suit: 'hearts' }, { rank: 'Q', suit: 'clubs' }, { rank: 'K', suit: 'spades' },
      { rank: 'Q', suit: 'hearts' }, { rank: 'K', suit: 'diamonds' },
      { rank: '4', suit: 'clubs' }, { rank: '7', suit: 'hearts' },
    ] as const;
    const fullHouse = { category: 'full_house', label: 'Full house', score: 160 };
    expect(scoreBestHand(hand.slice(0, 5))).toMatchObject(fullHouse);
    expect(scoreBestHand(hand)).toMatchObject(fullHouse);

    const match = startBestHandMatch(66);
    const result = commitBestHand({ ...match, player: { ...match.player, hand } }, [0, 1, 2, 3, 4]);
    expect(result.result?.player.score).toMatchObject(fullHouse);
  });

  it('selects the highest card-point option among equal scores and counts only scoring cards', () => {
    const cards = [
      { rank: 'J', suit: 'clubs' }, { rank: 'A', suit: 'hearts' }, { rank: '9', suit: 'spades' },
    ] as const;
    expect(scoreBestHand(cards)).toMatchObject({ score: 5, cardPoints: 11, scoringCardIndices: [1] });
    expect(scoreBestHand([
      { rank: '2', suit: 'clubs' }, { rank: '2', suit: 'spades' }, { rank: 'A', suit: 'hearts' },
    ])).toMatchObject({ score: 20, cardPoints: 4, scoringCardIndices: [0, 1] });
  });

  it('uses card points for equal round scores and keeps hand score as the primary comparison', () => {
    const match = startBestHandMatch(66);
    const player = { ...match.player, hand: [
      { rank: 'A', suit: 'hearts' }, { rank: 'Q', suit: 'clubs' }, { rank: 'K', suit: 'hearts' },
    ] as const };
    const opponent = { ...match.opponent, discards: [[], []], hand: [
      { rank: 'K', suit: 'spades' },
    ] as const };
    const ace = commitBestHand({ ...match, player, opponent }, [0]);
    expect(ace.result).toMatchObject({
      outcome: 'player', player: { score: { score: 5, cardPoints: 11 } },
      opponent: { score: { score: 5, cardPoints: 10 } },
    });
    expect(ace.playerWins).toBe(1);
    expect(commitBestHand({ ...match, round: 2, player, opponent }, [1]).result)
      .toMatchObject({ outcome: 'draw', replayOpeningPoker: false });
    const pair = { ...opponent, hand: [{ rank: '2', suit: 'clubs' }, { rank: '2', suit: 'spades' }] as const };
    expect(commitBestHand({ ...match, player, opponent: pair }, [0]).result?.outcome).toBe('opponent');
  });

  it('keeps replaying a tied opening hand while the deck positions match', () => {
    const match = startBestHandMatch(66);
    const hand = [{ rank: 'A', suit: 'hearts' }] as const;
    const tie = (current: BestHandMatch) => commitBestHand({
      ...current,
      player: { ...current.player, hand },
      opponent: { ...current.opponent, hand, discards: [[], []] },
    }, [0]);

    const first = tie(match);
    expect(first.result).toMatchObject({ outcome: 'draw', replayOpeningPoker: true });
    expect(first).toMatchObject({ playerCardPoints: 0, opponentCardPoints: 0 });
    const replay = advanceBestHandRound(first);
    expect(replay).toMatchObject({ round: 1, game: 'poker', result: null });
    expect(replay.player.hand).toEqual(match.player.drawPile.slice(0, BEST_HAND_RULES.handSize));
    expect(advanceBestHandRound(tie(replay)).round).toBe(1);

    const diverged = tie({
      ...replay, player: { ...replay.player, drawPile: replay.player.drawPile.slice(1) },
    });
    expect(diverged.result).toMatchObject({ outcome: 'draw', replayOpeningPoker: false });
    expect(advanceBestHandRound(diverged).round).toBe(2);
  });

  it('uses accumulated card points when the match ends with equal round wins', () => {
    const match = startBestHandMatch(66);
    const finalRound = {
      ...match, round: 5, playerWins: 2, opponentWins: 2, playerCardPoints: 80, opponentCardPoints: 81,
      player: { ...match.player, hand: [{ rank: 'A', suit: 'hearts' }] as const },
      opponent: { ...match.opponent, discards: [[], []], hand: [{ rank: 'A', suit: 'spades' }] as const },
    };
    const resolved = commitBestHand(finalRound, [0]);
    expect(resolved).toMatchObject({ result: { outcome: 'draw' }, playerCardPoints: 91, opponentCardPoints: 92, outcome: 'opponent' });
    expect(commitBestHand({ ...finalRound, playerCardPoints: 81 }, [0]).outcome).toBe('draw');
    expect(commitBestHand({ ...finalRound, playerWins: 3 }, [0]).outcome).toBe('player');
  });

  it('enforces discard limits, valid picks, and one play per round', () => {
    const match = startBestHandMatch(66);
    expect(() => discardBestHandCards(match, [0, 0])).toThrow(RangeError);
    expect(() => commitBestHand(match, [7])).toThrow(RangeError);
    expect(() => commitBestHand(match, [0, 1, 2, 3, 4, 5])).toThrow(RangeError);
    expect(() => advanceBestHandRound(match)).toThrow();
    const twice = discardBestHandCards(discardBestHandCards(match, [0]), [0]);
    expect(() => discardBestHandCards(twice, [0])).toThrow('No discards remaining.');
    const resolved = commitBestHand(twice, [0, 1]);
    expect(() => commitBestHand(resolved, [0])).toThrow();
    expect(() => discardBestHandCards(resolved, [0])).toThrow();
    expect(resolved.result?.player.cards).toEqual(twice.player.hand.slice(0, 2));
    expect(resolved.result?.player.score).toEqual(scoreBestHand(twice.player.hand.slice(0, 2)));
  });

  it('chooses from visible information and ignores the human actions', () => {
    const match = startBestHandMatch(66);
    const view = { hand: match.opponent.hand, discards: [] };
    const discard = chooseBestHandDiscard(view, () => 0.44);
    const seatWithDifferentFuture = { ...view, drawPile: [...match.opponent.drawPile].reverse() };
    expect(chooseBestHandDiscard(seatWithDifferentFuture, () => 0.44)).toEqual(discard);
    const untouched = commitBestHand(match, [0, 1]);
    const afterHumanDiscard = commitBestHand(discardBestHandCards(match, [0, 1]), [3]);
    expect(untouched.result?.opponent).toEqual(afterHumanDiscard.result?.opponent);
    expect(untouched.result?.opponentDiscards).toEqual(afterHumanDiscard.result?.opponentDiscards);
    expect(untouched.result?.opponent.cards.length).toBeLessThanOrEqual(BEST_HAND_RULES.maxCards);
  });

  it('ends when a side clinches and preserves a tied match after five rounds', () => {
    const match = startBestHandMatch(66);
    let losing = match;
    for (let round = 1; round <= 3; round++) {
      // Force a guaranteed loss independently of the replacement cards.
      const winningHand = [
        { rank: '10', suit: 'hearts' }, { rank: 'J', suit: 'hearts' }, { rank: 'Q', suit: 'hearts' },
        { rank: 'K', suit: 'hearts' }, { rank: 'A', suit: 'hearts' },
        { rank: '2', suit: 'clubs' }, { rank: '3', suit: 'clubs' },
      ] as const;
      losing = commitBestHand({
        ...losing, game: 'poker', opponent: { ...losing.opponent, hand: winningHand },
      }, [0]);
      expect(losing.opponentWins).toBe(round);
      if (round < 3) losing = advanceBestHandRound(losing);
    }
    expect(losing.outcome).toBe('opponent');
    expect(() => advanceBestHandRound(losing)).toThrow();

    let tied = match;
    for (let round = 1; round <= BEST_HAND_RULES.rounds; round++) {
      tied = { ...tied, game: 'poker' };
      const opponent = commitBestHand(tied, [0]).result!.opponent;
      const player = { ...tied.player, hand: opponent.cards };
      tied = commitBestHand({ ...tied, player }, player.hand.map((_, index) => index));
      expect(tied.result?.outcome).toBe('draw');
      if (round < BEST_HAND_RULES.rounds) tied = advanceBestHandRound(tied);
    }
    expect(tied.outcome).toBe('draw');
    expect(tied.playerWins).toBe(0);
    expect(tied.opponentWins).toBe(0);
  });
});
