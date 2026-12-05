<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount, watch, onBeforeUpdate, onUpdated } from 'vue';
import { MATERIA_KINDS, materiaLevel, spellCost, fireValue, lightningValue, type MateriaState } from '@pokermanic/engine';
const props = defineProps<{ materia: MateriaState; links: number[]; targetReady: boolean; castingId?: number | null; canConfirm?: boolean; phase: string; fireValues?: readonly number[]; activeSpell?: { id: number; tier: number } | null }>();
const emit = defineEmits<{ confirm: []; equip: [id: number, slot: number]; 'show-info': [id: number]; cast: [id: number, tier: number]; 'drop-cast': [id: number, tier: number, index: number]; 'spell-selected': [spell: { id: number; tier: number } | null]; 'target-preview': [index: number | null] }>();

const board = ref<HTMLElement | null>(null);
const swapSlot = ref<number | null>(null);
const swappable = computed(() => props.materia.collection.filter(gem => !props.materia.equipped.includes(gem.id)));
let holdTimer: ReturnType<typeof setTimeout> | null = null;
let holdStart: { x: number; y: number } | null = null;
function cancelHold() {
  if (holdTimer !== null) clearTimeout(holdTimer);
  holdTimer = null;
  holdStart = null;
}
function openSwap(slot: number) {
  if (props.castingId != null) return;
  cancelTouch();
  opened.value = null;
  swapSlot.value = slot;
}
function startHold(event: PointerEvent, slot: number) {
  if (event.pointerType === 'mouse' || !event.isPrimary) return;
  cancelHold();
  suppressClick = false;
  holdStart = { x: event.clientX, y: event.clientY };
  holdTimer = setTimeout(() => {
    suppressClick = true;
    openSwap(slot);
  }, 500);
}
function moveHold(event: PointerEvent) {
  if (holdStart && Math.hypot(event.clientX - holdStart.x, event.clientY - holdStart.y) > 10) cancelHold();
}
function dismiss(event: PointerEvent) {
  if (!board.value?.contains(event.target as Node)) {
    swapSlot.value = null;
    if (!(event.target as Element | null)?.closest('[role="dialog"]')) opened.value = null;
  }
}
function swapGem(id: number, slot: number) {
  armed.value = null;
  emit('equip', id, slot);
  swapSlot.value = null;
}
onMounted(() => {
  window.addEventListener('pointerdown', dismiss);
  window.addEventListener('pointermove', moveHold);
  window.addEventListener('pointerup', cancelHold);
  window.addEventListener('pointercancel', cancelHold);
});
const opened = ref<number | null>(null);
const armed = ref<{ id: number; tier: number } | null>(null);
watch(armed, value => emit('spell-selected', value));
watch(() => props.activeSpell, value => { if (!value && armed.value) armed.value = null; });
function chooseSpell(id: number, tier: number) {
  if (props.castingId != null) return;
  armed.value = { id, tier };
  opened.value = null;
}
function dragTier(id: number): number | null {
  if (props.castingId != null || armed.value?.id !== id) return null;
  const gem = props.materia.collection.find(item => item.id === id);
  if (!gem || !castable(gem.kind) || props.phase !== 'playing') return null;
  const tier = armed.value.tier;
  return tier <= materiaLevel(gem) && props.materia.mp >= spellCost(gem.kind as 'fire'|'ice'|'lightning', materiaLevel(gem), tier) ? tier : null;
}
let touchDrag: { id: number; x: number; y: number } | null = null;
let suppressClick = false;
let ghost: HTMLDivElement | null = null;
let hovered: HTMLElement | null = null;
function setHovered(element: HTMLElement | null) {
  if (hovered === element) return;
  hovered?.removeAttribute('data-materia-hover');
  hovered = element;
  emit('target-preview', element ? Number(element.dataset.materiaCardIndex) : null);
  hovered?.setAttribute('data-materia-hover', 'true');
}
function clearDragVisuals() {
  setHovered(null);
  ghost?.remove();
  ghost = null;
}
function moveTouch(event: PointerEvent) {
  if (!touchDrag) return;
  if (!ghost && Math.hypot(event.clientX - touchDrag.x, event.clientY - touchDrag.y) < 12) return;
  if (!ghost) {
    const source = document.querySelector<HTMLElement>(`[data-materia-source="${touchDrag.id}"]`);
    if (!source) return;
    ghost = document.createElement('div');
    ghost.className = 'pointer-events-none fixed z-[9999] flex h-12 w-12 items-center justify-center rounded-full border-2 border-amber-300 bg-slate-800 shadow-[0_0_22px_rgba(251,191,36,0.85)]';
    ghost.innerHTML = source.innerHTML;
    ghost.setAttribute('aria-hidden', 'true');
    document.body.appendChild(ghost);
    opened.value = null;
  }
  ghost.style.left = `${event.clientX - 24}px`;
  ghost.style.top = `${event.clientY - 24}px`;
  const element = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-materia-card-index]');
  setHovered(element ?? null);
}
function openGem(id: number) {
  if (suppressClick) { suppressClick = false; return; }
  if (props.castingId != null) return;
  if (armed.value?.id === id) {
    armed.value = null;
    opened.value = id;
    return;
  }
  if (opened.value === id) {
    opened.value = null;
    return;
  }
  if (armed.value) armed.value = null;
  swapSlot.value = null;
  opened.value = opened.value === id ? null : id;
}
function touchStart(event: PointerEvent, id: number) {
  if (event.pointerType === 'mouse' || dragTier(id) === null || props.phase !== 'playing') return;
  touchDrag = { id, x: event.clientX, y: event.clientY };
  window.addEventListener('pointermove', moveTouch);
  window.addEventListener('pointerup', touchEnd, { once: true });
  window.addEventListener('pointercancel', cancelTouch, { once: true });
}
function cancelTouch() {
  cancelHold();
  window.removeEventListener('pointerup', touchEnd);
  window.removeEventListener('pointercancel', cancelTouch);
  touchDrag = null;
  window.removeEventListener('pointermove', moveTouch);
  clearDragVisuals();
}
function touchEnd(event: PointerEvent) {
  const drag = touchDrag;
  touchDrag = null;
  window.removeEventListener('pointermove', moveTouch);
  clearDragVisuals();
  if (!drag || Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 20) return;
  suppressClick = true;
  const card = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-materia-card-index]');
  const index = Number(card?.getAttribute('data-materia-card-index'));
  if (card && Number.isInteger(index)) {
    opened.value = null;
    const tier = dragTier(drag.id);
    if (tier !== null) emit('drop-cast', drag.id, tier, index);
  }
}
onBeforeUnmount(() => {
  cancelHold();
  window.removeEventListener('pointerdown', dismiss);
  window.removeEventListener('pointermove', moveHold);
  window.removeEventListener('pointerup', cancelHold);
  window.removeEventListener('pointercancel', cancelHold);
  window.removeEventListener('pointerup', touchEnd);
  window.removeEventListener('pointermove', moveTouch);
  window.removeEventListener('pointercancel', cancelTouch);
  clearDragVisuals();
});
const castable = (kind: string) => ['fire','ice','lightning'].includes(kind);
function endDrag() { document.documentElement.removeAttribute('data-materia-dragging'); }
function startDrag(event: DragEvent, id: number) {
  const tier = dragTier(id);
  if (!event.dataTransfer || tier === null || props.phase !== 'playing') { event.preventDefault(); return; }
  event.dataTransfer.setData('application/x-pokermanic-materia', JSON.stringify({ id, tier }));
  event.dataTransfer.setData('text/plain', String(id));
  event.dataTransfer.effectAllowed = 'copy';
  document.documentElement.setAttribute('data-materia-dragging', 'true');
  opened.value = null;
}
const cost = (kind: string, level: number, tier: number) => spellCost(kind as 'fire'|'ice'|'lightning', level, tier);
function spellLabel(kind: string, tier: number): string {
  if (kind === 'fire') return `Fire ${tier} - ${fireValue(tier, props.fireValues)} chips`;
  if (kind === 'lightning') return `Lightning ${tier} - +${lightningValue(tier)} mult`;
  const iceEffects = ['Freeze card', 'Freeze + copy right', 'Freeze + copy neighbors', 'Freeze + copy all'];
  return `Ice ${tier} - ${iceEffects[tier - 1] ?? 'Freeze'}`;
}
// Measure intrinsic widths before and after Vue patches the spell controls.
const groupWidths = new Map<string, number>();
const groupAnimations = new Map<HTMLElement, Animation>();
onBeforeUpdate(() => {
  groupWidths.clear();
  board.value?.querySelectorAll<HTMLElement>('[data-materia-group]').forEach(group => {
    groupWidths.set(group.dataset.materiaGroup!, group.getBoundingClientRect().width);
  });
});
onUpdated(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  board.value?.querySelectorAll<HTMLElement>('[data-materia-group]').forEach(group => {
    const from = groupWidths.get(group.dataset.materiaGroup!);
    if (from === undefined) return;
    groupAnimations.get(group)?.cancel();
    const to = group.getBoundingClientRect().width;
    if (Math.abs(from - to) < 1) return;
    const animation = group.animate([{ width: from + 'px' }, { width: to + 'px' }], {
      duration: 240, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)'
    });
    groupAnimations.set(group, animation);
    animation.onfinish = () => { if (groupAnimations.get(group) === animation) groupAnimations.delete(group); };
  });
});
onBeforeUnmount(() => groupAnimations.forEach(animation => animation.cancel()));
const slots = computed(() => props.materia.equipped.map((id,index) => ({
  index, gem: props.materia.collection.find(item => item.id === id)
})));
</script>
<template>
  <section ref="board" @keydown.esc="swapSlot = null; opened = null; armed = null" data-testid="materia-board" aria-label="Equipped Materia" class="rounded-xl border border-default bg-elevated/40 p-3 space-y-2">
    <div class="flex items-center justify-between gap-2">
      <h3 class="text-sm font-semibold">Materia Board</h3>
      <span class="text-sm font-semibold text-sky-300">MP {{ materia.mp }} / 50</span>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <template v-for="(slot,i) in slots" :key="slot.index">
        <div v-if="i > 0" :class="links.includes(Math.floor((i-1)/2)) && i % 2 === 1 ? 'bg-amber-400 h-1 w-6 rounded' : 'bg-muted h-px w-3'" aria-hidden="true" />
        <div class="flex flex-col items-center gap-1">
          <div v-if="slot.gem" class="relative">
            <UFieldGroup :data-materia-group="slot.gem.id" class="pm-materia-group inline-flex items-stretch rounded-full border-2" :class="MATERIA_KINDS[slot.gem.kind].color === 'blue' ? 'border-blue-400 bg-blue-800/50' : MATERIA_KINDS[slot.gem.kind].color === 'purple' ? 'border-purple-400 bg-purple-800/50' : 'border-green-400 bg-green-800/50'">
            <UButton type="button" color="neutral" variant="ghost" class="select-none relative flex h-10 shrink-0 items-center justify-center bg-transparent text-white cursor-pointer" :class="armed?.id === slot.gem.id ? 'min-w-16 gap-2 px-3' : 'w-10'"
              :aria-label="MATERIA_KINDS[slot.gem.kind].name + ', level ' + materiaLevel(slot.gem) + '. ' + MATERIA_KINDS[slot.gem.kind].description"
              :disabled="castingId != null"
              :draggable="dragTier(slot.gem.id) !== null && phase === 'playing'"
              :data-materia-source="slot.gem.id"
              :data-spell-armed="dragTier(slot.gem.id) !== null ? 'true' : undefined"
              @dragend="endDrag"
              @dragstart="startDrag($event, slot.gem.id)"
              :style="dragTier(slot.gem.id) !== null ? { touchAction: 'none' } : undefined"
              @pointerdown="touchStart($event, slot.gem.id); startHold($event, slot.index)"
              @dblclick.prevent="openSwap(slot.index)"
              @contextmenu.prevent
              @keydown.shift.f10.prevent="openSwap(slot.index)"
              :aria-expanded="swapSlot === slot.index || opened === slot.gem.id || armed?.id === slot.gem.id"
              aria-haspopup="dialog"
              @click="openGem(slot.gem.id)">
              <UIcon :name="MATERIA_KINDS[slot.gem.kind].icon" class="h-6 w-6 text-white" aria-hidden="true" />
              <span v-if="armed?.id === slot.gem.id" class="pm-materia-reveal text-lg font-bold text-amber-300">{{ armed.tier }}</span>
              <span class="pointer-events-none absolute z-30 -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-200 px-0.5 text-[10px] font-bold leading-none text-slate-950 shadow ring-1 ring-slate-900" :aria-label="'Level ' + materiaLevel(slot.gem)">
                {{ materiaLevel(slot.gem) }}
              </span>
            </UButton>
            <span v-if="castingId === slot.gem.id" role="status" class="pm-materia-reveal flex items-center px-2 text-[18px] font-semibold text-amber-300 animate-pulse whitespace-nowrap">{{ MATERIA_KINDS[slot.gem.kind].name }} Casting…</span>
            <template v-else-if="armed?.id === slot.gem.id">
                <UButton size="xs" color="neutral" variant="ghost" @click="armed = null">Cancel</UButton>
              <UButton v-if="canConfirm" data-spell-cast size="xs" class="animate-pulse shadow-[0_0_12px_rgba(34,197,94,0.8)]" @click="emit('confirm')">Cast</UButton>
            </template>
            <template v-else-if="opened === slot.gem.id">
              <template v-if="castable(slot.gem.kind)">
                <UButton v-for="tier in materiaLevel(slot.gem)" :key="tier" data-spell-tier size="xs" color="neutral" variant="ghost"
                  :title="spellLabel(slot.gem.kind, tier) + ' · ' + cost(slot.gem.kind, materiaLevel(slot.gem), tier) + ' MP'"
                  :aria-label="spellLabel(slot.gem.kind, tier) + ' · ' + cost(slot.gem.kind, materiaLevel(slot.gem), tier) + ' MP'"
                  :disabled="phase !== 'playing' || materia.mp < cost(slot.gem.kind, materiaLevel(slot.gem), tier)"
                  @click="chooseSpell(slot.gem.id, tier)">{{ tier }}</UButton>
              </template>
              <UButton size="xs" color="neutral" variant="ghost" @click="emit('show-info', slot.gem.id)">More</UButton>
              <UButton v-if="!castable(slot.gem.kind)" size="xs" color="neutral" variant="ghost" @click="opened = null">Close</UButton>
            </template>
            </UFieldGroup>
            <div v-if="swapSlot === slot.index" role="dialog" aria-label="Swap Materia"
              data-testid="materia-swap-popover"
              class="absolute bottom-full left-0 z-[100] mb-2 w-56 max-w-[calc(100vw-2rem)] space-y-1 rounded-lg border border-default bg-elevated p-2 shadow-xl">
              <p class="text-xs font-semibold">Swap {{ MATERIA_KINDS[slot.gem.kind].name }} Materia</p>
              <div class="max-h-56 space-y-1 overflow-y-auto">
                <UButton v-for="gem in swappable" :key="gem.id" size="sm" block color="neutral" variant="outline"
                  :icon="MATERIA_KINDS[gem.kind].icon" @click="swapGem(gem.id, slot.index)">
                  {{ MATERIA_KINDS[gem.kind].name }} · Lv. {{ materiaLevel(gem) }}
                </UButton>
              </div>
              <p v-if="!swappable.length" class="text-xs text-muted">No unequipped Materia available to swap.</p>
              <UButton size="xs" block color="neutral" variant="ghost" @click="swapSlot = null">Close</UButton>
            </div>
          </div>
          <div v-else class="flex h-11 w-11 items-center justify-center rounded-full border-2 border-default bg-muted/20 text-muted" :aria-label="'Empty Materia slot ' + (i+1)">+</div>
        </div>
      </template>
    </div>
  </section>
</template>

<style scoped>
.pm-materia-group :deep(button) { border-radius: 0; box-shadow: none; cursor: pointer; }
.pm-materia-group :deep(button:not(:first-child)) { min-width: 3rem; padding-inline: 0.875rem; justify-content: center; font-size: 0.875rem; }
.pm-materia-group :deep(button[data-spell-tier]) { font-size: 1.125rem; font-weight: 700; }
.pm-materia-group :deep(button[data-spell-cast]) { font-size: 18px; }
.pm-materia-group :deep(button:disabled) { cursor: not-allowed; }
.pm-materia-group :deep(button[data-spell-tier]:disabled) { color: #94a3b8; background-color: rgb(148 163 184 / 0.12); opacity: 0.65; filter: grayscale(0.65); }
.pm-materia-group :deep(button:first-child) { position: relative; z-index: 20; border-start-start-radius: 9999px; border-end-start-radius: 9999px; }
.pm-materia-group :deep(button:last-child) { border-start-end-radius: 9999px; border-end-end-radius: 9999px; }
.pm-materia-group :deep(button + button) { border-inline-start: 1px solid rgb(255 255 255 / 0.15); }
/* Keep the emblem stable; reveal the changing controls without delaying input. */
.pm-materia-group { white-space: nowrap; }
.pm-materia-group :deep(button:not(:first-child)), .pm-materia-reveal {
  animation: pm-materia-reveal 180ms ease-out both;
}
.pm-materia-group :deep(button[data-spell-cast]) { animation: pm-materia-reveal 180ms ease-out both, pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite; }
.pm-materia-group :deep(button) { transition: background-color 150ms ease, color 150ms ease; }
@keyframes pm-materia-reveal {
  from { opacity: 0; transform: translateX(-4px); }
  to { opacity: 1; transform: translateX(0); }
}
@media (prefers-reduced-motion: reduce) {
  .pm-materia-group :deep(button), .pm-materia-reveal { animation: none !important; transition: none; }
}
</style>
