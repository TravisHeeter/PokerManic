import type { Card } from '@pokermanic/contracts';
import { listEligiblePokerHands, type ScoringOption } from './choices.js';

export type MateriaKind = 'fire' | 'ice' | 'lightning' | 'rank' | 'hand' | 'suits' | 'fortune' | 'prestige';
export interface MateriaGem { id: number; kind: MateriaKind; xp: number }
export interface CardMagic { chips: number; mult: number; frozen: boolean; persistent?: boolean }
export interface MateriaState {
  collection: MateriaGem[];
  equipped: (number | null)[];
  nextId: number;
  mp: number;
  castThisRound: number[];
  effects: Record<string, CardMagic>;
  offers: MateriaKind[];
  discoveries: number;
}
export const MATERIA_KINDS: Readonly<Record<MateriaKind, {
  name: string; color: string; maxLevel: number; icon: string; description: string;
}>> = {
  fire: { name: 'Fire', color: 'green', maxLevel: 3, icon: 'i-lucide-flame', description: 'Adds bonus Chips to the target card when it scores.' },
  ice: { name: 'Ice', color: 'green', maxLevel: 4, icon: 'i-lucide-snowflake', description: 'Freezes a card in your hand. Higher levels can copy magical bonuses to other cards.' },
  lightning: { name: 'Lightning', color: 'green', maxLevel: 3, icon: 'i-lucide-zap', description: 'Adds bonus Multiplier to the target card when it scores.' },
  rank: { name: 'Rank', color: 'blue', maxLevel: 3, icon: 'i-lucide-list-ordered', description: 'When linked, spreads spells to matching ranks and additional ranks as it levels up.' },
  hand: { name: 'Hand', color: 'blue', maxLevel: 3, icon: 'i-lucide-hand', description: 'Spreads spells to a qualifying formation containing the target: up to 3 cards at level 1, 5 at level 2, and all contributing cards (including combined formations) at level 3.' },
  suits: { name: 'Suits', color: 'blue', maxLevel: 3, icon: 'i-lucide-clover', description: 'When linked, spreads spells to matching suits and additional suits as it levels up.' },
  fortune: { name: 'Fortune', color: 'purple', maxLevel: 5, icon: 'i-lucide-sparkles', description: 'When equipped, improves the chances of finding Lightning Materia in discovery rewards.' },
  prestige: { name: 'Prestige', color: 'purple', maxLevel: 4, icon: 'i-lucide-crown', description: 'When equipped, earns bonus Prestige chips on transcendence: +1 chip per Materia level.' },
};
export const STARTING_MP = 10;
export const MP_PER_ROUND = 5;
/** Legacy export: opening round MP, not a fixed cap. */
export const MAX_MP = STARTING_MP;
export function roundMaxMp(round: number, starting = STARTING_MP, growth = MP_PER_ROUND): number {
  return starting + (round - 1) * growth;
}
export const XP_LEVELS = [0, 20, 100, 350, 1000]; // Shared XP thresholds through level 5 (Fortune).
export function materiaLevel(gem: Readonly<MateriaGem>): number {
  const max = MATERIA_KINDS[gem.kind].maxLevel;
  return Math.min(max, 1 + XP_LEVELS.slice(1).filter(threshold => gem.xp >= threshold).length);
}
/** Prestige points granted immediately when selling a Materia. */
export function materiaSaleValue(gem: Readonly<MateriaGem>): number {
  const level = materiaLevel(gem);
  return level * (level + 1) / 2;
}
export function sellMateria(state: Readonly<MateriaState>, id: number): { materia: MateriaState; prestigePoints: number } {
  const gem = state.collection.find(item => item.id === id);
  if (!gem) throw new Error('Materia not owned.');
  return {
    materia: { ...state,
      collection: state.collection.filter(item => item.id !== id),
      equipped: state.equipped.map(value => value === id ? null : value),
      castThisRound: state.castThisRound.filter(value => value !== id) },
    prestigePoints: materiaSaleValue(gem),
  };
}
export function materiaKey(card: Pick<Card, 'rank' | 'suit'>): string {
  return `${card.suit}:${card.rank}`;
}
export function createMateriaState(slots = 1): MateriaState {
  return { collection: [], equipped: Array(slots).fill(null), nextId: 1, mp: MAX_MP,
    castThisRound: [], effects: {}, offers: [], discoveries: 0 };
}
export function reconcileMateriaSlots(state: Readonly<MateriaState>, slots: number): MateriaState {
  return { ...state, equipped: [...state.equipped, ...Array(Math.max(0, slots - state.equipped.length)).fill(null)].slice(0, slots) };
}
export function equipMateria(state: Readonly<MateriaState>, id: number, slot: number): MateriaState {
  if (!Number.isInteger(slot) || slot < 0 || slot >= state.equipped.length) throw new RangeError('Materia slot is locked.');
  if (!state.collection.some(gem => gem.id === id)) throw new Error('Materia not owned.');
  const equipped = state.equipped.map(value => value === id ? null : value);
  equipped[slot] = id;
  return { ...state, equipped };
}
export function unequipMateria(state: Readonly<MateriaState>, slot: number): MateriaState {
  if (slot < 0 || slot >= state.equipped.length) throw new RangeError('Invalid slot.');
  return { ...state, equipped: state.equipped.map((id, i) => i === slot ? null : id) };
}
export function completeMateriaRound(state: Readonly<MateriaState>, round: number, linksUnlocked: boolean, random: () => number = Math.random): MateriaState {
  const equippedIds = new Set(state.equipped.filter((id): id is number => id !== null));
  const collection = state.collection.map(g => equippedIds.has(g.id) ? { ...g, xp: g.xp + 20 } : g);
  const pool: MateriaKind[] = linksUnlocked ? ['fire','fire','ice','ice','lightning','rank','rank','hand','suits','fortune','prestige'] : ['fire','fire','ice','ice','lightning','prestige'];
  const fortune = collection.find(g => g.kind === 'fortune' && equippedIds.has(g.id));
  const chance = state.discoveries === 0 ? (round === 1 ? .65 : round === 2 ? .9 : 1) : .35;
  const offers: MateriaKind[] = [];
  if (random() < chance) {
    for (let i = 0; i < 3; i++) {
      const weighted = fortune ? [...pool, ...Array(materiaLevel(fortune)).fill('lightning' as MateriaKind)] : pool;
      offers.push(weighted[Math.floor(random() * weighted.length)]!);
    }
  }
  return { ...state, collection, offers };
}
export function claimMateria(state: Readonly<MateriaState>, kind: MateriaKind): MateriaState {
  if (!state.offers.includes(kind)) throw new Error('Materia was not offered.');
  return { ...state, collection: [...state.collection, { id: state.nextId, kind, xp: 0 }],
    nextId: state.nextId + 1, discoveries: state.discoveries + 1, offers: [] };
}
export function newMateriaRound(state: Readonly<MateriaState>, round = 1, starting = STARTING_MP, growth = MP_PER_ROUND): MateriaState {
  return { ...state, mp: roundMaxMp(round, starting, growth), castThisRound: [], effects: {}, offers: [] };
}
export const DEFAULT_FIRE_VALUES = [10, 30, 100] as const;
export function fireValue(tier: number, values: readonly number[] = DEFAULT_FIRE_VALUES): number { return values[tier - 1] ?? 0; }
export function lightningValue(tier: number): number { return [1,3,10][tier - 1] ?? 0; }
export function spellCost(kind: 'fire'|'ice'|'lightning', level: number, tier: number): number {
  if (tier > level || tier < 1) throw new RangeError('Spell not yet learned.');
  const base = kind === 'fire' ? [10,20,40] : kind === 'lightning' ? [20,40,80] : [15,30,50,70];
  return Math.max(1, Math.ceil((base[tier-1] ?? 10) / 2 ** (level-tier)));
}
/** Select the highest-scoring eligible formation containing the target.
 * Evaluate groups of at most eight cards, matching the scoring engine limit.
 * Ties prefer more contributing cards, then retain deterministic hand order.
 */
function handSupportTargets(hand: readonly Card[], target: number, level: number): number[] {
  let best: { option: ScoringOption; indices: number[] } | undefined;
  const others = hand.map((_, i) => i).filter(i => i !== target);
  const groupSize = Math.min(7, others.length);
  function visit(start: number, chosen: number[]): void {
    if (chosen.length === groupSize) {
      const group = [target, ...chosen];
      for (const option of listEligiblePokerHands(group.map(i => hand[i]!))) {
        if (!option.scoringCardIndices.includes(0) || (level < 3 && option.category === 'combination')) continue;
        const indices = option.scoringCardIndices.map(i => group[i]!);
        if (!best || option.score > best.option.score ||
          (option.score === best.option.score && indices.length > best.indices.length)) {
          best = { option, indices };
        }
      }
      return;
    }
    for (let i = start; i <= others.length - (groupSize - chosen.length); i++) {
      visit(i + 1, [...chosen, others[i]!]);
    }
  }
  visit(0, []);
  const limit = level === 1 ? 3 : level === 2 ? 5 : 8;
  return [target, ...(best?.indices ?? []).filter(i => i !== target)].slice(0, limit);
}

function resolveMateriaCast(state: Readonly<MateriaState>, hand: readonly Card[], id: number, tier: number, targetIndex: number, linkedPairs: readonly number[] = [], visibleOrder?: readonly number[], fireValues: readonly number[] = DEFAULT_FIRE_VALUES): { effects: Record<string, CardMagic>; cost: number } {
  if (targetIndex < 0 || targetIndex >= hand.length || !Number.isInteger(targetIndex)) throw new RangeError('Choose a card in hand.');
  const slot = state.equipped.indexOf(id);
  const gem = state.collection.find(g => g.id === id);
  if (slot < 0 || !gem || !['fire','ice','lightning'].includes(gem.kind)) throw new Error('Equip a castable Materia first.');
  const kind = gem.kind as 'fire'|'ice'|'lightning';
  const level = materiaLevel(gem);
  const cost = spellCost(kind, level, tier);
  if (state.mp < cost) throw new Error('Not enough MP.');
  const effects = Object.fromEntries(Object.entries(state.effects).map(([key,value])=>[key,{...value}])) as Record<string,CardMagic>;
  const existing = effects[materiaKey(hand[targetIndex]!)] ?? { chips: 0, mult: 0, frozen: false };
  // A linked blue Materia expands the target without replacing the selected card.
  const pair = Math.floor(slot / 2);
  const partnerSlot = slot % 2 === 0 ? slot + 1 : slot - 1;
  const support = linkedPairs.includes(pair)
    ? state.collection.find(g => g.id === state.equipped[partnerSlot]) : undefined;
  const selected = hand[targetIndex]!;
  const targetIndices = new Set([targetIndex]);
  if (support?.kind === 'rank') {
    const ranks = [...new Set(hand.map(card => card.rank))].filter(rank => rank !== selected.rank);
    const rankCount = [0,0,2,5][materiaLevel(support)] ?? 0;
    const affected = new Set([selected.rank,...ranks.slice(0,rankCount)]);
    hand.forEach((card,i) => { if (affected.has(card.rank)) targetIndices.add(i); });
  }
  if (support?.kind === 'suits') {
    const suits = [...new Set(hand.map(card => card.suit))].filter(suit => suit !== selected.suit);
    const affected = new Set([selected.suit,...suits.slice(0,materiaLevel(support)-1)]);
    hand.forEach((card,i) => { if (affected.has(card.suit)) targetIndices.add(i); });
  }
  if (support?.kind === 'hand') {
    for (const i of handSupportTargets(hand, targetIndex, materiaLevel(support))) targetIndices.add(i);
  }
  if (kind === 'fire' || kind === 'lightning') for (const i of targetIndices) {
    const affectedKey = materiaKey(hand[i]!);
    const current = effects[affectedKey] ?? { chips:0,mult:0,frozen:false };
    effects[affectedKey] = kind === 'fire'
      ? { ...current, chips:current.chips + fireValue(tier, fireValues) }
      : { ...current, mult:current.mult + lightningValue(tier) };
  }
  if (kind === 'ice') {
    // Freeze every linked target. Copy the primary card's pre-cast bonuses
    // once per recipient, preserving the original tier's positional behavior.
    for (const i of targetIndices) {
      const k = materiaKey(hand[i]!);
      effects[k] = { ...(effects[k] ?? { chips: 0, mult: 0, frozen: false }), frozen: true };
    }
    const order = visibleOrder && visibleOrder.length === hand.length
      && new Set(visibleOrder).size === hand.length ? visibleOrder : hand.map((_,i)=>i);
    const recipients = new Set<number>();
    for (const i of targetIndices) {
      const position = order.indexOf(i);
      const targets = tier === 1 ? [] : tier === 2 ? [order[position+1]] : tier === 3
        ? [order[position-1],order[position+1]] : order.filter(j=>j!==i);
      for (const j of targets) if (j !== undefined && j >= 0 && j < hand.length && j !== targetIndex) recipients.add(j);
    }
    for (const i of recipients) {
      const recipient = materiaKey(hand[i]!);
      const old = effects[recipient] ?? { chips:0,mult:0,frozen:false };
      effects[recipient] = { ...old, chips:old.chips + existing.chips, mult:old.mult + existing.mult, persistent: true };
    }
  }
  return { effects, cost };
}
export interface SpellPreviewTarget {
  index: number;
  primary: boolean;
  chips: number;
  mult: number;
  frozen: boolean;
  persistent: boolean;
}
export function previewMateriaCast(state: Readonly<MateriaState>, hand: readonly Card[], id: number, tier: number, targetIndex: number, linkedPairs: readonly number[] = [], visibleOrder?: readonly number[], fireValues: readonly number[] = DEFAULT_FIRE_VALUES): { cost: number; targets: SpellPreviewTarget[] } {
  const { effects, cost } = resolveMateriaCast(state, hand, id, tier, targetIndex, linkedPairs, visibleOrder, fireValues);
  const targets = hand.flatMap((card, index) => {
    const key = materiaKey(card);
    const before = state.effects[key];
    const after = effects[key];
    const chips = (after?.chips ?? 0) - (before?.chips ?? 0);
    const mult = (after?.mult ?? 0) - (before?.mult ?? 0);
    const frozen = !!after?.frozen && !before?.frozen;
    const persistent = !!after?.persistent && !before?.persistent;
    return index === targetIndex || chips || mult || frozen || persistent
      ? [{ index, primary: index === targetIndex, chips, mult, frozen, persistent }] : [];
  });
  return { cost, targets };
}
export function castMateria(state: Readonly<MateriaState>, hand: readonly Card[], id: number, tier: number, targetIndex: number, linkedPairs: readonly number[] = [], visibleOrder?: readonly number[], fireValues: readonly number[] = DEFAULT_FIRE_VALUES): MateriaState {
  const { effects, cost } = resolveMateriaCast(state, hand, id, tier, targetIndex, linkedPairs, visibleOrder, fireValues);
  return { ...state, effects, mp: state.mp-cost, castThisRound: [...state.castThisRound,id] };
}
export function breakMateriaFreeze(state: Readonly<MateriaState>, card: Card): MateriaState {
  const key = materiaKey(card);
  if (!state.effects[key]?.frozen) throw new Error('This card is not frozen.');
  const iceLevel2 = state.equipped.some(id => {
    const gem = state.collection.find(g => g.id === id);
    return gem?.kind === 'ice' && materiaLevel(gem) >= 2;
  });
  if (!iceLevel2) throw new Error('Break Freeze requires Ice Level 2.');
  return { ...state, effects: { ...state.effects, [key]: { ...state.effects[key]!, frozen: false } } };
}
export function applyMateriaScore<T extends { score: number; baseChips: number; multiplier: number; scoringCardIndices: number[] }>(
  option: T, committed: readonly Card[], state: Readonly<MateriaState>
): T {
  let chips = 0, mult = 0;
  for (const index of new Set(option.scoringCardIndices)) {
    const effect = state.effects[materiaKey(committed[index]!)] ;
    chips += effect?.chips ?? 0;
    mult += effect?.mult ?? 0;
  }
  if (!chips && !mult) return option;
  const score = Math.round(option.score + chips * option.multiplier + (option.baseChips + chips) * mult);
  if (!Number.isSafeInteger(score)) throw new RangeError('Materia score exceeds safe integer precision.');
  // Preserve the calculated score while exposing the boosted factors to the
  // live Chips / Mult readout and hand preview. Do not apply bonuses twice.
  return { ...option, baseChips: option.baseChips + chips, multiplier: option.multiplier + mult, score };
}

/** Ordinary spells expire when their physical card is played or discarded.
 * Ice copies are round-long, and a frozen card is not removed from the hand. */
export function releasePlayedMagic(state: Readonly<MateriaState>, removed: readonly Card[]): MateriaState {
  const effects = { ...state.effects };
  for (const card of removed) {
    const key = materiaKey(card);
    if (effects[key] && !effects[key].frozen && !effects[key].persistent) delete effects[key];
  }
  return { ...state, effects };
}
