import type { Card } from '@pokermanic/contracts';

export const suitColors: Record<Card['suit'], string> = {
  spades: '#000000',
  hearts: '#b91c1c',
  diamonds: '#15803d',
  clubs: '#1d4ed8',
};
export const suitSymbols: Record<Card['suit'], string> = { clubs: '♣', diamonds: '♦', hearts: '♥', spades: '♠' };
export function cardLabel(card: Card): string {
  return card.rank + suitSymbols[card.suit];
}

export const sortOptions = [
  { mode: 'dealt', label: 'Dealt order' },
  { mode: 'rank', label: 'Rank' },
  { mode: 'suit', label: 'Suit' },
] as const;
