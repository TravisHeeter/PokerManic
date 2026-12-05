<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { RunPhase, RunProgress, RoundRules, RunUpgradeId } from '@pokermanic/engine';
import { RUN_UPGRADES, upgradeCost, isRunUpgradeUnlocked } from '@pokermanic/engine';
import type { SavedProfile } from '@pokermanic/contracts';
import type { MateriaState } from '@pokermanic/engine';

const props = defineProps<{
  phase: RunPhase;
  progress: RunProgress;
  profile: SavedProfile;
  rules: RoundRules;
  nextRoundRules: RoundRules;
  manualSelectionAvailable: boolean;
  earnedPrestige: number;
  materia: MateriaState;
  targetReady: boolean;
}>();
const emit = defineEmits<{
  'buy-perk': [id: RunUpgradeId];
  'cast-spell': [id: number, tier: number];
  'break-freeze': [];
  'show-materia-info': [id: number];
}>();
const perkCatalog = RUN_UPGRADES;
type DockTab = 'perks' | 'materia' | 'spells' | 'hand' | 'god' | 'settings';
const activeTab = ref<DockTab | ''>('');
const settingsOpen = ref(false);
const prestigeOpen = ref(false);
const handTabAvailable = computed(() => props.manualSelectionAvailable);
const tabs = computed(() => [
  { label: 'Perks', icon: 'i-lucide-shopping-bag', value: 'perks' },
  { label: 'Materia', icon: 'i-lucide-gem', value: 'materia' },
  { label: 'Spells', icon: 'i-lucide-wand-sparkles', value: 'spells' },
  ...(handTabAvailable.value
    ? [{ label: 'Hand selection', icon: 'i-lucide-layers-3', value: 'hand' }]
    : []),
  { label: 'Transcendence', icon: 'i-lucide-orbit', value: 'transcendence' },
  // A Lucide skull keeps the God Mode icon stylistically consistent with the other tabs.
  { label: 'God Mode', icon: 'i-lucide-skull', value: 'god' },
  { label: 'Settings', icon: 'i-lucide-settings', value: 'settings' },
]);
function selectTab(value: string | number) {
  if (value === 'transcendence') {
    activeTab.value = '';
    prestigeOpen.value = true;
    return;
  }
  if (value === 'settings') {
    activeTab.value = '';
    settingsOpen.value = true;
    return;
  }
  activeTab.value = value as DockTab;
}
watch(handTabAvailable, available => {
  if (!available && activeTab.value === 'hand') activeTab.value = '';
});
const priceFor = (id: RunUpgradeId) => upgradeCost(props.progress, id);
const unlocked = (id: RunUpgradeId) => isRunUpgradeUnlocked(props.profile, id);
const canBuy = (id: RunUpgradeId) => {
  const cost = priceFor(id);
  return unlocked(id) && props.phase !== 'game_over' && cost !== null && props.progress.upgradeChips >= cost;
};
</script>

<template>
  <section aria-label="Upgrade shops"
    data-testid="perk-shop-dock"
    class="fixed inset-x-0 bottom-0 z-50 border-t border-default bg-default shadow-2xl shadow-black/40"
    :class="activeTab === 'god' ? 'h-[100dvh]' : activeTab ? 'h-[46dvh] sm:h-[36dvh]' : ''">
    <div class="mx-auto" :class="[activeTab === 'god' ? 'w-full' : 'max-w-6xl', activeTab ? 'flex h-full min-h-0 flex-col' : '']">
      <div class="shrink-0 border-b border-default px-3 py-2 sm:px-6">
        <div role="tablist" aria-label="Game controls" class="flex w-full items-stretch justify-around gap-0.5">
          <button v-for="item in tabs" :key="item.value" type="button" role="tab"
            :aria-selected="(prestigeOpen ? 'transcendence' : settingsOpen ? 'settings' : activeTab) === item.value"
            :data-testid="`dock-tab-${item.value}`"
            class="flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-md px-0.5 py-1.5 text-muted transition-colors hover:bg-elevated hover:text-default"
            :class="(prestigeOpen ? 'transcendence' : settingsOpen ? 'settings' : activeTab) === item.value ? 'bg-elevated text-default' : ''"
            @click="selectTab(item.value)">
            <span class="relative inline-flex size-6 items-center justify-center">
              <UIcon :name="item.icon" class="size-5" />
              <span v-if="item.value === 'perks' || (item.value === 'transcendence' && earnedPrestige > 0)"
                :data-testid="item.value === 'perks' ? 'upgrade-chip-balance' : 'prestige-balance'"
                class="absolute -right-2 -top-2 min-w-4 rounded-full bg-amber-200 px-1 text-center text-[10px] font-bold leading-4 text-slate-950">
                {{ item.value === 'perks' ? progress.upgradeChips : earnedPrestige }}
              </span>
            </span>
            <span class="max-w-full text-center text-[10px] leading-3">{{ item.label }}</span>
          </button>
        </div>
        <div v-if="activeTab" class="flex justify-end items-center gap-2 px-2 pt-2">
          <UButton data-testid="close-dock" icon="i-lucide-x"
            color="neutral" variant="ghost" size="xs"  :aria-label="activeTab === 'god' ? 'Close God Mode' : 'Close dock'"
            @click="activeTab = ''" />
        </div>
      </div>
      <div id="perk-shop-content" role="tabpanel" aria-label="Perk shop"
        v-show="activeTab === 'perks'" data-testid="perk-shop-content"
        class="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-default px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-6">
        <div class="space-y-4">
          <p v-if="phase !== 'game_over'" data-testid="shop-open" class="text-sm text-green-400">
            Shop open throughout your run. Purchase any affordable upgrade whenever you like.
          </p>
          <p v-else data-testid="shop-ended" class="text-sm text-muted">
            This run has ended. The shop remains viewable, but perks cannot be bought after defeat.
          </p>
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div v-for="perk in perkCatalog" :key="perk.id"
              class="space-y-2 rounded-lg border border-default p-3">
              <h3 class="font-semibold">{{ perk.label }}</h3>
              <p class="text-xs text-muted">{{ perk.description }}</p>
              <p class="text-xs text-muted">Level {{ progress.levels[perk.id] }} / {{ perk.maxLevel }}</p>
              <p v-if="!unlocked(perk.id)" class="text-xs text-amber-300">Locked — unlock with prestige chips</p>
              <UButton size="sm" :data-testid="`buy-${perk.id}`"
                :disabled="!canBuy(perk.id)" @click="emit('buy-perk', perk.id)">
                {{ !unlocked(perk.id) ? 'Prestige locked' : priceFor(perk.id) === null ? 'Max level' : `Buy for ${priceFor(perk.id)} upgrade chips` }}
              </UButton>
            </div>
          </div>
          <p class="text-xs text-muted">
            Active limits: {{ rules.handSize }} held cards, up to {{ rules.cardsPerPlay }} cards per play,
            {{ rules.maxCardsPerDiscard }} cards per discard, {{ rules.baseHandsPerRound }} base hands,
            and {{ rules.baseDiscardsPerRound }} base discards. Purchases apply immediately.
            Purchased upgrades persist between runs and reset when you transcend.
          </p>
        </div>
      </div>
      <div v-show="activeTab === 'materia'" role="tabpanel" aria-label="Materia"
        data-testid="materia-dock-content"
        class="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-default px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-6">
        <slot name="materia" />
      </div>
      <div v-if="activeTab === 'spells'" role="tabpanel" aria-label="Spells"
        data-testid="spells-dock-content"
        class="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-default px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-6">
        <!-- Render directly rather than forwarding the nested named slot;
             this guarantees spell controls mount when the Spells tab opens. -->
        <MateriaPanel mode="spells" :materia="materia" :target-ready="targetReady" :phase="phase"
          @cast="(id, tier) => emit('cast-spell', id, tier)"
          @break-freeze="emit('break-freeze')"
          @show-info="id => emit('show-materia-info', id)" />
      </div>
      <div v-if="handTabAvailable" id="hand-shop-content" role="tabpanel" aria-label="Hand selection"
        v-show="activeTab === 'hand'" data-testid="hand-shop-content"
        class="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-default px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-6">
        <div class="space-y-4">
          <slot name="hand" />
        </div>
      </div>
      <div id="god-mode-content" role="tabpanel" aria-label="God Mode"
        v-show="activeTab === 'god'" data-testid="god-mode-content"
        class="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-default px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-6">
        <slot name="god" />
      </div>

    </div>
    <UModal v-model:open="prestigeOpen" title="Prestige & Transcendence"
      description="Use prestige chips for permanent upgrades, or transcend to earn more."
      :ui="{
        content: 'w-[calc(100vw-1rem)] sm:max-w-3xl max-h-[90dvh] flex flex-col',
        body: 'min-h-0 overflow-y-auto overscroll-contain'
      }">
      <template #body>
        <div data-testid="transcendence-shop-content">
          <slot name="transcendence" />
        </div>
      </template>
    </UModal>
    <UModal v-model:open="settingsOpen" title="Settings"
      description="Customize your playing cards and suit colors."
      :ui="{
        content: 'w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[90dvh] flex flex-col',
        body: 'min-h-0 overflow-y-auto overscroll-contain'
      }">
      <template #body>
        <div data-testid="settings-modal-content" class="space-y-4">
          <slot name="settings" />
        </div>
      </template>
    </UModal>
  </section>
</template>
