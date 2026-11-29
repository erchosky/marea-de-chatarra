import { createMenuSections } from './menuSections';
import {
  aggregateBuildModifiers,
  BACKPACK_CATALOG,
  BLUEPRINT_CATALOG,
  computeWeightState,
  DIFFICULTY_TUNINGS,
  TOTEM_CATALOG,
} from '../data/buildSystem';
import {
  getDismantleYield,
  STARTER_KITS,
  WEAPON_MOD_CATALOG,
  WORKBENCH_RECIPES,
  type GameDatabase,
} from '../data/catalog';
import {
  countItemInPools,
  ensureBlackMarketOffers,
  SHOWCASE_MILESTONES,
} from '../data/economySystem';
import {
  getActiveBunkerObjectiveText,
  getBajamarConfigLabel,
  getBunkerShopDiscountRate,
  getExtractionDurationMultiplier,
  getTideForecastText,
  SECTORS,
} from '../data/campaign';
import { LORE_CODEX } from '../data/lore';
import { EXTRA_LORE_CODEX } from '../data/narrativeExpansion';
import { DATA_MISSIONS, getActiveSectorMissions } from '../data/missionDefs';
import { getBackpackCapacity, SAFEBOX_CAPACITY, STASH_CAPACITY } from '../data/profile';
import {
  CHALLENGE_MODIFIERS,
  createCampaignRuleset,
  createDailySeedRuleset,
  createWeeklyChallengeRuleset,
  decodeChallengeCode,
  DOOR_CONFIG_META,
  encodeChallengeCode,
  getGameDateKey,
  getRulesetRecordKey,
  rollPreDeployRumor,
  TIME_OF_DAY_META,
} from '../data/rulesets';
import type {
  ArmorEquip,
  BackpackId,
  BunkerStationId,
  DifficultyId,
  DoorConfigId,
  GunStats,
  LootContainer,
  LootItem,
  PerkLevels,
  PlayerProfile,
  PreDeployRumor,
  QuestObjective,
  RaidRuleset,
  SectorId,
  StarterKitId,
  TimeOfDayId,
  TotemId,
  WeaponKey,
  WeaponModId,
} from '../game/types';

export type InventoryZone = 'backpack' | 'safebox' | 'stash' | 'container';

export interface InventoryActionCallbacks {
  onUseItem: (zone: 'backpack' | 'safebox', uid: string) => void;
  onEquipItem: (zone: InventoryZone, uid: string) => void;
  onMoveItem: (from: InventoryZone, to: InventoryZone, uid: string) => void;
  onTogglePinItem: (zone: 'backpack' | 'stash' | 'safebox', uid: string) => void;
  onSplitStack: (zone: InventoryZone, uid: string, splitAmount: number) => void;
  onMergeStacks: (zone: InventoryZone, itemId: string) => void;
  onAssignQuickbar: (slot: 3 | 4 | 5, item: LootItem) => void;
  onSellItem: (zone: 'backpack' | 'stash', uid: string) => void;
  onSellAllValuables: () => void;
  onDropItem: (zone: 'backpack' | 'safebox', uid: string) => void;
  onLootAll: () => void;
  onToggleMarkContainer: () => void;
  onEquipRecoveryKit: () => void;
  onBuyWeapon: (key: WeaponKey) => void;
  onEquipOwnedWeapon: (key: WeaponKey, slot: 0 | 1) => void;
  onBuyArmor: (id: number) => void;
  onBuyItem: (
    kind:
      | 'bandage'
      | 'medkit'
      | 'medkit_big'
      | 'drink'
      | 'food'
      | 'splint'
      | 'painkiller'
      | 'ammo_ap'
      | 'ammo_inc'
      | 'ammo_hp'
      | 'grenade'
      | 'injector_heal'
      | 'injector_armor'
      | 'injector_stamina'
      | 'injector_storm'
  ) => void;
  onDismantleItem?: (zone: 'backpack' | 'stash', uid: string) => void;
  onUpgradeBase?: (kind: 'mining' | 'medStation' | 'gym' | 'blackMarket' | 'showcase') => void;
  onToggleTotem?: (tid: TotemId) => void;
  onEquipBackpack?: (bpId: BackpackId) => void;
  onBuyBlackMarketOffer?: (offerId: string, useBarter: boolean) => void;
  onTalkXavier?: () => void;
  onSelectDifficulty?: (difficulty: DifficultyId) => void;
  onBuyMod: (modId: WeaponModId) => void;
  onToggleWeaponMod: (weaponKey: WeaponKey, modId: WeaponModId) => void;
  onRepairArmor: () => void;
  onCraftRecipe: (recipeId: string) => void;
  onUpgradePerk: (perk: keyof PerkLevels) => void;
  onClaimQuest: (questId: string) => void;
  onClaimTestMission: () => void;
  onRestInBunker: () => void;
  onDrinkRadioactiveCoffee?: () => void;
  onClaimLinaSupply?: () => void;
  onChooseStarterKit: (kitId: StarterKitId) => void;
  onDeploySector: (sectorId: SectorId, ruleset?: RaidRuleset, rumor?: PreDeployRumor | null) => void;
}

export interface GridContext {
  inBunker: boolean;
  profile: PlayerProfile;
  backpack: LootItem[];
  safeBox: LootItem[];
  slots: [GunStats, GunStats];
  bodyArmor: ArmorEquip | null;
  headArmor: ArmorEquip | null;
  apAmmoRounds: number;
  container: LootContainer | null;
  db: GameDatabase;
  quests: QuestObjective[];
  safeBoxPulse?: boolean;
  currentDifficulty?: DifficultyId;
}

/** What the engine actually pays when selling (totem/backpack sell multiplier applied), so labels match. */
function sellPriceFor(ctx: GridContext, value: number): number {
  const mods = aggregateBuildModifiers(ctx.profile.equippedTotems ?? [], ctx.profile.equippedBackpackId ?? 'bp_courier');
  return Math.round(value * mods.sellValueMult);
}

export class InventoryUIRenderer {
  private selectedZone: InventoryZone | null = null;
  private selectedUid: string | null = null;
  private lastFocusZone: InventoryZone | null = null;
  private lastFocusIndex = 0;
  private chosenDoorConfig: DoorConfigId = 'A';
  private chosenTimeOfDay: TimeOfDayId = 'dawn';
  private chosenTimedEvac = false;
  private pendingRumor: PreDeployRumor | null = null;
  private pendingRumorSeed = 0;

  public clearSelection(): void {
    this.selectedZone = null;
    this.selectedUid = null;
    this.lastFocusZone = null;
    this.lastFocusIndex = 0;
  }

  private renderPaperdoll(ctx: GridContext): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'paperdoll-bar';

    const makeEquipCard = (label: string, icon: string | null, title: string, sub: string) => {
      const card = document.createElement('div');
      card.className = 'pd-slot';
      card.innerHTML = `
        <span class="pd-label">${label}</span>
        <div class="pd-body">
          ${icon ? `<img src="${icon}" alt="" class="pd-icon" width="40" height="40">` : `<div class="pd-empty-icon">—</div>`}
          <div class="pd-text">
            <strong>${title}</strong>
            <small>${sub}</small>
          </div>
        </div>
      `;
      return card;
    };

    wrap.append(
      makeEquipCard(
        'RANURA 1',
        ctx.slots[0].icon,
        ctx.slots[0].name,
        `DÑO ${ctx.slots[0].damage} · CARG ${ctx.slots[0].capacity}`
      ),
      makeEquipCard(
        'RANURA 2',
        ctx.slots[1].icon,
        ctx.slots[1].name,
        `DÑO ${ctx.slots[1].damage}${ctx.slots[1].shotCount > 1 ? `×${ctx.slots[1].shotCount}` : ''} · CARG ${ctx.slots[1].capacity}`
      ),
      makeEquipCard(
        'CHALECO',
        ctx.bodyArmor?.icon ?? null,
        ctx.bodyArmor ? ctx.bodyArmor.name : 'Sin chaleco',
        ctx.bodyArmor
          ? `Armadura ${ctx.bodyArmor.armorRating} · ${Math.round(ctx.bodyArmor.durability)}/${ctx.bodyArmor.maxDurability}`
          : 'Protección corporal: 0'
      ),
      makeEquipCard(
        'CASCO',
        ctx.headArmor?.icon ?? null,
        ctx.headArmor ? ctx.headArmor.name : 'Sin casco',
        ctx.headArmor
          ? `Armadura ${ctx.headArmor.armorRating} · ${Math.round(ctx.headArmor.durability)}/${ctx.headArmor.maxDurability}`
          : 'Protección cabeza: 0'
      )
    );
    return wrap;
  }

  private renderGrid(
    zone: InventoryZone,
    items: LootItem[],
    capacity: number,
    onSelect: (zone: InventoryZone, item: LootItem, index: number, shiftKey: boolean) => void,
    pulseClass = ''
  ): HTMLElement {
    const grid = document.createElement('div');
    grid.className = `slot-grid ${zone === 'safebox' ? 'grid-safe' : ''} ${pulseClass}`;
    grid.dataset.zone = zone;

    const totalSlots = Math.max(capacity, items.length);
    for (let i = 0; i < totalSlots; i++) {
      const item = items[i];
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.dataset.zone = zone;
      cell.dataset.slotIndex = String(i);

      if (!item) {
        cell.className = 'grid-cell empty';
        cell.disabled = true;
        cell.setAttribute('aria-label', 'Hueco vacío');
        grid.appendChild(cell);
        continue;
      }

      const isSelected = this.selectedZone === zone && this.selectedUid === item.uid;
      const pinTag = item.pinned ? '<span class="cell-pin" title="Fijado">★</span>' : '';
      cell.className = `grid-cell filled q-${Math.min(5, Math.max(1, item.quality))} ${isSelected ? 'selected' : ''} ${item.isQuestItem ? 'is-quest' : ''} ${item.pinned ? 'is-pinned' : ''}`;
      cell.title = `${item.name}${item.pinned ? ' [FIJADO]' : ''} (${item.value} ¤)`;
      cell.dataset.uid = item.uid;
      cell.setAttribute('aria-pressed', String(isSelected));
      cell.innerHTML = `
        ${pinTag}
        <img src="${item.icon}" alt="" class="cell-img" width="44" height="44">
        <span class="cell-val">${item.amount > 1 && item.kind !== 'cash' ? `×${item.amount}` : item.isQuestItem ? 'MISIÓN' : `${item.value}¤`}</span>
        <span class="cell-name">${item.name}</span>
      `;
      cell.addEventListener('click', (event) => {
        onSelect(zone, item, i, event.shiftKey);
        if (event.detail === 0 && !event.shiftKey) {
          cell.closest('dialog')?.querySelector<HTMLElement>('.inspector-actions button:not(:disabled)')?.focus();
        }
      });
      grid.appendChild(cell);
    }

    return grid;
  }

  private renderInspector(
    ctx: GridContext,
    cb: InventoryActionCallbacks,
    rerender: () => void
  ): HTMLElement {
    const bar = document.createElement('div');
    bar.className = 'inspector-bar';

    let item: LootItem | undefined;
    if (this.selectedZone && this.selectedUid) {
      const list =
        this.selectedZone === 'backpack'
          ? ctx.backpack
          : this.selectedZone === 'safebox'
            ? ctx.safeBox
            : this.selectedZone === 'stash'
              ? ctx.profile.stash
              : ctx.container?.items ?? [];
      item = list.find((it) => it.uid === this.selectedUid);
    }

    if (!item || !this.selectedZone) {
      bar.innerHTML = `<span class="inspector-hint">Selecciona un objeto para ver sus acciones. <strong>Shift + clic</strong> para transferir.</span>`;
      return bar;
    }

    const zone = this.selectedZone;
    const info = document.createElement('div');
    info.className = 'inspector-info';
    const raidBadge = zone === 'safebox'
      ? '<span class="q-badge inventory-protected">Protegido</span>'
      : !ctx.inBunker && zone === 'backpack'
        ? '<span class="q-badge inventory-at-risk">En riesgo</span>'
        : '';
    const pinBadge = item.pinned
      ? ` <span class="q-badge" style="background:rgba(250,204,21,0.24);color:#fef08a">★ FIJADO</span>`
      : '';

    // Polish #19: Show real workshop recipe usage from WORKBENCH_RECIPES for materials!
    let recipeHint = '';
    if (item.kind === 'material') {
      const recipes = WORKBENCH_RECIPES.filter(
        (r) => !r.requiresTeoUpgrade || ctx.profile.campaign.teoBenchUpgraded
      ).slice(0, 3);
      const summary = recipes.map((r) => `${r.name} (${r.needMat} ud. + ${r.cost} ¤)`).join(' · ');
      recipeHint = `<p class="inspector-recipe"><strong>Uso en Taller de Teo:</strong> ${summary}</p>`;
    }

    info.innerHTML = `
      <img src="${item.icon}" alt="" class="inspector-icon" width="48" height="48">
      <div>
        <div class="inspector-title"><strong>${item.name}</strong> <span class="q-badge q-${item.quality}">Nv.${item.quality}</span>${pinBadge}${raidBadge} <span>${item.value} ¤ · ${item.weight.toFixed(1)} kg${item.amount > 1 ? ` · Cant. ${item.amount}` : ''}</span></div>
        <p class="inspector-desc">${item.description}</p>
        ${recipeHint}
      </div>
    `;
    bar.appendChild(info);

    const btns = document.createElement('div');
    btns.className = 'inspector-actions';

    const more = document.createElement('details');
    more.className = 'inspector-more';
    const moreTitle = document.createElement('summary');
    moreTitle.textContent = 'Más acciones';
    const moreButtons = document.createElement('div');
    more.append(moreTitle, moreButtons);

    const addBtn = (label: string, cls: string, handler: () => void, secondary = false) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = cls;
      b.textContent = label;
      b.addEventListener('click', () => {
        handler();
        rerender();
      });
      (secondary ? moreButtons : btns).appendChild(b);
    };

    const isConsumable =
      [
        'bandage',
        'medkit',
        'medkit_big',
        'splint',
        'painkiller',
        'drink',
        'food',
        'ammo',
        'ammo_ap',
        'ammo_inc',
        'ammo_hp',
        'blueprint',
        'totem',
        'backpack_gear',
        'injector_heal',
        'injector_armor',
        'injector_stamina',
        'injector_storm',
      ].includes(item.kind) ||
      (item.kind === 'cash' && ctx.inBunker);
    const isEquipable = ['weapon', 'armor', 'helmet', 'totem', 'backpack_gear'].includes(item.kind);
    const isStackable = (item.kind === 'ammo' || item.kind === 'ammo_ap' || item.kind === 'ammo_inc' || item.kind === 'ammo_hp') && item.amount >= 2;

    if (zone === 'container') {
      addBtn('A Mochila', 'primary-btn-sm', () => cb.onMoveItem('container', 'backpack', item!.uid));
      if (!item.isQuestItem) {
        addBtn('A Caja Segura', 'small-btn btn-safe', () => cb.onMoveItem('container', 'safebox', item!.uid));
      }
      if (isEquipable) addBtn('Equipar', 'small-btn', () => cb.onEquipItem('container', item!.uid));
    } else if (zone === 'backpack') {
      if (isConsumable) {
        addBtn(item.kind === 'cash' ? `Ingresar (+${item.amount || item.value} ¤)` : 'Usar', 'primary-btn-sm', () =>
          cb.onUseItem('backpack', item!.uid)
        );
      }
      if (isEquipable) addBtn('Equipar', 'primary-btn-sm', () => cb.onEquipItem('backpack', item!.uid));
      if (!item.isQuestItem) {
        addBtn('A Caja Segura', 'small-btn btn-safe', () => cb.onMoveItem('backpack', 'safebox', item!.uid));
      }
      if (ctx.inBunker) {
        addBtn('A Taquilla', 'small-btn', () => cb.onMoveItem('backpack', 'stash', item!.uid));
        if (!item.isQuestItem) {
          addBtn(`Vender (+${sellPriceFor(ctx, item.value)}¤)`, 'small-btn btn-gold-sm', () => cb.onSellItem('backpack', item!.uid), true);
        }
        const dis = cb.onDismantleItem ? getDismantleYield(item) : null;
        if (dis) {
          addBtn(`Desmontar (${dis.label})`, 'small-btn', () => cb.onDismantleItem!('backpack', item!.uid), true);
        }
      } else if (!item.isQuestItem) {
        addBtn('Tirar', 'small-btn btn-danger', () => cb.onDropItem('backpack', item!.uid), true);
      }
    } else if (zone === 'safebox') {
      if (isConsumable) {
        addBtn(item.kind === 'cash' ? `Ingresar (+${item.amount || item.value} ¤)` : 'Usar', 'primary-btn-sm', () =>
          cb.onUseItem('safebox', item!.uid)
        );
      }
      if (isEquipable) addBtn('Equipar', 'primary-btn-sm', () => cb.onEquipItem('safebox', item!.uid));
      addBtn('A Mochila', 'small-btn', () => cb.onMoveItem('safebox', 'backpack', item!.uid));
      if (ctx.inBunker) {
        addBtn('A Taquilla', 'small-btn', () => cb.onMoveItem('safebox', 'stash', item!.uid));
      }
    } else if (zone === 'stash') {
      addBtn('A Mochila', 'primary-btn-sm', () => cb.onMoveItem('stash', 'backpack', item!.uid));
      if (!item.isQuestItem) {
        addBtn('A Caja Segura', 'small-btn btn-safe', () => cb.onMoveItem('stash', 'safebox', item!.uid));
      }
      if (isEquipable) addBtn('Equipar', 'small-btn', () => cb.onEquipItem('stash', item!.uid));
      if (!item.isQuestItem) {
        addBtn(`Vender (+${sellPriceFor(ctx, item.value)}¤)`, 'small-btn btn-gold-sm', () => cb.onSellItem('stash', item!.uid), true);
      }
      const dis = cb.onDismantleItem ? getDismantleYield(item) : null;
      if (dis) {
        addBtn(`Desmontar (${dis.label})`, 'small-btn', () => cb.onDismantleItem!('stash', item!.uid), true);
      }
    }

    // Polish #16: Pin/unpin important items so bulk-sell protects them!
    if (zone === 'backpack' || zone === 'stash' || zone === 'safebox') {
      addBtn(item.pinned ? '★ Quitar fijado' : '☆ Fijar objeto', 'small-btn', () =>
        cb.onTogglePinItem(zone, item!.uid), true
      );
    }

    // Polish #17: Split & merge stacks!
    if (isStackable) {
      const half = Math.max(1, Math.floor(item.amount / 2));
      addBtn(`Dividir (${half}/${item.amount - half})`, 'small-btn', () =>
        cb.onSplitStack(zone, item!.uid, half), true
      );
      addBtn('Reunir pilas', 'small-btn', () => cb.onMergeStacks(zone, item!.itemId), true);
    }

    // Polish #3: Assign consumable to quickbar slot [3], [4], or [5]
    if (['bandage', 'medkit', 'medkit_big', 'drink', 'food'].includes(item.kind) && zone !== 'container') {
      const targetSlot: 3 | 4 | 5 =
        item.kind === 'bandage' ? 3 : item.kind === 'medkit' || item.kind === 'medkit_big' ? 4 : 5;
      addBtn(`Asignar a [${targetSlot}]`, 'small-btn', () => cb.onAssignQuickbar(targetSlot, item!), true);
    }

    if (moreButtons.childElementCount) btns.appendChild(more);
    bar.appendChild(btns);
    return bar;
  }

  public renderInventoryOrLoot(
    target: HTMLElement,
    actions: HTMLElement,
    ctx: GridContext,
    cb: InventoryActionCallbacks
  ): void {
    const prevScroll = target.scrollTop;
    const rerender = () => this.renderInventoryOrLoot(target, actions, ctx, cb);
    const refreshInspector = () => {
      const moreOpen = actions.querySelector<HTMLDetailsElement>('.inspector-more')?.open ?? false;
      const panel = this.renderInspector(ctx, cb, rerender);
      const more = panel.querySelector<HTMLDetailsElement>('.inspector-more');
      if (more) more.open = moreOpen;
      actions.replaceChildren(panel);
      actions.hidden = false;
    };

    const active = document.activeElement;
    const restoreSlotFocus = Boolean(active && (actions.contains(active) || active.matches('.grid-cell')));
    const focusedTool = active instanceof HTMLElement && target.contains(active)
      ? active.dataset.inventoryAction
      : undefined;
    const equipmentWasOpen = target.querySelector<HTMLDetailsElement>('.inventory-equipment')?.open;
    const previousPane = target.querySelector<HTMLElement>('.inv-two-col')?.dataset.activePane;
    target.replaceChildren();
    const equipment = document.createElement('div');
    equipment.className = 'inventory-equipment-body';
    equipment.appendChild(this.renderPaperdoll(ctx));

    // Build Loadout Bar: Totems (0-2), Backpack Tier, Weight & Special Ammo Summary
    const buildPanel = document.createElement('div');
    buildPanel.className = 'totem-build-panel';
    const equippedTotems = ctx.profile.equippedTotems ?? [];
    const ownedTotems = ctx.profile.ownedTotems ?? [];
    const equippedBp = BACKPACK_CATALOG[ctx.profile.equippedBackpackId ?? 'bp_courier'] ?? BACKPACK_CATALOG.bp_courier;
    const ownedBps = ctx.profile.ownedBackpackIds ?? ['bp_courier'];
    const buildMods = aggregateBuildModifiers(equippedTotems, equippedBp.id);
    const wState = computeWeightState(ctx.backpack, buildMods.maxWeightKg);

    const totemCard = document.createElement('div');
    totemCard.className = 'totem-card';
    totemCard.innerHTML = `<strong>TÓTEMS (${equippedTotems.length}/2)</strong><small>${
      equippedTotems.length > 0
        ? equippedTotems.map((id) => TOTEM_CATALOG[id]?.shortTag ?? id).join(' · ')
        : 'Sin equipar'
    }</small>`;
    if (ctx.inBunker && cb.onToggleTotem && ownedTotems.length > 0) {
      const chipRow = document.createElement('div');
      chipRow.className = 'totem-chips';
      for (const tid of ownedTotems) {
        const def = TOTEM_CATALOG[tid];
        if (!def) continue;
        const active = equippedTotems.includes(tid);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `small-btn ${active ? 'btn-active' : ''}`;
        btn.dataset.inventoryAction = tid;
        btn.title = `${def.description} (${def.pros.join(', ')})`;
        btn.textContent = `${active ? '✓ ' : '+ '}${def.name.replace('Tótem ', '')}`;
        btn.addEventListener('click', () => {
          cb.onToggleTotem!(tid);
          rerender();
        });
        chipRow.appendChild(btn);
      }
      totemCard.appendChild(chipRow);
    }

    const bpGearCard = document.createElement('div');
    bpGearCard.className = 'totem-card';
    const incCnt = ctx.profile.ammoReserves?.inc ?? 0;
    const hpCnt = ctx.profile.ammoReserves?.hp ?? 0;
    bpGearCard.innerHTML = `<strong>MOCHILA · ${equippedBp.name}</strong><small>Carga ${wState.currentKg}/${wState.maxKg} kg (<strong>${wState.label}</strong>) · Esp.: AP ${ctx.apAmmoRounds} · INC ${incCnt} · HP ${hpCnt}</small>`;
    if (ctx.inBunker && cb.onEquipBackpack && ownedBps.length > 1) {
      const bpRow = document.createElement('div');
      bpRow.className = 'totem-chips';
      for (const bpid of ownedBps) {
        const bDef = BACKPACK_CATALOG[bpid];
        if (!bDef) continue;
        const isEq = bpid === equippedBp.id;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `small-btn ${isEq ? 'btn-active' : ''}`;
        btn.dataset.inventoryAction = bpid;
        btn.textContent = `${isEq ? '✓ ' : ''}${bDef.name.replace('Mochila ', '')}`;
        btn.addEventListener('click', () => {
          cb.onEquipBackpack!(bpid);
          rerender();
        });
        bpRow.appendChild(btn);
      }
      bpGearCard.appendChild(bpRow);
    }

    buildPanel.append(totemCard, bpGearCard);
    equipment.appendChild(buildPanel);

    // Polish #20: Recovery kit preview button in Refuge when backpack is light/after falling!
    if (ctx.inBunker) {
      const hasMed = ctx.profile.stash.some((i) => i.kind === 'medkit' || i.kind === 'medkit_big');
      const hasBandage = ctx.profile.stash.some((i) => i.kind === 'bandage');
      const hasFood = ctx.profile.stash.some((i) => i.kind === 'food' || i.kind === 'drink');
      const missing: string[] = [];
      if (!hasMed) missing.push('Botiquín');
      if (!hasBandage) missing.push('Venda');
      if (!hasFood) missing.push('Ración/Bebida');
      const recBar = document.createElement('div');
      recBar.className = 'sell-banner';
      recBar.innerHTML = `<span>${
        missing.length === 0 ? 'Venda, botiquín y ración disponibles' : `Faltan ${missing.join(', ').toLowerCase()}`
      }</span>`;
      const recBtn = document.createElement('button');
      recBtn.type = 'button';
      recBtn.className = 'small-btn';
      recBtn.disabled = !hasMed && !hasBandage && !hasFood;
      recBtn.dataset.inventoryAction = 'recovery-kit';
      recBtn.textContent = 'Equipar kit de recuperación';
      recBtn.addEventListener('click', () => {
        cb.onEquipRecoveryKit();
        rerender();
      });
      recBar.appendChild(recBtn);
      equipment.appendChild(recBar);
    }

    const columns = document.createElement('div');
    columns.className = 'inv-two-col';

    const left = document.createElement('div');
    left.className = 'inv-col';

    const bpCap = getBackpackCapacity(ctx.profile);
    const bpWeight = ctx.backpack.reduce((a, b) => a + b.weight, 0);
    const bpVal = ctx.backpack.reduce((a, b) => a + b.value, 0);

    const handleSelect = (zone: InventoryZone, item: LootItem, index: number, shiftKey: boolean) => {
      this.lastFocusZone = zone;
      this.lastFocusIndex = index;
      if (shiftKey) {
        if (zone === 'container') cb.onMoveItem('container', 'backpack', item.uid);
        else if (zone === 'backpack' && ctx.inBunker) cb.onMoveItem('backpack', 'stash', item.uid);
        else if (zone === 'stash') cb.onMoveItem('stash', 'backpack', item.uid);
        else if (zone === 'backpack') cb.onMoveItem('backpack', 'safebox', item.uid);
        else if (zone === 'safebox') cb.onMoveItem('safebox', 'backpack', item.uid);
        rerender();
        return;
      }
      const changed = this.selectedZone !== zone || this.selectedUid !== item.uid;
      this.selectedZone = zone;
      this.selectedUid = item.uid;
      for (const cell of target.querySelectorAll<HTMLButtonElement>('.grid-cell.filled')) {
        const selected = cell.dataset.zone === zone && cell.dataset.uid === item.uid;
        cell.classList.toggle('selected', selected);
        cell.setAttribute('aria-pressed', String(selected));
      }
      if (changed) actions.replaceChildren();
      refreshInspector();
    };

    const bpHead = document.createElement('div');
    bpHead.className = 'pane-header';
    bpHead.innerHTML = `<strong>Mochila · ${ctx.backpack.length}/${bpCap}</strong><span>${bpWeight.toFixed(1)} kg · ${bpVal} ¤</span>`;
    left.append(bpHead, this.renderGrid('backpack', ctx.backpack, bpCap, handleSelect));

    const safeHead = document.createElement('div');
    safeHead.className = 'pane-header safe-header';
    safeHead.innerHTML = `<strong>Caja segura · ${ctx.safeBox.length}/${SAFEBOX_CAPACITY}</strong><span>Protegida al caer</span>`;
    left.append(
      safeHead,
      this.renderGrid('safebox', ctx.safeBox, SAFEBOX_CAPACITY, handleSelect, ctx.safeBoxPulse ? 'safebox-confirm-pulse' : '')
    );

    columns.appendChild(left);

    const right = document.createElement('div');
    right.className = 'inv-col';

    if (ctx.container) {
      const cHead = document.createElement('div');
      cHead.className = 'pane-header container-header';
      cHead.innerHTML = `<strong>${ctx.container.label} (${ctx.container.items.length})</strong>`;
      const actGroup = document.createElement('div');
      actGroup.className = 'container-actions';

      // Polish #24: Mark/unmark container during raid!
      const markBtn = document.createElement('button');
      markBtn.type = 'button';
      markBtn.dataset.inventoryAction = 'mark';
      markBtn.className = 'small-btn';
      markBtn.textContent = ctx.container.marked ? 'Quitar marca' : 'Marcar';
      markBtn.addEventListener('click', () => {
        cb.onToggleMarkContainer();
        rerender();
      });

      const lootAllBtn = document.createElement('button');
      lootAllBtn.type = 'button';
      lootAllBtn.dataset.inventoryAction = 'loot-all';
      lootAllBtn.className = 'primary-btn-sm';
      lootAllBtn.textContent = 'Recoger todo [F]';
      lootAllBtn.disabled = ctx.container.items.length === 0;
      lootAllBtn.addEventListener('click', () => {
        cb.onLootAll();
        rerender();
      });
      actGroup.append(markBtn, lootAllBtn);
      cHead.appendChild(actGroup);

      right.appendChild(cHead);
      if (ctx.container.items.length) {
        right.appendChild(this.renderGrid('container', ctx.container.items, Math.max(8, ctx.container.items.length), handleSelect));
      } else {
        const empty = document.createElement('p');
        empty.className = 'pane-tip container-empty';
        empty.textContent = 'Contenedor vacío.';
        right.appendChild(empty);
      }
      if (ctx.container.noteText) {
        const note = document.createElement('div');
        note.className = 'lore-card';
        note.innerHTML = `<span class="lore-tag">NOTA ENCONTRADA</span><p>${ctx.container.noteText}</p>`;
        right.appendChild(note);
      }
    } else if (ctx.inBunker) {
      const stHead = document.createElement('div');
      stHead.className = 'pane-header stash-header';
      stHead.innerHTML = `<strong>Taquilla · ${ctx.profile.stash.length}/${STASH_CAPACITY}</strong><span>Persistente</span>`;
      right.append(stHead, this.renderGrid('stash', ctx.profile.stash, STASH_CAPACITY, handleSelect));
    } else {
      const heading = document.createElement('h2');
      heading.className = 'pane-header';
      heading.textContent = 'Equipo';
      right.append(heading, equipment);
    }

    if (ctx.container || ctx.inBunker) {
      const extra = document.createElement('details');
      extra.className = 'inventory-equipment';
      extra.open = equipmentWasOpen ?? false;
      const summary = document.createElement('summary');
      summary.textContent = 'Equipo y carga';
      extra.append(summary, equipment);
      target.appendChild(extra);
    }
    columns.appendChild(right);
    const panes = document.createElement('nav');
    panes.className = 'inventory-panes';
    panes.setAttribute('aria-label', 'Compartimentos');
    const leftButton = document.createElement('button');
    const rightButton = document.createElement('button');
    const setPane = (side: 'left' | 'right') => {
      columns.dataset.activePane = side;
      leftButton.setAttribute('aria-pressed', String(side === 'left'));
      rightButton.setAttribute('aria-pressed', String(side === 'right'));
    };
    for (const [button, side, label] of [
      [leftButton, 'left', 'Mochila y caja segura'],
      [rightButton, 'right', ctx.container ? 'Botín' : ctx.inBunker ? 'Taquilla' : 'Equipo'],
    ] as const) {
      button.type = 'button';
      button.className = 'small-btn';
      button.textContent = label;
      button.addEventListener('click', () => {
        setPane(side);
        target.scrollTop = 0;
      });
      panes.appendChild(button);
    }
    const preferredPane = ctx.container || target.dataset.station === 'stash' ? 'right' : 'left';
    setPane(previousPane === 'left' || previousPane === 'right' ? previousPane : preferredPane);
    target.append(panes, columns);
    const selected = target.querySelector<HTMLButtonElement>('.grid-cell.selected');
    if (!selected) {
      this.selectedZone = null;
      this.selectedUid = null;
    }
    refreshInspector();
    target.scrollTop = prevScroll;
    if (focusedTool) {
      const next = target.querySelector<HTMLButtonElement>(
        `[data-inventory-action="${CSS.escape(focusedTool)}"]:not(:disabled)`
      );
      if (next) {
        next.focus({ preventScroll: true });
        return;
      }
    }
    if (restoreSlotFocus || focusedTool) {
      const slots = this.lastFocusZone
        ? Array.from(target.querySelectorAll<HTMLButtonElement>(`.grid-cell.filled[data-zone="${this.lastFocusZone}"]`))
            .filter((cell) => cell.getClientRects().length > 0)
        : [];
      const nearest = slots[Math.min(this.lastFocusIndex, slots.length - 1)];
      const fallback = (selected?.getClientRects().length ? selected : null) ?? nearest
        ?? Array.from(target.querySelectorAll<HTMLElement>('.grid-cell.filled, .inventory-panes [aria-pressed="true"], summary'))
          .find((control) => control.getClientRects().length > 0);
      (fallback ?? target.closest('dialog')?.querySelector<HTMLElement>('.panel-close'))?.focus();
    }
  }

  public renderBunkerStation(
    station: BunkerStationId,
    target: HTMLElement,
    actions: HTMLElement,
    ctx: GridContext,
    cb: InventoryActionCallbacks
  ): void {
    const rerender = () => {
      const controls = () => [target, actions].flatMap((region) =>
        Array.from(region.querySelectorAll<HTMLElement>('button, input, select'))
      ).filter((control) => control.getClientRects().length > 0);
      const focusIndex = controls().indexOf(document.activeElement as HTMLElement);
      const scrollTop = target.scrollTop;
      this.renderBunkerStation(station, target, actions, ctx, cb);
      target.scrollTop = scrollTop;
      if (focusIndex < 0) return;
      const next = controls()[focusIndex];
      if (next && !next.matches(':disabled')) next.focus({ preventScroll: true });
      else target.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true });
    };
    const reviewedSector = target.querySelector<HTMLElement>('#deploy-sectors')?.dataset.activeSection;
    const conditionsOpen = target.querySelector<HTMLDetailsElement>('.deploy-conditions')?.open ?? false;
    if (station === 'stash') {
      this.renderInventoryOrLoot(target, actions, ctx, cb);
      return;
    }
    target.replaceChildren();
    actions.hidden = true;
    actions.replaceChildren();

    // ─── DEPLOYMENT SECTOR SELECTOR (Sections 1, 4, 5 + Polish #6) ───
    if (station === 'deploy_gate') {
      const c = ctx.profile.campaign;
      const needsPrologueKit = !ctx.profile.starterKitGranted;

      const loadout = document.createElement('div');
      loadout.className = 'sell-banner deploy-brief';
      const gear = document.createElement('span');
      const capacity = document.createElement('span');
      gear.textContent = needsPrologueKit ? 'Kit inicial pendiente en el taller de Teo'
        : `Equipo · ${ctx.slots[0].name} + ${ctx.slots[1].name}`;
      capacity.textContent = `Mochila ${ctx.backpack.length}/${getBackpackCapacity(ctx.profile)} · Caja segura ${ctx.safeBox.length}/${SAFEBOX_CAPACITY}`;
      loadout.append(gear, capacity);
      target.appendChild(loadout);

      const deploy = createMenuSections(target, 'Tipo de despliegue', [
        ['campaign', 'Campaña'], ['challenges', 'Retos'],
      ]);
      const list = document.createElement('div');
      list.id = 'deploy-sectors';
      list.className = 'deploy-sector-list';
      list.dataset.activeSection = reviewedSector ?? `deploy-sectors-${c.selectedSector}`;

      const sectors: SectorId[] = ['zona_cero', 'aduana_bajamar', 'poligono_sal', 'jlab_tormenta'];
      const sectorPanels = createMenuSections(list, 'Destinos de campaña', sectors.map((id) => [
        id, SECTORS[id].name.split('·')[0].trim(),
      ]), true);
      const launchable = new Map<SectorId, boolean>();
      for (const sid of sectors) {
        const meta = SECTORS[sid];
        const unlocked =
          sid === 'zona_cero' ||
          (sid === 'aduana_bajamar' && c.bajamarUnlocked) ||
          (sid === 'poligono_sal' && (c.poligonoUnlocked === true || c.oosStage === 'completed')) ||
          (sid === 'jlab_tormenta' && (c.jlabUnlocked === true || c.poligonoStage === 'completed'));
        launchable.set(sid, unlocked);
        const activeMissions = getActiveSectorMissions(sid, c);
        const cleared = sid === 'zona_cero' ? ctx.profile.gate4TapePlayed
          : sid === 'aduana_bajamar' ? c.oosStage === 'completed'
          : sid === 'poligono_sal' ? c.poligonoStage === 'completed'
          : c.jlabStage === 'completed';
        const primaryMission = cleared ? undefined :
          sid === 'jlab_tormenta'
            ? DATA_MISSIONS.find((m) => m.id === 'mission_jlab_storm')
            : sid === 'poligono_sal'
              ? c.poligonoStage === 'rodrigo_down' || c.payrollExtracted
                ? DATA_MISSIONS.find((m) => m.id === 'mission_gestor_supremo')
                : DATA_MISSIONS.find((m) => m.id === 'mission_corsa_rotonda')
              : sid === 'aduana_bajamar'
                ? c.l2Stage === 'completed'
                  ? DATA_MISSIONS.find((m) => m.id === 'mission_out_of_service')
                  : DATA_MISSIONS.find((m) => m.id === 'mission_night_tape')
                : DATA_MISSIONS.find((m) => m.id === 'mission_gate4_log');

        const card = document.createElement('div');
        card.className = 'deploy-sector-card';

        // Real rewards pulled directly from missionDefs.ts (Polish #6!)
        const rewardHtml = primaryMission
          ? `<div class="deploy-reward-pill">Recompensa <strong>+${primaryMission.reward.cash} ¤</strong> · <strong>+${primaryMission.reward.exp} EXP</strong>${
              primaryMission.reward.bonusStealthCash && c.l2Stage !== 'completed'
                ? ` · Sigilo +${primaryMission.reward.bonusStealthCash} ¤`
                : ''
            }${primaryMission.reward.gearGrantLabel ? `<br><small>${primaryMission.reward.gearGrantLabel}</small>` : ''}</div>`
          : '';

        // Bajamar / Poligono live sector status
        let sectorStatusHtml = '';
        if (sid === 'aduana_bajamar') {
          const cfgLabel = getBajamarConfigLabel(c.nextBajamarConfig);
          const cfgWarn =
            c.nextBajamarConfig === 'hoist_maintenance'
              ? '⚠️ Montacargas cerrado por mantenimiento. Disponibles: Bomba del canal, Escalera de servicio y Comprobación exterior.'
              : '✓ Montacargas y Bomba del canal operativos. Elige en el cuadro del Patio de Servicio.';
          const freqNote =
            c.frequencyRecipient === 'baliceros'
              ? '✓ Los Baliceros marcarán con balizas luminosas los accesos seguros del canal.'
              : getTideForecastText(c.frequencyRecipient);
          sectorStatusHtml = `
            <div class="deploy-status-box">
              <div><strong>Estado del sector:</strong> ${cfgLabel}</div>
              <small>${cfgWarn}</small><br>
              <small><strong>Marea / Frecuencia:</strong> ${freqNote}</small>
            </div>
          `;
        } else if (sid === 'poligono_sal') {
          const corsaNote = c.corsaKeySecured
            ? '✓ Llave del Opel Corsa recuperada: puerta lateral VIP desbloqueable'
            : '• Registra la guantera del Opel Corsa en la rotonda central';
          const coffeeNote = c.coffeeMachineInstalled
            ? '✓ Cafetera Nuclear instalada en el Andén 6'
            : '• Opcional: extrae la Cafetera Nuclear de Gestoría (Planta Alta) para Teo';
          sectorStatusHtml = `
            <div class="deploy-status-box">
              <div><strong>Estado del Polígono:</strong> ${c.poligonoStage === 'completed' ? 'Don Rodrigo Baneado' : 'Guardia de Sal Activa'}</div>
              <small>${corsaNote}</small><br>
              <small>${coffeeNote}</small>
            </div>
          `;
        } else if (sid === 'jlab_tormenta') {
          const cardNote = c.jlabKeycardSecured
            ? '✓ Tarjeta Roja registrada · Ábrete paso a la Bóveda Este'
            : '• Busca la Tarjeta Roja del Lab J en Servidores Oeste';
          const stormNote = c.kokoBossDefeated
            ? '✓ Koko Tormenta abatido · Sector listo para re-incursiones de alto botín'
            : '⚠️ Radiación de Tormenta activa en Reactor Central: equipa Traje Espacial o Inyectores Antitormenta [6]';
          sectorStatusHtml = `
            <div class="deploy-status-box">
              <div><strong>Estado del Núcleo 03:17:</strong> ${c.stormCoreDestroyed ? 'Reactor Apagado' : 'Tormenta Activa'}</div>
              <small>${cardNote}</small><br>
              <small>${stormNote}</small>
            </div>
          `;
        }

        card.innerHTML = `
          <div class="deploy-card-top">
            <span class="deploy-level-pill">${meta.levelTag}</span>
            <span class="deploy-status-pill ${unlocked ? '' : 'locked'}">${unlocked ? 'DISPONIBLE' : 'BLOQUEADO'}</span>
          </div>
          <h2>${meta.name}</h2>
          ${unlocked ? `<p class="deploy-objective"><strong>${primaryMission ? 'Objetivo' : 'Incursión libre'}</strong> · ${primaryMission?.shortObjective ?? 'Recoge botín y vuelve por una zona de extracción.'}</p>` : ''}
          <p>${meta.subtitle}</p>
          ${unlocked ? `<p class="deploy-meta">Salida · ${meta.extractionName} <br> Tiempo estimado · ${meta.durationHint}</p>` : ''}
          ${unlocked ? rewardHtml : ''}
          ${unlocked ? sectorStatusHtml : ''}
          ${activeMissions.some((m) => m.isTestMission) && c.testMissionState === 'available' ? `<small style="color:#86efac">+ Encargo Balicero activo: Baliza del Espigón Norte (+320 ¤)</small>` : ''}
        `;

        if (!unlocked) {
          const requirement = document.createElement('p');
          requirement.className = 'deploy-unlock';
          requirement.textContent = sid === 'jlab_tormenta'
            ? 'Derrota a Don Rodrigo y habla con Mara.'
            : sid === 'poligono_sal'
              ? 'Completa «Fuera de servicio» y habla con Mara.'
              : 'Entrega el registro a Mara.';
          card.appendChild(requirement);
        }
        sectorPanels[sid].appendChild(card);
      }

      deploy.campaign.appendChild(list);
      const activeDifficulty = ctx.currentDifficulty ?? 'estandar';
      const difficulty = document.createElement('label');
      difficulty.className = 'deploy-difficulty';
      difficulty.textContent = 'Dificultad';
      const selector = document.createElement('select');
      for (const option of Object.values(DIFFICULTY_TUNINGS)) {
        selector.add(new Option(option.name, option.id));
      }
      selector.value = activeDifficulty;
      selector.disabled = !cb.onSelectDifficulty;
      selector.addEventListener('change', () => {
        cb.onSelectDifficulty?.(selector.value as DifficultyId);
        updateLaunch();
      });
      difficulty.append(selector);

      const conditions = document.createElement('details');
      conditions.className = 'deploy-conditions';
      const conditionsHeading = document.createElement('summary');
      conditionsHeading.textContent = 'Variantes de incursión';
      conditions.open = conditionsOpen;
      conditions.appendChild(conditionsHeading);
      deploy.campaign.appendChild(conditions);

      const hudSummary = document.createElement('div');
      hudSummary.className = 'deployment-summary';
      const destination = document.createElement('strong');
      const readiness = document.createElement('span');
      hudSummary.append(destination, readiness);

      const deployBtn = document.createElement('button');
      deployBtn.type = 'button';
      deployBtn.className = 'primary-btn';
      deployBtn.textContent = 'Iniciar incursión';
      const selectedSector = () => sectors.find((sid) => sectorPanels[sid].id === list.dataset.activeSection) ?? 'zona_cero';
      deployBtn.addEventListener('click', () => {
        const sid = selectedSector();
        const ruleset = createCampaignRuleset(sid, this.chosenDoorConfig, this.chosenTimeOfDay, this.chosenTimedEvac);
        cb.onDeploySector(sid, ruleset, sid !== 'zona_cero' ? this.pendingRumor : null);
      });

      const updateLaunch = () => {
        const sid = selectedSector();
        const unlocked = launchable.get(sid) === true;
        destination.textContent = SECTORS[sid].name;
        readiness.textContent = !unlocked ? 'Destino bloqueado'
          : needsPrologueKit ? 'Falta el kit inicial de Teo'
          : 'Mochila en riesgo · Caja segura protegida';
        selector.title = DIFFICULTY_TUNINGS[ctx.currentDifficulty ?? 'estandar'].subtitle;
        deployBtn.disabled = !unlocked || needsPrologueKit;
        actions.hidden = target.dataset.activeSection !== deploy.campaign.id;
      };
      actions.append(hudSummary, difficulty, deployBtn);
      target.querySelector(':scope > [role="tablist"]')?.addEventListener('sectionchange', updateLaunch);
      list.querySelector('[role="tablist"]')?.addEventListener('sectionchange', updateLaunch);
      updateLaunch();

      // ─── IDEAS 10, 21, 23, 24, 25, 26, 27, 29: RUMORS, VARIANTS, DAILY, WEEKLY & CHALLENGE CODES ───
      const seedForRumor = (ctx.profile.raidsAttempted + 1) * 977 + (ctx.profile.chapter * 131);
      if (!this.pendingRumor || this.pendingRumorSeed !== seedForRumor) {
        this.pendingRumorSeed = seedForRumor;
        this.pendingRumor = rollPreDeployRumor(seedForRumor);
      }

      const varBox = document.createElement('div');
      varBox.className = 'variants-box';

      // Idea 10: Pre-deploy rumor with source & confidence
      const rumorCard = document.createElement('div');
      rumorCard.className = 'rumor-card';
      rumorCard.innerHTML = `<strong>Rumor antes de desplegar (${this.pendingRumor.source} · confianza ${this.pendingRumor.confidence}):</strong> «${this.pendingRumor.text}»`;
      varBox.appendChild(rumorCard);

      // Ideas 25, 26, 24: Door Config A/B/C + Time of Day + Evacuation Speedrun toggle
      const cfgRow = document.createElement('div');
      cfgRow.className = 'variants-row';

      const doorSel = document.createElement('select');
      doorSel.setAttribute('aria-label', 'Configuración de puertas');
      for (const id of ['A', 'B', 'C'] as DoorConfigId[]) {
        const opt = document.createElement('option');
        opt.value = id;
        opt.textContent = DOOR_CONFIG_META[id].name;
        if (id === this.chosenDoorConfig) opt.selected = true;
        doorSel.appendChild(opt);
      }
      doorSel.addEventListener('change', () => {
        this.chosenDoorConfig = doorSel.value as DoorConfigId;
        rerender();
      });

      const todSel = document.createElement('select');
      todSel.setAttribute('aria-label', 'Hora del día');
      for (const id of ['dawn', 'dusk', 'night'] as TimeOfDayId[]) {
        const opt = document.createElement('option');
        opt.value = id;
        opt.textContent = TIME_OF_DAY_META[id].name;
        if (id === this.chosenTimeOfDay) opt.selected = true;
        todSel.appendChild(opt);
      }
      todSel.addEventListener('change', () => {
        this.chosenTimeOfDay = todSel.value as TimeOfDayId;
        rerender();
      });

      const timedLabel = document.createElement('label');
      timedLabel.style.cssText = 'display:flex;align-items:center;gap:6px;font-size:0.84rem;color:#fde68a;';
      const timedChk = document.createElement('input');
      timedChk.type = 'checkbox';
      timedChk.checked = this.chosenTimedEvac;
      timedChk.addEventListener('change', () => {
        this.chosenTimedEvac = timedChk.checked;
        rerender();
      });
      timedLabel.append(timedChk, document.createTextNode('Contrarreloj de evacuación'));

      cfgRow.append(doorSel, todSel, timedLabel);
      varBox.appendChild(cfgRow);

      const previewRs = createCampaignRuleset('aduana_bajamar', this.chosenDoorConfig, this.chosenTimeOfDay, this.chosenTimedEvac, 4242);
      const pbKey = getRulesetRecordKey(previewRs);
      const existingPb = ctx.profile.challenges?.personalBests?.[pbKey];
      const metaHint = document.createElement('small');
      metaHint.style.color = '#cbd5e1';
      metaHint.innerHTML = `${DOOR_CONFIG_META[this.chosenDoorConfig].summary}<br><strong>${TIME_OF_DAY_META[this.chosenTimeOfDay].lightLabel}:</strong> ${TIME_OF_DAY_META[this.chosenTimeOfDay].firstMinuteNote}${
        c.worldState?.exteriorLadderUnlocked
          ? '<br><span style="color:#86efac">✓ Escalera exterior abierta en campaña: prevalece abierta en A, B y C.</span>'
          : ''
      }${existingPb ? `<br><span style="color:#facc15">★ Récord personal con estas reglas: ${existingPb.bestSec.toFixed(1)} s</span>` : ''}`;
      varBox.appendChild(metaHint);
      conditions.appendChild(varBox);

      // Ideas 23 & 27: Daily Seed & Weekly Challenge (isolated from campaign!)
      const dailyRs = createDailySeedRuleset();
      const weeklyRs = createWeeklyChallengeRuleset();
      const weeklyModsText = weeklyRs.modifiers.map((m) => `${CHALLENGE_MODIFIERS[m].name}: ${CHALLENGE_MODIFIERS[m].description}`).join(' ');

      const challengesBox = document.createElement('div');
      challengesBox.className = 'variants-box';
      const chalRow = document.createElement('div');
      chalRow.className = 'variants-row';

      const dailyBtn = document.createElement('button');
      dailyBtn.type = 'button';
      dailyBtn.className = 'small-btn';
      dailyBtn.disabled = needsPrologueKit;
      dailyBtn.textContent = `Semilla diaria (${dailyRs.doorConfig} · ${TIME_OF_DAY_META[dailyRs.timeOfDay].id === 'night' ? 'Noche' : TIME_OF_DAY_META[dailyRs.timeOfDay].id === 'dusk' ? 'Ocaso' : 'Alba'})`;
      dailyBtn.title = `${dailyRs.seedLabel} · Código ${dailyRs.code}`;
      dailyBtn.addEventListener('click', () => cb.onDeploySector('aduana_bajamar', dailyRs, null));

      const weeklyBtn = document.createElement('button');
      weeklyBtn.type = 'button';
      weeklyBtn.className = 'small-btn';
      weeklyBtn.disabled = needsPrologueKit;
      weeklyBtn.textContent = `Reto semanal: ${weeklyRs.seedLabel.split('·')[1]?.trim() ?? 'Reto'}`;
      weeklyBtn.title = weeklyModsText;
      weeklyBtn.addEventListener('click', () => cb.onDeploySector('aduana_bajamar', weeklyRs, null));

      const copyCodeBtn = document.createElement('button');
      copyCodeBtn.type = 'button';
      copyCodeBtn.className = 'small-btn';
      const curCode = encodeChallengeCode(previewRs);
      copyCodeBtn.textContent = `Código actual: ${curCode}`;
      copyCodeBtn.addEventListener('click', () => {
        if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(curCode);
        copyCodeBtn.textContent = `✓ Copiado: ${curCode}`;
      });

      chalRow.append(dailyBtn, weeklyBtn, copyCodeBtn);
      challengesBox.appendChild(chalRow);

      const weeklyInfo = document.createElement('small');
      weeklyInfo.style.color = '#93c5fd';
      weeklyInfo.innerHTML = `<strong>Reglas del Reto Semanal (no altera tu campaña):</strong> ${weeklyModsText}`;
      challengesBox.appendChild(weeklyInfo);

      // Idea 29: Versioned Challenge Code Input + Live Preview
      const codeRow = document.createElement('div');
      codeRow.className = 'code-input-row';
      const codeInput = document.createElement('input');
      codeInput.type = 'text';
      codeInput.id = 'challenge-code-input';
      codeInput.placeholder = `Pega un código de reto (ej. ${weeklyRs.code})`;
      codeInput.setAttribute('aria-label', 'Código de reto versionado');

      const codeLaunchBtn = document.createElement('button');
      codeLaunchBtn.type = 'button';
      codeLaunchBtn.className = 'primary-btn-sm';
      codeLaunchBtn.disabled = true;
      codeLaunchBtn.textContent = 'Lanzar código';

      const codePreview = document.createElement('div');
      codePreview.className = 'code-preview-box';
      codePreview.hidden = true;

      let decodedValidRs: RaidRuleset | null = null;
      codeInput.addEventListener('input', () => {
        const val = codeInput.value.trim();
        if (!val) {
          codePreview.hidden = true;
          codeLaunchBtn.disabled = true;
          decodedValidRs = null;
          return;
        }
        const res = decodeChallengeCode(val);
        codePreview.hidden = false;
        if (res.ok) {
          decodedValidRs = res.ruleset;
          codePreview.className = 'code-preview-box is-valid';
          codePreview.innerHTML = res.previewLines.map((l) => `<div>${l}</div>`).join('');
          codeLaunchBtn.disabled = needsPrologueKit;
        } else {
          decodedValidRs = null;
          codePreview.className = 'code-preview-box is-error';
          codePreview.textContent = `⚠ ${res.message}`;
          codeLaunchBtn.disabled = true;
        }
      });

      codeLaunchBtn.addEventListener('click', () => {
        if (decodedValidRs) cb.onDeploySector(decodedValidRs.sectorId, decodedValidRs, null);
      });

      codeRow.append(codeInput, codeLaunchBtn);
      challengesBox.append(codeRow, codePreview);
      deploy.challenges.appendChild(challengesBox);

      return;
    }

    const bankBar = document.createElement('div');
    bankBar.className = 'shop-bank-bar';
    bankBar.innerHTML = `
      <span>Fichas <strong>${ctx.profile.rubles.toLocaleString('es-ES')} ¤</strong></span>
      ${station === 'atm_perks' ? `<span>Nivel <strong>${ctx.profile.level}</strong> · ${ctx.profile.totalExp} EXP</span>` : ''}
    `;
    target.appendChild(bankBar);

    if (station === 'workbench' && !ctx.profile.starterKitGranted) {
      const intro = document.createElement('div');
      intro.className = 'sell-banner';
      intro.innerHTML = `<span><strong>Teo:</strong> «Elige qué trastos robados llevas hoy. Lo que quepa en la Caja Segura vuelve contigo aunque te manden al hoyo por pringao.»</span>`;
      target.appendChild(intro);

      const grid = document.createElement('div');
      grid.className = 'shop-grid';
      for (const kit of Object.values(STARTER_KITS)) {
        const card = document.createElement('div');
        card.className = 'shop-card';
        card.innerHTML = `
          <div class="shop-card-head"><strong>${kit.title}</strong><span>${kit.tagline}</span></div>
          <small>${kit.summary}</small>
        `;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'primary-btn-sm';
        b.textContent = `Cargar ${kit.title}`;
        b.addEventListener('click', () => {
          cb.onChooseStarterKit(kit.id);
          rerender();
        });
        card.appendChild(b);
        grid.appendChild(card);
      }
      target.appendChild(grid);
      return;
    }

    if (station === 'xavier_shop') {
      const discRate = getBunkerShopDiscountRate(ctx.profile);
      const discMult = 1 - discRate;
      const camp = ctx.profile.campaign;

      if (discRate > 0) {
        const discBar = document.createElement('div');
        discBar.className = 'sell-banner';
        discBar.style.borderColor = 'rgba(74, 222, 128, 0.5)';
        discBar.innerHTML = `<span><strong>Extorsión Sindical a Xavier activa:</strong> Te quita un <strong style="color:#86efac">-${Math.round(discRate * 100)} %</strong> por las cuentas turbias que le pasó Mara.</span>`;
        target.appendChild(discBar);
      }

      // Polish #16: Bulk sell respects pinned items!
      const valuables = [...ctx.backpack, ...ctx.profile.stash].filter(
        (it) => (it.kind === 'valuable' || it.kind === 'cash') && !it.isQuestItem && !it.pinned
      );
      const pinnedCount = [...ctx.backpack, ...ctx.profile.stash].filter((it) => it.pinned).length;
      const sellTotal = valuables.reduce((a, b) => a + sellPriceFor(ctx, b.value), 0);

      const sellBar = document.createElement('div');
      sellBar.className = 'sell-banner';
      sellBar.innerHTML = `<span>${valuables.length ? `Chatarra blanqueable sin fijar: <strong>${valuables.length} · ${sellTotal} ¤</strong>` : 'Nada decente que empeñar'}${
        pinnedCount > 0 ? ` · <em>${pinnedCount} fijados a salvo del cobrador</em>` : ''
      }</span>`;
      const sellBtn = document.createElement('button');
      sellBtn.type = 'button';
      sellBtn.className = 'primary-btn-sm';
      sellBtn.disabled = sellTotal <= 0;
      sellBtn.textContent = `Blanquear Todo (+${sellTotal} ¤)`;
      sellBtn.addEventListener('click', () => {
        cb.onSellAllValuables();
        rerender();
      });
      const sellActions = document.createElement('div');
      sellActions.className = 'shop-card-actions';
      if (sellTotal > 0) sellActions.appendChild(sellBtn);
      if (cb.onTalkXavier) {
        const talkBtn = document.createElement('button');
        talkBtn.type = 'button';
        talkBtn.className = 'small-btn';
        talkBtn.textContent = 'Hablar con Xavier';
        talkBtn.addEventListener('click', () => cb.onTalkXavier!());
        sellActions.appendChild(talkBtn);
      }
      sellBar.appendChild(sellActions);
      target.appendChild(sellBar);

      const panels = createMenuSections(target, 'Catálogo', [
        ['guns', 'Armas'], ['armor', 'Blindaje'], ['supplies', 'Suministros'], ['mods', 'Accesorios'], ['market', 'Mercado negro'],
      ]);

      // Black Market & Clandestine Barter Section
      const bmOffers = ensureBlackMarketOffers(ctx.profile, getGameDateKey());
      const bmTitle = document.createElement('h2');
      bmTitle.className = 'shop-section-title';
      bmTitle.textContent = `Mercado Negro de Xavier (Nv. ${camp.baseUpgrades?.blackMarketLevel ?? 0} · Compra o Trueque)`;
      panels.market.appendChild(bmTitle);

      const bmGrid = document.createElement('div');
      bmGrid.className = 'bm-grid';
      for (const offer of bmOffers) {
        const card = document.createElement('div');
        card.className = 'bm-card';
        const ownedBarter = offer.barterItemId ? countItemInPools(ctx.profile, offer.barterItemId) : 0;
        const header = document.createElement('div');
        header.className = 'shop-card-head';
        const name = document.createElement('strong');
        name.textContent = offer.name;
        const stock = document.createElement('span');
        stock.textContent = offer.stock > 0 ? `Stock ${offer.stock}` : 'Agotado';
        header.append(name, stock);
        const description = document.createElement('small');
        description.textContent = offer.description;
        card.append(header, description);
        const actions = document.createElement('div');
        actions.className = 'bm-card-actions';
        const buyCashBtn = document.createElement('button');
        buyCashBtn.type = 'button';
        buyCashBtn.className = 'small-btn';
        buyCashBtn.disabled = offer.stock <= 0 || ctx.profile.rubles < offer.cashPrice || !cb.onBuyBlackMarketOffer;
        buyCashBtn.textContent = `Comprar (${offer.cashPrice} ¤)`;
        buyCashBtn.addEventListener('click', () => {
          cb.onBuyBlackMarketOffer?.(offer.id, false);
          rerender();
        });
        actions.appendChild(buyCashBtn);

        if (offer.barterItemId && offer.barterCount) {
          const barterBtn = document.createElement('button');
          barterBtn.type = 'button';
          barterBtn.className = 'small-btn btn-gold-sm';
          barterBtn.disabled = offer.stock <= 0 || ownedBarter < offer.barterCount || !cb.onBuyBlackMarketOffer;
          barterBtn.textContent = `Trueque: ${offer.barterItemLabel} (${ownedBarter}/${offer.barterCount})`;
          barterBtn.addEventListener('click', () => {
            cb.onBuyBlackMarketOffer?.(offer.id, true);
            rerender();
          });
          actions.appendChild(barterBtn);
        }
        card.appendChild(actions);
        bmGrid.appendChild(card);
      }
      panels.market.appendChild(bmGrid);

      const wTitle = document.createElement('h2');
      wTitle.className = 'shop-section-title';
      wTitle.textContent = 'Hierro Ilegal de Contrabando (Sin Guía de Pertenencia)';
      panels.guns.appendChild(wTitle);

      const wGrid = document.createElement('div');
      wGrid.className = 'shop-grid';
      for (const key of [
        'gun_glick',
        'gun_ak47',
        'gun_mp155',
        'gun_m14',
        'gun_rotomartillo',
        'gun_aug',
        'gun_sv98',
      ] as WeaponKey[]) {
        const g = ctx.db.weaponsByKey[key];
        const owned = ctx.profile.ownedWeapons.includes(key);
        const lockedByRodrigo =
          key === 'gun_rotomartillo' &&
          !owned &&
          !camp.rodrigoBossDefeated &&
          camp.poligonoStage !== 'completed';
        const lockedByPoligono =
          key === 'gun_aug' &&
          !owned &&
          !camp.jlabUnlocked &&
          camp.poligonoStage !== 'completed';
        const lockedByKoko =
          key === 'gun_sv98' &&
          !owned &&
          !camp.kokoBossDefeated &&
          camp.jlabStage !== 'completed';
        const isLocked = lockedByRodrigo || lockedByPoligono || lockedByKoko;
        const cost = Math.max(100, Math.round(g.price * 0.65 * discMult));
        const card = document.createElement('div');
        card.className = 'shop-card icon-card';
        if (isLocked) card.style.opacity = '0.58';
        card.innerHTML = `
          <img src="${g.icon}" alt="" class="shop-icon" width="52" height="52">
          <div class="shop-card-body">
            <div class="shop-card-head"><strong>${g.name}</strong><span>${owned ? 'En propiedad' : `${cost} ¤`}</span></div>
            <small>DÑO ${g.damage}${g.shotCount > 1 ? `×${g.shotCount}` : ''} · VEL ${g.shootSpeed}/s · CARG ${g.capacity}</small>
          </div>
        `;
        const acts = document.createElement('div');
        acts.className = 'shop-card-actions';
        if (!owned) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'small-btn';
          b.disabled = isLocked || ctx.profile.rubles < cost;
          b.textContent = lockedByKoko
            ? 'Requiere derrotar a Koko'
            : lockedByPoligono
              ? 'Requiere Sector 04 (J-Lab)'
              : lockedByRodrigo
                ? 'Requiere derrotar a Don Rodrigo'
                : `Comprar (${cost} ¤)`;
          b.addEventListener('click', () => {
            cb.onBuyWeapon(key);
            rerender();
          });
          acts.appendChild(b);
        } else {
          for (const slot of [0, 1] as const) {
            const active = ctx.profile.equippedSlots[slot] === key;
            const b = document.createElement('button');
            b.type = 'button';
            b.className = `small-btn ${active ? 'btn-equipped' : ''}`;
            b.textContent = active ? `✓ Ranura ${slot + 1}` : `Ranura ${slot + 1}`;
            b.addEventListener('click', () => {
              cb.onEquipOwnedWeapon(key, slot);
              rerender();
            });
            acts.appendChild(b);
          }
        }
        card.querySelector('.shop-card-body')!.appendChild(acts);
        wGrid.appendChild(card);
      }
      panels.guns.appendChild(wGrid);

      const aTitle = document.createElement('h2');
      aTitle.className = 'shop-section-title';
      aTitle.textContent = 'Ropa Blindada para Esquivar Multas';
      panels.armor.appendChild(aTitle);

      const aGrid = document.createElement('div');
      aGrid.className = 'shop-grid';
      for (const arm of ctx.db.armorsById.values()) {
        const cost = Math.max(150, Math.round(arm.price * 0.6 * discMult));
        const lockedByCamp =
          (arm.id === 885 && !camp.kokoBossDefeated && camp.jlabStage !== 'completed') ||
          (arm.id === 859 && !camp.jlabUnlocked && camp.poligonoStage !== 'completed') ||
          (arm.id === 35 && !camp.rodrigoBossDefeated && camp.poligonoStage !== 'completed') ||
          (arm.id === 1147 && !camp.poligonoUnlocked && camp.oosStage !== 'completed');
        const equipped =
          (arm.slot === 'body' && ctx.profile.bodyArmor?.id === arm.id) ||
          (arm.slot === 'head' && ctx.profile.headArmor?.id === arm.id);
        const card = document.createElement('div');
        card.className = 'shop-card icon-card';
        if (lockedByCamp) card.style.opacity = '0.58';
        card.innerHTML = `
          <img src="${arm.icon}" alt="" class="shop-icon" width="46" height="46">
          <div class="shop-card-body">
            <div class="shop-card-head"><strong>${arm.name}</strong><span>${equipped ? '✓ Equipado' : `${cost} ¤`}</span></div>
            <small>Armadura ${arm.armorRating} · Durab. ${arm.maxDurability}${arm.stormProtection ? ` · Tormenta +${Math.round(arm.stormProtection * 100)}%` : ''}</small>
          </div>
        `;
        if (!equipped) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'small-btn';
          b.disabled = lockedByCamp || ctx.profile.rubles < cost;
          b.textContent = lockedByCamp
            ? arm.id === 885
              ? 'Desbloqueo: Koko Tormenta'
              : arm.id === 859
                ? 'Desbloqueo: Sector 04'
                : arm.id === 35
                  ? 'Desbloqueo: Sello Don Rodrigo'
                  : 'Desbloqueo: Sector 03'
            : `Comprar y equipar (${cost} ¤)`;
          b.addEventListener('click', () => {
            cb.onBuyArmor(arm.id);
            rerender();
          });
          card.querySelector('.shop-card-body')!.appendChild(b);
        }
        aGrid.appendChild(card);
      }
      panels.armor.appendChild(aGrid);

      const sTitle = document.createElement('h2');
      sTitle.className = 'shop-section-title';
      sTitle.textContent = 'Drogas Tácticas, Vendas y Munición Pesada';
      panels.supplies.appendChild(sTitle);

      const sGrid = document.createElement('div');
      sGrid.className = 'shop-supplies-grid';
      const supplies: Array<{
        kind:
          | 'bandage'
          | 'medkit'
          | 'medkit_big'
          | 'splint'
          | 'painkiller'
          | 'drink'
          | 'food'
          | 'ammo_ap'
          | 'ammo_inc'
          | 'ammo_hp'
          | 'grenade'
          | 'injector_heal'
          | 'injector_armor'
          | 'injector_stamina'
          | 'injector_storm';
        label: string;
        cost: number;
      }> = [
        { kind: 'grenade', label: 'Granada', cost: Math.round(240 * discMult) },
        { kind: 'bandage', label: 'Venda', cost: Math.round(80 * discMult) },
        { kind: 'splint', label: 'Férula', cost: Math.round(130 * discMult) },
        { kind: 'painkiller', label: 'Calma (Píldora)', cost: Math.round(180 * discMult) },
        { kind: 'medkit', label: 'Botiquín (P)', cost: Math.round(210 * discMult) },
        { kind: 'medkit_big', label: 'Botiquín (G)', cost: Math.round(480 * discMult) },
        { kind: 'drink', label: 'Tónico', cost: Math.round(160 * discMult) },
        { kind: 'food', label: 'Galletas', cost: Math.round(110 * discMult) },
        { kind: 'ammo_ap', label: 'Balas AP ×20', cost: Math.round(300 * discMult) },
        { kind: 'ammo_inc', label: 'Incendiaria ×20', cost: Math.round(340 * discMult) },
        { kind: 'ammo_hp', label: 'Punta Hueca ×20', cost: Math.round(290 * discMult) },
        { kind: 'injector_heal', label: 'Iny. Recup.', cost: Math.round(680 * discMult) },
        { kind: 'injector_armor', label: 'Iny. Piedra', cost: Math.round(720 * discMult) },
        { kind: 'injector_stamina', label: 'Iny. Estamina', cost: Math.round(690 * discMult) },
        { kind: 'injector_storm', label: 'Antitormenta', cost: Math.round(1250 * discMult) },
      ];
      for (const s of supplies) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'supply-card-btn';
        b.disabled = ctx.profile.rubles < s.cost;
        b.innerHTML = `<strong>${s.label}</strong><span>${s.cost} ¤</span>`;
        b.addEventListener('click', () => {
          cb.onBuyItem(s.kind);
          rerender();
        });
        sGrid.appendChild(b);
      }
      panels.supplies.appendChild(sGrid);

      const mTitle = document.createElement('h2');
      mTitle.className = 'shop-section-title';
      mTitle.textContent = 'Accesorios de Arma';
      panels.mods.appendChild(mTitle);

      const mGrid = document.createElement('div');
      mGrid.className = 'shop-grid';
      for (const mod of WEAPON_MOD_CATALOG) {
        const modCost = Math.round(mod.price * discMult);
        const owned = ctx.profile.ownedMods.includes(mod.id);
        const card = document.createElement('div');
        card.className = 'shop-card icon-card';
        card.innerHTML = `
          <img src="${mod.icon}" alt="" class="shop-icon" width="46" height="46">
          <div class="shop-card-body">
            <div class="shop-card-head"><strong>${mod.name}</strong><span>${owned ? '✓ Desbloqueado' : `${modCost} ¤`}</span></div>
            <small>${mod.statsSummary}</small>
          </div>
        `;
        if (!owned) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'small-btn';
          b.disabled = ctx.profile.rubles < modCost;
          b.textContent = `Comprar (${modCost} ¤)`;
          b.addEventListener('click', () => {
            cb.onBuyMod(mod.id);
            rerender();
          });
          card.querySelector('.shop-card-body')!.appendChild(b);
        }
        mGrid.appendChild(card);
      }
      panels.mods.appendChild(mGrid);
      return;
    }

    if (station === 'workbench') {
      const upgraded = ctx.profile.campaign.teoBenchUpgraded;
      const rate = upgraded ? 2.5 : 5;
      const needBody = ctx.profile.bodyArmor && ctx.profile.bodyArmor.durability < ctx.profile.bodyArmor.maxDurability;
      const needHead = ctx.profile.headArmor && ctx.profile.headArmor.durability < ctx.profile.headArmor.maxDurability;
      const repairCost = Math.round(
        ((ctx.profile.bodyArmor ? ctx.profile.bodyArmor.maxDurability - ctx.profile.bodyArmor.durability : 0) +
          (ctx.profile.headArmor ? ctx.profile.headArmor.maxDurability - ctx.profile.headArmor.durability : 0)) *
          rate
      );

      const repCard = document.createElement('div');
      repCard.className = 'sell-banner';
      repCard.innerHTML = `<span><strong>Taller de Teo${upgraded ? ' · CALIBRADO (-50 %)' : ''}:</strong> Reparar blindaje: <strong>${needBody || needHead ? `${repairCost} ¤` : 'Equipo intacto'}</strong></span>`;
      const repBtn = document.createElement('button');
      repBtn.type = 'button';
      repBtn.className = 'primary-btn-sm';
      repBtn.disabled = !(needBody || needHead) || ctx.profile.rubles < repairCost;
      repBtn.textContent = 'Reparar Blindaje';
      repBtn.addEventListener('click', () => {
        cb.onRepairArmor();
        rerender();
      });
      repCard.appendChild(repBtn);
      target.appendChild(repCard);

      const panels = createMenuSections(target, 'Taller', [
        ['craft', 'Fabricación'], ['mods', 'Accesorios'],
      ]);

      const matCount = [...ctx.backpack, ...ctx.profile.stash].filter((i) => i.kind === 'material').length;
      const cTitle = document.createElement('h2');
      cTitle.className = 'shop-section-title';
      cTitle.textContent = `Recetas de Chapuza de Teo (Llevas ${matCount} de chatarra)`;
      panels.craft.appendChild(cTitle);

      const rGrid = document.createElement('div');
      rGrid.className = 'shop-grid';
      const hasMedStation = (ctx.profile.campaign.baseUpgrades?.medStationLevel ?? 0) >= 1;
      const unlockedBps = ctx.profile.unlockedBlueprints ?? [];
      for (const r of WORKBENCH_RECIPES) {
        const lockedByTeo = r.requiresTeoUpgrade && !upgraded;
        const lockedByMed = r.requiresMedStation && !hasMedStation;
        const lockedByBp = Boolean(r.requiresBlueprint && !unlockedBps.includes(r.requiresBlueprint));
        const locked = Boolean(lockedByTeo || lockedByMed || lockedByBp);
        const can = !locked && matCount >= r.needMat && ctx.profile.rubles >= r.cost;
        const card = document.createElement('div');
        card.className = 'shop-card';
        if (locked) card.style.opacity = '0.58';
        card.innerHTML = `<strong>${r.name}${r.requiresTeoUpgrade || r.requiresMedStation || r.requiresBlueprint ? ' ⚡' : ''}</strong><small>${r.desc}</small>`;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'small-btn';
        b.disabled = !can;
        b.textContent = lockedByBp
          ? `Requiere ${BLUEPRINT_CATALOG[r.requiresBlueprint!]?.name ?? 'Plano'}`
          : lockedByMed
            ? 'Requiere Estación Médica (Terminal)'
            : lockedByTeo
              ? 'Requiere repuestos de Bajamar'
              : can
                ? 'Fabricar'
                : 'Faltan materiales / ¤';
        b.addEventListener('click', () => {
          cb.onCraftRecipe(r.id);
          rerender();
        });
        card.appendChild(b);
        rGrid.appendChild(card);
      }
      panels.craft.appendChild(rGrid);

      const modTitle = document.createElement('h2');
      modTitle.className = 'shop-section-title';
      modTitle.textContent = 'Armero Clandestino — Pimp My Pipa (Mods en Armas Equipadas)';
      panels.mods.appendChild(modTitle);

      const modGrid = document.createElement('div');
      modGrid.className = 'shop-grid';
      for (const slot of [0, 1] as const) {
        const gunKey = ctx.profile.equippedSlots[slot];
        const gun = ctx.slots[slot];
        const mounted = ctx.profile.equippedMods[gunKey] ?? [];
        const card = document.createElement('div');
        card.className = 'shop-card';
        card.innerHTML = `
          <div class="shop-card-head"><strong>Ranura ${slot + 1}: ${gun.name}</strong><span>${mounted.length}/4 mods</span></div>
          <small>CARG ${gun.capacity} · RUIDO ${gun.soundRange}m · PERF ${gun.armorPiercing.toFixed(1)}</small>
        `;
        const row = document.createElement('div');
        row.className = 'shop-card-actions';
        for (const mod of WEAPON_MOD_CATALOG) {
          const owned = ctx.profile.ownedMods.includes(mod.id);
          const isOn = mounted.includes(mod.id);
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `small-btn ${isOn ? 'btn-equipped' : ''}`;
          b.disabled = !owned;
          b.textContent = !owned
            ? `Bloqueado: ${mod.name.split(' ')[0]}`
            : isOn
              ? `✓ ${mod.name.split(' ')[0]}`
              : `+ ${mod.name.split(' ')[0]}`;
          b.addEventListener('click', () => {
            cb.onToggleWeaponMod(gunKey, mod.id);
            rerender();
          });
          row.appendChild(b);
        }
        card.appendChild(row);
        modGrid.appendChild(card);
      }
      panels.mods.appendChild(modGrid);
      return;
    }

    if (station === 'atm_perks') {

      const panels = createMenuSections(target, 'Mejoras', [
        ['perks', 'Personaje'], ['base', 'Refugio'], ['trophies', 'Vitrina'],
      ]);
      const pTitle = document.createElement('h2');
      pTitle.className = 'shop-section-title';
      pTitle.textContent = 'Mejoras Ilegales de Autónomo (Sin Reconocimiento Médico)';
      panels.perks.appendChild(pTitle);

      const perks: Array<{ key: keyof PerkLevels; name: string; desc: string; max: number; baseCost: number }> = [
        { key: 'vitality', name: 'Pellejo de Funcionario', desc: '+20 Salud Máxima por nivel (te resbalan las balas)', max: 3, baseCost: 550 },
        { key: 'backpack', name: 'Síndrome de Diógenes Pro', desc: '+4 huecos de Mochila por nivel para robar más tostadoras', max: 2, baseCost: 700 },
        { key: 'firepower', name: 'Dedo Ligero con Mala Leche', desc: '+10% Daño de armas por nivel', max: 3, baseCost: 800 },
        { key: 'reload', name: 'Manos de Carterista', desc: '+15% Velocidad de recarga por nivel', max: 3, baseCost: 600 },
        { key: 'stamina', name: 'Pulmones de Corredor de Apuestas', desc: '+25 Estamina Máx y +15% recuperación tras huir', max: 3, baseCost: 500 },
      ];

      const grid = document.createElement('div');
      grid.className = 'shop-grid';
      for (const p of perks) {
        const lv = ctx.profile.perks[p.key];
        const maxed = lv >= p.max;
        const cost = p.baseCost * (lv + 1);
        const card = document.createElement('div');
        card.className = 'shop-card';
        card.innerHTML = `
          <div class="shop-card-head"><strong>${p.name}</strong><span>Nv. ${lv}/${p.max}</span></div>
          <small>${p.desc}</small>
        `;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `small-btn ${maxed ? 'btn-equipped' : ''}`;
        b.disabled = maxed || ctx.profile.rubles < cost;
        b.textContent = maxed ? '✓ Nivel Máximo' : `Mejorar (${cost} ¤)`;
        b.addEventListener('click', () => {
          cb.onUpgradePerk(p.key);
          rerender();
        });
        card.appendChild(b);
        grid.appendChild(card);
      }
      panels.perks.appendChild(grid);

      const base = ctx.profile.campaign.baseUpgrades ?? { miningLevel: 0, medStationLevel: 0, gymLevel: 0 };
      const bTitle = document.createElement('h2');
      bTitle.className = 'shop-section-title';
      bTitle.textContent = 'Reformas Sin Licencia del Andén 6 (Obra Negra)';
      panels.base.appendChild(bTitle);

      const bGrid = document.createElement('div');
      bGrid.className = 'shop-grid';
      const facilities: Array<{
        kind: 'mining' | 'medStation' | 'gym' | 'blackMarket' | 'showcase';
        lv: number;
        max: number;
        baseCost: number;
        name: string;
        desc: string;
      }> = [
        {
          kind: 'mining',
          lv: base.miningLevel,
          max: 3,
          baseCost: 1400,
          name: 'Granja Cripto Pinchada al Faro',
          desc: 'Genera +320 ¤ por nivel en cada extracción con la luz robada al puerto (lo pagará el alcalde).',
        },
        {
          kind: 'medStation',
          lv: base.medStationLevel,
          max: 2,
          baseCost: 1100,
          name: 'Enfermería Clandestina J-Lab',
          desc: 'Desbloquea chutarse inyectores en el Taller y +10% eficacia médica por nivel sin receta.',
        },
        {
          kind: 'gym',
          lv: base.gymLevel,
          max: 2,
          baseCost: 1000,
          name: 'Gimnasio de Vigorexia Portuaria',
          desc: '+8% velocidad de carrera y +10% estamina máxima por nivel para huir de la Guardia.',
        },
        {
          kind: 'blackMarket',
          lv: base.blackMarketLevel ?? 0,
          max: 2,
          baseCost: 1200,
          name: 'Red VIP de Trapicheo',
          desc: '-8% en precios del Mercado Negro por nivel y abre trueques Reliquia de contrabando.',
        },
        {
          kind: 'showcase',
          lv: base.showcaseLevel ?? 0,
          max: 2,
          baseCost: 950,
          name: 'Altar de Trofeos y Ego',
          desc: 'Presume delante de Teo y sube tus premios de Vitrina tras humillar jefes de sector.',
        },
      ];
      for (const f of facilities) {
        const maxed = f.lv >= f.max;
        const cost = f.baseCost * (f.lv + 1);
        const card = document.createElement('div');
        card.className = 'shop-card';
        card.innerHTML = `
          <div class="shop-card-head"><strong>${f.name}</strong><span>Nv. ${f.lv}/${f.max}</span></div>
          <small>${f.desc}</small>
        `;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `small-btn ${maxed ? 'btn-equipped' : ''}`;
        b.disabled = maxed || ctx.profile.rubles < cost || !cb.onUpgradeBase;
        b.textContent = maxed ? '✓ Instalación Completa' : `Instalar / Mejorar (${cost} ¤)`;
        b.addEventListener('click', () => {
          cb.onUpgradeBase?.(f.kind);
          rerender();
        });
        card.appendChild(b);
        bGrid.appendChild(card);
      }
      panels.base.appendChild(bGrid);

      // Showcase Milestones Section
      const unlockedVits = ctx.profile.showcaseMilestones ?? [];
      const vitTitle = document.createElement('h2');
      vitTitle.className = 'shop-section-title';
      vitTitle.textContent = `Vitrina de Logros y Colección (${unlockedVits.length}/${SHOWCASE_MILESTONES.length})`;
      panels.trophies.appendChild(vitTitle);
      const vitGrid = document.createElement('div');
      vitGrid.className = 'shop-grid';
      for (const m of SHOWCASE_MILESTONES) {
        const done = unlockedVits.includes(m.id);
        const vCard = document.createElement('div');
        vCard.className = `shop-card ${done ? 'is-done' : ''}`;
        vCard.style.opacity = done ? '1' : '0.68';
        vCard.innerHTML = `<div class="shop-card-head"><strong>${done ? '🏆 ' : ''}${m.title}</strong><span>${done ? '✓ Completado' : `+${m.bonusCash} ¤`}</span></div><small>${m.description}</small>`;
        vitGrid.appendChild(vCard);
      }
      panels.trophies.appendChild(vitGrid);
      return;
    }

    if (station === 'jeff_quests') {
      const restBar = document.createElement('div');
      restBar.className = 'sell-banner';
      restBar.innerHTML = `<span><strong>Mesa de Marrones de Mara:</strong> Cobra pasta sin declarar o échate una siesta curativa.</span>`;
      const restBtn = document.createElement('button');
      restBtn.type = 'button';
      restBtn.className = 'primary-btn-sm';
      restBtn.textContent = 'Siesta Ibérica (100% Salud / Energía / Agua)';
      restBtn.addEventListener('click', () => {
        cb.onRestInBunker();
        rerender();
      });
      restBar.appendChild(restBtn);
      if (ctx.profile.campaign.coffeeMachineInstalled && cb.onDrinkRadioactiveCoffee) {
        const coffeeBtn = document.createElement('button');
        coffeeBtn.type = 'button';
        coffeeBtn.className = 'primary-btn-sm';
        coffeeBtn.style.background = '#15803d';
        coffeeBtn.textContent = '☕ Espresso Nuclear VIP (+100 % y Adrenalina)';
        coffeeBtn.addEventListener('click', () => {
          cb.onDrinkRadioactiveCoffee?.();
          rerender();
        });
        restBar.appendChild(coffeeBtn);
      }
      target.appendChild(restBar);

      const panels = createMenuSections(target, 'Mesa de servicio', [
        ['contracts', 'Contratos'], ['refuge', 'Refugio'],
      ]);

      // Tangible base perks summary card
      const camp = ctx.profile.campaign;
      const discPct = Math.round(getBunkerShopDiscountRate(ctx.profile) * 100);
      const extMult = getExtractionDurationMultiplier(camp);
      const perksActive: string[] = [];
      if (discPct > 0) perksActive.push(`Tienda Xavier -${discPct}%`);
      if (camp.teoBenchUpgraded) perksActive.push('Taller Teo -50% reparar + recetas');
      if (extMult < 1) perksActive.push('Baliza Braulio (-25% tiempo extracción)');
      if (camp.worldState?.linaEscortOutcome === 'rescued') perksActive.push('Lina (+lote táctico en su rincón)');
      if (camp.coffeeMachineInstalled) perksActive.push('Cafetera Nuclear barra libre');
      if (perksActive.length > 0) {
        const pCard = document.createElement('div');
        pCard.className = 'sell-banner';
        pCard.style.borderColor = 'rgba(56, 189, 248, 0.45)';
        pCard.innerHTML = `<span><strong>Desbloqueos activos en Andén 6:</strong> ${perksActive.join(' · ')}</span>`;
        panels.refuge.appendChild(pCard);
      }

      const testDef = DATA_MISSIONS.find((m) => m.id === 'mission_test_buoy_check');
      if (testDef && ctx.profile.campaign.bajamarUnlocked) {
        const tState = ctx.profile.campaign.testMissionState;
        const tCard = document.createElement('div');
        tCard.className = 'shop-card';
        tCard.innerHTML = `
          <div class="shop-card-head"><strong>${testDef.title}</strong><span>${
            tState === 'claimed' ? '✓ Liquidado' : tState === 'done_unclaimed' ? 'Listo' : 'Activo'
          }</span></div>
          <small>${testDef.summary} · +${testDef.reward.cash} ¤ / +${testDef.reward.exp} EXP</small>
        `;
        if (tState === 'done_unclaimed') {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'primary-btn-sm';
          b.textContent = `Cobrar (+${testDef.reward.cash} ¤ / +${testDef.reward.exp} EXP)`;
          b.addEventListener('click', () => {
            cb.onClaimTestMission();
            rerender();
          });
          tCard.appendChild(b);
        }
        panels.contracts.appendChild(tCard);
      }

      const qTitle = document.createElement('h2');
      qTitle.className = 'shop-section-title';
      qTitle.textContent = 'Marrones de Puerto Junco (Se Cobran En Negro)';
      panels.contracts.appendChild(qTitle);

      const qGrid = document.createElement('div');
      qGrid.className = 'shop-grid';
      for (const q of ctx.quests) {
        const card = document.createElement('div');
        card.className = 'shop-card';
        const tag = q.repeatable ? ` · Repetible` : '';
        card.innerHTML = `
          <div class="shop-card-head"><strong>${q.title}</strong><span>${q.status === 'active' ? `${q.current}/${q.target}` : 'Listo'}</span></div>
          <small>${q.description}${tag} · Recompensa: +${q.rewardCash} ¤, +${q.rewardExp} EXP</small>
        `;
        if (q.status === 'completed_unclaimed') {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'primary-btn-sm';
          b.textContent = `Cobrar (+${q.rewardCash} ¤ / +${q.rewardExp} EXP)`;
          b.addEventListener('click', () => {
            cb.onClaimQuest(q.id);
            rerender();
          });
          card.appendChild(b);
        } else if (q.status === 'claimed') {
          const tagEl = document.createElement('small');
          tagEl.style.color = '#86efac';
          tagEl.textContent = '✓ Liquidado';
          card.appendChild(tagEl);
        }
        qGrid.appendChild(card);
      }
      panels.contracts.appendChild(qGrid);

      const archive = document.createElement('div');
      archive.id = 'station-journal';
      panels.refuge.appendChild(archive);
      this.renderJournalAndCodex(archive, ctx.profile);
    }
  }

  public renderJournalAndCodex(target: HTMLElement, profile: PlayerProfile, quests?: QuestObjective[]): void {
    const sections: Array<[string, string]> = [['mission', 'Campaña']];
    if (quests) sections.push(['contracts', 'Contratos']);
    sections.push(['radio', 'Radio'], ['history', 'Historial'], ['codex', 'Archivo']);
    const panels = createMenuSections(target, 'Diario de servicio', sections);
    if (quests) {
      const grid = document.createElement('div');
      grid.className = 'shop-grid';
      const statusOrder = { completed_unclaimed: 0, active: 1, claimed: 2 };
      const sorted = [...quests].sort((a, b) => statusOrder[a.status] - statusOrder[b.status]);
      for (const q of sorted) {
        const card = document.createElement('div');
        card.className = 'shop-card';
        const status = q.status === 'claimed' ? 'Liquidado'
          : q.status === 'completed_unclaimed' ? 'Cobrar en la mesa' : `${q.current}/${q.target}`;
        card.innerHTML = `
          <div class="shop-card-head"><strong>${q.title}</strong><span>${status}</span></div>
          <small>${q.description} · +${q.rewardCash} ¤ / +${q.rewardExp} EXP</small>
        `;
        grid.appendChild(card);
      }
      if (!quests.length) {
        const empty = document.createElement('p');
        empty.className = 'pane-tip';
        empty.textContent = 'Sin contratos registrados.';
        grid.appendChild(empty);
      }
      panels.contracts.appendChild(grid);
    }

    const current = document.createElement('div');
    current.className = 'journal-card tag-OBJETIVO journal-current';
    const currentLabel = document.createElement('h3');
    currentLabel.textContent = 'Siguiente paso';
    const currentInstruction = document.createElement('p');
    currentInstruction.textContent = getActiveBunkerObjectiveText(profile.campaign);
    current.append(currentLabel, currentInstruction);
    panels.mission.appendChild(current);

    if (profile.campaign?.journal?.length > 0) {
      const past = document.createElement('details');
      past.className = 'journal-past';
      const pastLabel = document.createElement('summary');
      pastLabel.textContent = 'Anotaciones completadas';
      past.appendChild(pastLabel);
      for (const entry of profile.campaign.journal) {
        const card = document.createElement('div');
        card.className = `journal-card tag-${entry.tag} ${entry.done ? 'is-done' : ''}`;
        card.innerHTML = `
          <div class="journal-card-head">
            <span class="journal-tag">${entry.tag}</span>
            ${entry.done ? '<span class="journal-tag" style="color:#86efac">✓ COMPLETADO</span>' : ''}
          </div>
          <h3>${entry.title}</h3>
          <p>${entry.body}</p>
        `;
        (entry.done ? past : panels.mission).appendChild(card);
      }
      if (past.childElementCount > 1) panels.mission.appendChild(past);
    }

    if (!profile.raidHistory || profile.raidHistory.length === 0) {
      const emptyH = document.createElement('p');
      emptyH.className = 'pane-tip';
      emptyH.textContent = 'Aún no has salido a robar chatarra ni a que te disparen. Ve a la compuerta norte, anda.';
      panels.history.appendChild(emptyH);
    } else {
      for (const h of profile.raidHistory.slice(0, 5)) {
        const dt = new Date(h.timestamp).toLocaleString('es-ES', {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        });
        const card = document.createElement('div');
        card.className = 'lore-card';
        const outcomeLabel =
          h.outcome === 'extracted'
            ? 'ESCAPÓ VIVO'
            : h.outcome === 'dead'
              ? 'HECHO FIAMBRE'
              : h.outcome === 'abandoned'
                ? 'HUIDA COBARDE'
                : 'CABLE DESENCHUFADO';
        card.innerHTML = `
          <span class="lore-tag">${outcomeLabel} · ${h.sectorName} · ${dt}</span>
          <p>${h.summary || `Bajas: ${h.kills} · Fichas: ${h.cashDelta >= 0 ? '+' : ''}${h.cashDelta} ¤`}</p>
        `;
        panels.history.appendChild(card);
      }
    }

    if (profile.radioLog.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'pane-tip';
      empty.textContent = 'La radio del Alcampo aún no ha captado ningun insulto ni orden.';
      panels.radio.appendChild(empty);
    } else {
      for (const entry of [...profile.radioLog].reverse().slice(0, 8)) {
        const card = document.createElement('div');
        card.className = 'lore-card';
        const tag = document.createElement('span');
        tag.className = 'lore-tag';
        tag.textContent = `${entry.sender} · ${entry.role}`;
        const body = document.createElement('p');
        body.textContent = entry.text;
        card.append(tag, body);
        panels.radio.appendChild(card);
      }
    }

    for (const entry of [...LORE_CODEX, ...EXTRA_LORE_CODEX]) {
      if (entry.unlockedAtChapter && profile.chapter < entry.unlockedAtChapter) continue;
      if (entry.unlockedWhen && !entry.unlockedWhen(profile.campaign)) {
        if (entry.lockHint) {
          const locked = document.createElement('div');
          locked.className = 'lore-card is-locked';
          locked.innerHTML = `<span class="lore-tag">ARCHIVO BLOQUEADO</span><h3>${entry.title}</h3><p>${entry.lockHint}</p>`;
          panels.codex.appendChild(locked);
        }
        continue;
      }
      const card = document.createElement('div');
      card.className = 'lore-card';
      card.innerHTML = `<span class="lore-tag">${entry.tag ?? 'ARCHIVO DE CAMPO'}</span><h3>${entry.title}</h3><p>${entry.body}</p>`;
      panels.codex.appendChild(card);
    }
  }
}
