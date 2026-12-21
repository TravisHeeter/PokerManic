export { createStandardDeck, shuffleDeck, dealCards } from './deck.js';
export { evaluatePokerHand, POKER_HAND_VALUES } from './scoring.js';
export type { PokerHandCategory, PokerHandResult } from './scoring.js';
export { listEligiblePokerHands, resolveScoringOption } from './choices.js';
export type { ScoringOption, ScoringCategory, HandSelectionSettings } from './choices.js';
export {
  DEFAULT_ROUND_RULES, validateRoundRules, getRoundTarget, getRoundHands, getRoundDiscards,
  startRun, playScoringHand, discardCards, advanceRound, applyPurchasedRuleUpgrade,
} from './rounds.js';
export type { RoundRules, RunState, RunPhase } from './rounds.js';
export {
  RUN_UPGRADES, createRunProgress, awardRoundUpgradeChips, upgradeCost,
  purchaseRunUpgrade, applyRunUpgrades, manualSelectionUnlocked,
} from './progression.js';
export type { RunUpgradeId, RunUpgradeDefinition, RunProgress } from './progression.js';
export { sortHandForDisplay } from './hand-sort.js';
export type { HandSortMode, IndexedCard } from './hand-sort.js';
export {
  PERMANENT_UPGRADES, createPermanentProgress, permanentUpgradeCost,
  buyPermanentUpgrade, isRunUpgradeUnlocked, startingUpgradeChips,
  transcendReward, transcendRun,
} from './permanent.js';
export type { PermanentUpgradeId, PermanentProgress } from './permanent.js';

export { CARD_MODIFIERS, cardIdentity, purchaseCardModifier, applyCardModifiers } from './modifiers.js';
export type { CardModifier, CardModifierMap } from './modifiers.js';

export { MATERIA_KINDS, MAX_MP, STARTING_MP, MP_PER_ROUND, roundMaxMp, XP_LEVELS, materiaLevel, materiaSaleValue, sellMateria, materiaKey, createMateriaState, reconcileMateriaSlots, equipMateria, unequipMateria, completeMateriaRound, claimMateria, newMateriaRound, castMateria, previewMateriaCast, breakMateriaFreeze, spellCost, DEFAULT_FIRE_VALUES, fireValue, lightningValue, applyMateriaScore, releasePlayedMagic } from './materia.js';
export type { MateriaKind, MateriaGem, MateriaState, CardMagic, SpellPreviewTarget } from './materia.js';
export { beginAnotherRun } from './run-lifecycle.js';
export type { NewRunState } from './run-lifecycle.js';

export { MATERIA_SLOT_COSTS, MATERIA_LINK_COSTS, materiaBoardPrice, buyMateriaBoardUpgrade } from './materia-board.js';
export type { MateriaBoardPurchase } from './materia-board.js';

export { materiaXpThreshold, materiaProgress } from './materia-progression.js';
export type { MateriaProgress } from './materia-progression.js';

export {
  BEST_HAND_RULES, startBestHandMatch, discardBestHandCards, scoreBestHand,
  commitBestHand, advanceBestHandRound, bestHandDrawsRemaining, hitBestHand, scoreBestBlackjack, scoreBestGolf, bestHandPlayableCards, bestGolfCards, scoreRun21Hand, scoreRun21,
} from './best-hand.js';
export type { BestHandMatch } from './best-hand.js';
