import { describe, expect, it } from 'vitest';
import {
  BEST_HAND_RULES, advanceBestHandRound, commitBestHand, discardBestHandCards,
  scoreBestHand, startBestHandMatch,
} from '../src/index.js';
import { chooseBestHandDiscard } from '../src/best-hand.js';

describe('Best Hand vs. AI', () => {
  it('shares each seeded deal and consumes replacements independently', () => {
    const match = startBestHandMatch(66);
    expect(match).toEqual(startBestHandMatch(66));
    expect(match.player.hand).toHaveLength(7);
    expect(match.player.hand).toEqual(match.opponent.hand);
    expect(match.player.drawPile).toEqual(match.opponent.drawPile);
    const discarded = discardBestHandCards(match, [3, 0]);
    expect(discarded.player.hand[0]).toEqual(match.player.drawPile[0]);
    expect(discarded.player.hand[3]).toEqual(match.player.drawPile[1]);
    expect(discarded.opponent).toEqual(match.opponent);
    expect(discarded.result).toBeNull();
    const roundTwo = advanceBestHandRound(commitBestHand(discarded, [0]));
    expect(roundTwo.player.hand).not.toEqual(match.player.hand);
    expect(roundTwo.player.hand).toEqual(roundTwo.opponent.hand);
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
        ...losing, opponent: { ...losing.opponent, hand: winningHand },
      }, [0]);
      expect(losing.opponentWins).toBe(round);
      if (round < 3) losing = advanceBestHandRound(losing);
    }
    expect(losing.outcome).toBe('opponent');
    expect(() => advanceBestHandRound(losing)).toThrow();

    let tied = match;
    for (let round = 1; round <= BEST_HAND_RULES.rounds; round++) {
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
