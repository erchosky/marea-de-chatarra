import type { DuckovAudio } from '../core/audio';
import {
  buildBraulioDialogue,
  buildDuplicateGearChoiceDialogue,
  buildLinaBunkerDialogue,
  buildMaraAcceptBriefingDialogue,
  buildMaraAcceptedReminderDialogue,
  buildMaraChapter4Dialogue,
  buildMaraCompletedDialogue,
  buildMaraEndingDialogue,
  buildMaraFirstVisitDialogue,
  buildMaraJlabOfferDialogue,
  buildMaraJlabReminderDialogue,
  buildMaraLockedDialogue,
  buildMaraPoligonoOfferDialogue,
  buildMaraPoligonoReminderDialogue,
  buildMaraPoligonoTurnInDialogue,
  buildMaraRodrigoOfferDialogue,
  buildMaraRodrigoTurnInDialogue,
  buildMaraSignatureClueDialogue,
  buildMaraTapeDeliveryDialogue,
  buildOosAcceptedBriefingDialogue,
  buildOosAskDetailsDialogue,
  buildOosFrequencyConfirmDialogue,
  buildOosOfferDialogue,
  buildOosReminderDialogue,
  buildOosRewardChoiceDialogue,
  buildOosTurnInDialogue,
  buildTeoDialogue,
  buildTeoPersonalFavorDialogue,
  markTrophyDelivered,
  pickReactiveComment,
  syncCampaignJournal,
} from '../data/campaign';
import { cloneArmor, makeLootItem, type GameDatabase } from '../data/catalog';
import type { RadioDispatchId } from '../data/lore';
import { getMissionById } from '../data/missionDefs';
import {
  applySkipPrologue,
  computeLevelFromExp,
  getBackpackCapacity,
  STASH_CAPACITY,
} from '../data/profile';
import { ensureProfileQuests } from './quests';
import type { HudController } from '../ui/hud';
import type { PlayerDuck } from './player';
import type { ArmorEquip, CampaignState, LootItem, PlayerProfile, RewardChoiceOptionId } from './types';

export interface BunkerServiceHost {
  readonly profile: PlayerProfile;
  readonly campaign: CampaignState;
  readonly player: PlayerDuck;
  readonly db: GameDatabase;
  readonly hud: HudController;
  readonly audio: DuckovAudio;
  getUpcomingBajamarConfig(): 'normal' | 'hoist_maintenance';
  persistProfile(forceOverwrite?: boolean): boolean;
  syncBunkerCampaignUI(): void;
  pushToBackpackOrStash(item: LootItem): boolean;
  armorToLootItem(armor: ArmorEquip): LootItem;
  triggerRadio(id: RadioDispatchId): void;
  setCoffeeTonicBuff(active: boolean): void;
}

/**
 * Encapsulates Andén 6 refuge NPC dialogue trees (Mara, Teo, Lina, Braulio)
 * and station narrative rewards so DuckovEngine stays focused on 3D frame simulation.
 */
export class BunkerService {
  private host: BunkerServiceHost;

  constructor(host: BunkerServiceHost) {
    this.host = host;
  }

  public talkToMara(): void {
    const h = this.host;
    const c = h.campaign;
    h.audio.play('ui_equip', 0.45, 0.04);

    if (!h.profile.prologueCompleted) {
      applySkipPrologue(h.profile, 'service_route');
      h.persistProfile();
    }

    if (c.l2Stage === 'locked') {
      h.hud.openDialogue(buildMaraLockedDialogue(), { onChoice: () => {}, onComplete: () => {}, onDismiss: () => {} });
      return;
    }
    if (c.l2Stage === 'available') {
      this.openMaraL2OfferDialogue();
      return;
    }
    if (c.l2Stage === 'accepted') {
      h.hud.openDialogue(buildMaraAcceptedReminderDialogue(c), { onChoice: () => {}, onComplete: () => {}, onDismiss: () => {} });
      return;
    }
    if (c.l2Stage === 'tape_secured') {
      const willUpgradeTeo = c.optionalPartsSecured && !c.teoBenchUpgraded;
      const stealthBonus = !c.l2StealthBonusFailed;
      h.hud.openDialogue(buildMaraTapeDeliveryDialogue(willUpgradeTeo, stealthBonus), {
        onChoice: () => {},
        onComplete: () => this.completeLevel2MissionWithMara(stealthBonus),
        onDismiss: () => {
          h.hud.pushToast('Habla con Mara para terminar la entrega de la cinta.');
        },
        onAdvanceLine: () => h.audio.play('ui_equip', 0.25, 0.06),
      });
      return;
    }

    if (c.oosStage === 'locked' || c.oosStage === 'available') {
      c.oosStage = 'available';
      this.openOosOfferDialogue();
      return;
    }
    if (c.oosStage === 'accepted') {
      h.hud.openDialogue(buildOosReminderDialogue(c), { onChoice: () => {}, onComplete: () => {}, onDismiss: () => {} });
      return;
    }
    if (c.oosStage === 'data_exterior' || c.oosStage === 'data_cabin') {
      this.openOosTurnInFlow(c.oosStage === 'data_cabin' ? 'cabin' : 'exterior');
      return;
    }
    if (c.oosPendingRewardChoice) {
      this.openOosRewardChoiceFlow();
      return;
    }
    if (c.oosDuplicatePiecePending) {
      this.openDuplicatePieceChoiceFlow();
      return;
    }

    if (!c.poligonoUnlocked || !c.poligonoStage || c.poligonoStage === 'locked' || c.poligonoStage === 'available') {
      c.poligonoUnlocked = true;
      c.poligonoStage = 'available';
      this.openPoligonoOfferDialogue();
      return;
    }
    if ((c.poligonoStage === 'accepted' || c.poligonoStage === 'corsa_checked') && c.payrollExtracted) {
      this.openPoligonoTurnInFlow();
      return;
    }
    if (c.poligonoStage === 'accepted' || c.poligonoStage === 'corsa_checked') {
      h.hud.openDialogue(buildMaraPoligonoReminderDialogue(c), { onChoice: () => {}, onComplete: () => {}, onDismiss: () => {} });
      return;
    }
    if (c.poligonoStage === 'rodrigo_down' && c.rodrigoBossDefeated) {
      this.openRodrigoTurnInFlow();
      return;
    }
    if (c.poligonoStage === 'rodrigo_down') {
      h.hud.openDialogue(buildMaraRodrigoOfferDialogue(), { onChoice: () => {}, onComplete: () => {}, onDismiss: () => {} });
      return;
    }
    if (c.poligonoStage === 'completed') {
      if (!c.jlabUnlocked || !c.jlabStage || c.jlabStage === 'locked' || c.jlabStage === 'available') {
        c.jlabUnlocked = true;
        c.jlabStage = 'available';
        this.openJlabOfferDialogue();
        return;
      }
      if (c.jlabStage !== 'completed') {
        if (c.stormCoreDestroyed && c.kokoBossDefeated) {
          this.openEndingTurnInFlow();
          return;
        }
        h.hud.openDialogue(buildMaraJlabReminderDialogue(c), { onChoice: () => {}, onComplete: () => {}, onDismiss: () => {} });
        return;
      }
      h.hud.openDialogue(buildMaraChapter4Dialogue(c), { onChoice: () => {}, onComplete: () => {}, onDismiss: () => {} });
      return;
    }

    h.hud.openDialogue(buildMaraCompletedDialogue(c), { onChoice: () => {}, onComplete: () => {}, onDismiss: () => {} });
  }

  public talkToTeo(): void {
    const h = this.host;
    const c = h.campaign;
    h.audio.play('ui_equip', 0.45, 0.05);
    const shouldUpgrade = c.optionalPartsSecured && !c.teoBenchUpgraded;
    if (!h.profile.starterKitGranted) {
      h.hud.openDialogue(
        {
          id: 'teo_starter_kit',
          title: 'Teo · Taller del Andén 6',
          lines: [
            {
              speaker: 'Teo',
              text: 'No sales por esa compuerta con las manos vacías, Nueve. Pásate por mi banco, aquí al lado, y elige tu lote inicial.',
            },
          ],
        },
        { onChoice: () => {}, onComplete: () => {}, onDismiss: () => {} }
      );
      return;
    }
    h.hud.openDialogue(
      shouldUpgrade
        ? buildTeoDialogue(c)
        : buildTeoPersonalFavorDialogue(c, this.consumeReactiveComment('teo')),
      {
        onChoice: (choiceId) => {
          if (choiceId === 'accept_teo_photo') {
            c.worldState.teoPhotoStage = 'accepted';
            syncCampaignJournal(c);
            h.persistProfile();
            h.hud.pushToast('Favor personal de Teo anotado en el Diario (opcional · sin premio material).');
          }
        },
        onComplete: () => {
          if (shouldUpgrade) this.unlockTeoWorkbenchUpgrade();
          else if (c.worldState.teoPhotoStage === 'secured') {
            c.worldState.teoPhotoStage = 'delivered';
            syncCampaignJournal(c);
            h.persistProfile();
            h.syncBunkerCampaignUI();
            h.audio.play('quest_complete', 0.55, 0.04);
            h.hud.pushToast('✓ Teo enmarcó la foto junto a una lámpara cálida en su taller del Andén 6.');
          }
        },
        onDismiss: () => {
          if (shouldUpgrade) this.unlockTeoWorkbenchUpgrade();
        },
      }
    );
  }

  public talkToLina(): void {
    const h = this.host;
    h.audio.play('ui_equip', 0.45, 0.04);
    const base = buildLinaBunkerDialogue();
    const canClaim = !h.campaign.linaSupplyClaimedThisCycle;
    const node = canClaim
      ? {
          ...base,
          choices: [
            {
              id: 'lina_get_pack',
              label: '«Pásame el lote táctico de Balizaje (Gratis).»',
              hint: 'Lina te entrega 1 Venda + 1 Botiquín de Andén gratis antes de salir',
            },
          ],
        }
      : {
          ...base,
          lines: [
            ...base.lines,
            {
              speaker: 'Lina' as const,
              text: 'Ya te pasé el paquete de esta rotación. En cuanto vuelvas de otra salida te preparo más chatarra médica.',
            },
          ],
        };
    h.hud.openDialogue(node, {
      onChoice: (choiceId) => {
        if (choiceId === 'lina_get_pack') this.claimLinaSupply();
      },
      onComplete: () => {},
      onDismiss: () => {},
    });
  }

  public claimLinaSupply(): void {
    const h = this.host;
    if (h.campaign.linaSupplyClaimedThisCycle) {
      h.hud.pushToast('Lina ya entregó tu lote en este ciclo (se repone tras la próxima incursión).');
      return;
    }
    const med = makeLootItem('medkit', {
      itemId: 'item_medkit_s',
      id: 17,
      name: 'Botiquín de andén (Lina)',
      description: 'Regalo táctico de Lina en el Andén 6. +50 HP y detiene sangrado.',
      value: 210,
      weight: 0.35,
      quality: 2,
    });
    const band = makeLootItem('bandage', {
      itemId: 'item_bandage',
      id: 10,
      name: 'Venda estanca (Lina)',
      description: 'Regalo táctico de Lina. Detiene sangrado y +14 HP.',
      value: 80,
      weight: 0.15,
      quality: 1,
    });
    const ok1 = h.pushToBackpackOrStash(med);
    const ok2 = h.pushToBackpackOrStash(band);
    if (!ok1 && !ok2) {
      h.audio.play('ui_cancel', 0.48, 0.04);
      h.hud.pushToast('Mochila y Taquilla llenas: libera un hueco para coger el lote de Lina.');
      return;
    }
    h.campaign.linaSupplyClaimedThisCycle = true;
    markTrophyDelivered(h.campaign, 'lina_escort');
    h.persistProfile();
    h.audio.play('pickup_item', 0.6, 0.04);
    h.hud.pushToast('✓ Lote gratis de Lina guardado en tu equipo (1 Botiquín + 1 Venda).');
  }

  public drinkRadioactiveCoffee(): void {
    const h = this.host;
    if (!h.campaign.coffeeMachineInstalled) return;
    h.setCoffeeTonicBuff(true);
    h.player.health = h.player.maxHealth;
    h.player.stamina = h.player.maxStamina;
    h.player.energy = 100;
    h.player.water = 100;
    h.player.isBleeding = false;
    h.player.energyBoostTimer = Math.max(h.player.energyBoostTimer, 45);
    h.audio.play('use_medkit', 0.62, 0.05);
    h.hud.pushToast('☕ Espresso Nuclear tomado: +100% Vida/Agua + Impulso VIP para la próxima incursión.');
  }

  public talkToBraulio(): void {
    const h = this.host;
    const c = h.campaign;
    const ws = c.worldState;
    h.audio.play('ui_equip', 0.45, 0.04);
    const hasFuse =
      h.profile.backpack.some((i) => i.questKey === 'braulio_fuse') ||
      h.profile.stash.some((i) => i.questKey === 'braulio_fuse');
    h.hud.openDialogue(buildBraulioDialogue(c, hasFuse), {
      onChoice: (choiceId) => {
        if (choiceId === 'braulio_promise' || choiceId === 'braulio_defer') {
          ws.braulioStage = 'warned';
          ws.braulioWarningRaidsRemaining = 2;
          syncCampaignJournal(c);
          h.persistProfile();
          h.syncBunkerCampaignUI();
          h.hud.pushToast('Braulio esperará 2 incursiones completadas antes de marcharse (el tiempo cerrado no cuenta).');
        } else if (choiceId === 'braulio_let_go') {
          ws.braulioStage = 'departed';
          ws.braulioWarningRaidsRemaining = 0;
          syncCampaignJournal(c);
          h.persistProfile();
          h.syncBunkerCampaignUI();
          h.hud.pushToast('Braulio se marchó al dique sur y dejó una nota en su rincón.');
        }
      },
      onComplete: () => {
        if (hasFuse && ws.braulioStage !== 'helped' && ws.braulioStage !== 'departed') {
          h.profile.backpack = h.profile.backpack.filter((i) => i.questKey !== 'braulio_fuse');
          h.profile.stash = h.profile.stash.filter((i) => i.questKey !== 'braulio_fuse');
          ws.braulioStage = 'helped';
          ws.braulioWarningRaidsRemaining = 0;
          syncCampaignJournal(c);
          h.persistProfile();
          h.syncBunkerCampaignUI();
          h.audio.play('quest_complete', 0.6, 0.04);
          h.hud.pushToast('✓ Entregaste el fusible a Braulio: decide quedarse en el Andén 6.');
        }
      },
      onDismiss: () => {},
    });
  }

  private consumeReactiveComment(npc: 'mara' | 'teo'): { id: string; text: string } | null {
    const h = this.host;
    const comment = pickReactiveComment(h.profile.stats, npc);
    if (comment) {
      h.profile.stats.lastCommentId = comment.id;
      h.profile.stats.raidsSinceComment = 0;
      h.persistProfile();
    }
    return comment;
  }

  private unlockTeoWorkbenchUpgrade(): void {
    const h = this.host;
    const c = h.campaign;
    if (c.teoBenchUpgraded) return;
    c.teoBenchUpgraded = true;
    markTrophyDelivered(c, 'teo_parts');
    syncCampaignJournal(c);
    h.persistProfile();
    h.syncBunkerCampaignUI();
    h.audio.play('quest_complete', 0.62, 0.04);
    h.hud.pushToast('Taller de Teo calibrado: aspecto actualizado, reparaciones al 50 % y recetas nuevas.');
  }

  private openPoligonoOfferDialogue(): void {
    const h = this.host;
    const c = h.campaign;
    h.hud.openDialogue(buildMaraPoligonoOfferDialogue(), {
      onChoice: (choiceId) => {
        if (choiceId === 'poligono_accept') {
          c.poligonoUnlocked = true;
          c.poligonoStage = 'accepted';
          c.selectedSector = 'poligono_sal';
          h.profile.chapter = Math.max(h.profile.chapter, 3);
          h.profile.lastSafePoint = 'Cap. 3 · Andén 6 (Polígono de la Sal abierto)';
          ensureProfileQuests(h.profile);
          syncCampaignJournal(c);
          h.persistProfile();
          h.syncBunkerCampaignUI();
          h.audio.play('quest_complete', 0.6, 0.04);
          h.hud.pushToast('✓ Sector 03 abierto: El Polígono de la Sal en la Compuerta de Despliegue');
        }
      },
      onComplete: () => {},
      onDismiss: () => {},
      onAdvanceLine: () => h.audio.play('ui_equip', 0.25, 0.06),
    });
  }

  private openPoligonoTurnInFlow(): void {
    const h = this.host;
    const c = h.campaign;
    h.hud.openDialogue(buildMaraPoligonoTurnInDialogue(), {
      onChoice: (choiceId) => {
        if (choiceId === 'rodrigo_accept') {
          if (c.poligonoStage !== 'rodrigo_down' && c.poligonoStage !== 'completed') {
            const def = getMissionById('mission_corsa_rotonda');
            const cash = def?.reward.cash ?? 1850;
            const exp = def?.reward.exp ?? 1050;
            h.profile.rubles += cash;
            h.profile.totalExp += exp;
            h.profile.level = computeLevelFromExp(h.profile.totalExp);
            h.profile.apAmmoRounds += def?.reward.apAmmo ?? 30;
            h.player.apAmmoRounds = h.profile.apAmmoRounds;
            c.poligonoStage = 'rodrigo_down';
            markTrophyDelivered(c, 'payroll_hdd');
            h.profile.lastSafePoint = 'Cap. 3 · Descuento -20 % activo · Caza a Don Rodrigo';
            h.audio.play('evac_success', 0.65, 0.03);
            h.hud.pushToast(`✓ Auditoría entregada: +${cash} ¤ · +${exp} EXP · -20 % en tienda`);
          }
          syncCampaignJournal(c);
          h.persistProfile();
          h.hud.updateProfileHeader(h.profile);
          h.syncBunkerCampaignUI();
        }
      },
      onComplete: () => {
        if (c.poligonoStage === 'accepted' || c.poligonoStage === 'corsa_checked') {
          c.poligonoStage = 'rodrigo_down';
          markTrophyDelivered(c, 'payroll_hdd');
          syncCampaignJournal(c);
          h.persistProfile();
          h.syncBunkerCampaignUI();
        }
      },
      onDismiss: () => {},
      onAdvanceLine: () => h.audio.play('ui_equip', 0.25, 0.06),
    });
  }

  private openRodrigoTurnInFlow(): void {
    const h = this.host;
    const c = h.campaign;
    const finishClosing = () => {
      if (c.poligonoStage === 'completed') return;
      const def = getMissionById('mission_gestor_supremo');
      const cash = def?.reward.cash ?? 2600;
      const exp = def?.reward.exp ?? 1450;
      h.profile.rubles += cash;
      h.profile.totalExp += exp;
      h.profile.level = computeLevelFromExp(h.profile.totalExp);
      h.profile.apAmmoRounds += def?.reward.apAmmo ?? 40;
      h.player.apAmmoRounds = h.profile.apAmmoRounds;
      c.poligonoStage = 'completed';
      c.gestorSealApplied = true;
      markTrophyDelivered(c, 'rodrigo_seal');
      h.profile.chapter = 4;
      h.profile.lastSafePoint = 'Cap. 4 · Andén 6 (Foro Abierto · -25 % VIP)';
      syncCampaignJournal(c);
      h.persistProfile();
      h.hud.updateProfileHeader(h.profile);
      h.syncBunkerCampaignUI();
      h.audio.play('evac_success', 0.68, 0.03);
      h.hud.pushToast(`✓ Baja Definitiva sellada (+${cash} ¤ · +${exp} EXP · Arsenal VIP -25 %)`);
    };

    h.hud.openDialogue(buildMaraRodrigoTurnInDialogue(), {
      onChoice: () => {},
      onComplete: finishClosing,
      onDismiss: finishClosing,
      onAdvanceLine: () => h.audio.play('ui_equip', 0.25, 0.06),
    });
  }

  private openJlabOfferDialogue(): void {
    const h = this.host;
    const c = h.campaign;
    const acceptJlab = () => {
      if (c.jlabStage === 'accepted' || c.jlabStage === 'completed') return;
      c.jlabUnlocked = true;
      c.jlabStage = 'accepted';
      c.selectedSector = 'jlab_tormenta';
      h.profile.chapter = Math.max(h.profile.chapter, 4);
      h.profile.lastSafePoint = 'Cap. 4 · Andén 6 (Laboratorio J desbloqueado)';
      ensureProfileQuests(h.profile);
      syncCampaignJournal(c);
      h.persistProfile();
      h.syncBunkerCampaignUI();
      h.audio.play('quest_complete', 0.62, 0.04);
      h.hud.pushToast('✓ Sector 04 abierto: Laboratorio J · Núcleo de Tormenta');
    };

    h.hud.openDialogue(buildMaraJlabOfferDialogue(), {
      onChoice: () => {},
      onComplete: acceptJlab,
      onDismiss: acceptJlab,
      onAdvanceLine: () => h.audio.play('ui_equip', 0.25, 0.06),
    });
  }

  private openEndingTurnInFlow(): void {
    const h = this.host;
    const c = h.campaign;
    const finishEnding = () => {
      if (c.jlabStage === 'completed' && c.endingReached) return;
      const def = getMissionById('mission_jlab_storm');
      const cash = def?.reward.cash ?? 4500;
      const exp = def?.reward.exp ?? 2400;
      h.profile.rubles += cash;
      h.profile.totalExp += exp;
      h.profile.level = computeLevelFromExp(h.profile.totalExp);
      h.profile.apAmmoRounds += def?.reward.apAmmo ?? 60;
      h.player.apAmmoRounds = h.profile.apAmmoRounds;
      if (!h.profile.ownedWeapons.includes('gun_sv98')) {
        h.profile.ownedWeapons.push('gun_sv98');
      }
      c.jlabUnlocked = true;
      c.jlabStage = 'completed';
      c.endingReached = true;
      markTrophyDelivered(c, 'storm_core');
      h.profile.chapter = 5;
      h.profile.lastSafePoint = 'Epílogo · 06:00 en Andén 6 (Tormenta sellada)';
      syncCampaignJournal(c);
      h.persistProfile();
      h.hud.updateProfileHeader(h.profile);
      h.syncBunkerCampaignUI();
      h.audio.play('evac_success', 0.72, 0.02);
      h.triggerRadio('ending_epilogue');
      h.hud.pushToast(`🌅 ¡EPÍLOGO COMPLETADO! +${cash} ¤ · +${exp} EXP · Francotirador SV-98 desbloqueado`);
    };

    h.hud.openDialogue(buildMaraEndingDialogue(c), {
      onChoice: () => {},
      onComplete: finishEnding,
      onDismiss: finishEnding,
      onAdvanceLine: () => h.audio.play('ui_equip', 0.25, 0.06),
    });
  }

  private openMaraL2OfferDialogue(): void {
    const h = this.host;
    const c = h.campaign;
    const handle = (choiceId: string) => {
      if (choiceId === 'accept') {
        c.l2Stage = 'accepted';
        c.bajamarUnlocked = true;
        c.deferredOffer = false;
        c.selectedSector = 'aduana_bajamar';
        markTrophyDelivered(c, 'gate4_log');
        syncCampaignJournal(c);
        h.persistProfile();
        h.syncBunkerCampaignUI();
        h.audio.play('quest_complete', 0.55, 0.04);
        h.hud.openDialogue(buildMaraAcceptBriefingDialogue(), {
          onChoice: () => {},
          onComplete: () => h.hud.pushToast('La Aduana de Bajamar abierta en el Selector de Despliegue'),
          onDismiss: () => {},
        });
      } else if (choiceId === 'ask_signature') {
        c.askedSignatureClue = true;
        syncCampaignJournal(c);
        h.persistProfile();
        h.hud.openDialogue(buildMaraSignatureClueDialogue(), {
          onChoice: handle,
          onComplete: () => {},
          onDismiss: () => {
            c.deferredOffer = true;
            h.persistProfile();
          },
        });
      } else if (choiceId === 'defer') {
        c.deferredOffer = true;
        h.persistProfile();
        h.hud.pushToast('Mara guarda el encargo junto a la radio mientras preparas el equipo.');
      }
    };

    h.hud.openDialogue(buildMaraFirstVisitDialogue(c), {
      onChoice: handle,
      onComplete: () => {},
      onDismiss: () => {
        c.deferredOffer = true;
        h.persistProfile();
      },
      onAdvanceLine: () => h.audio.play('ui_equip', 0.25, 0.06),
    });
  }

  private completeLevel2MissionWithMara(stealthBonus: boolean): void {
    const h = this.host;
    const c = h.campaign;
    if (c.l2Stage === 'completed') return;
    h.profile.backpack = h.profile.backpack.filter((i) => i.questKey !== 'night_tape');
    h.profile.safeBox = h.profile.safeBox.filter((i) => i.questKey !== 'night_tape');
    h.profile.stash = h.profile.stash.filter((i) => i.questKey !== 'night_tape');

    if (!c.l2RewardClaimed) {
      const def = getMissionById('mission_night_tape');
      c.l2RewardClaimed = true;
      const baseCash = def?.reward.cash ?? 1100;
      const bonusCash = stealthBonus ? def?.reward.bonusStealthCash ?? 300 : 0;
      const exp = def?.reward.exp ?? 550;
      h.profile.rubles += baseCash + bonusCash;
      h.profile.totalExp += exp;
      h.profile.level = computeLevelFromExp(h.profile.totalExp);
      h.profile.apAmmoRounds += def?.reward.apAmmo ?? 20;
      h.player.apAmmoRounds = h.profile.apAmmoRounds;

      if (!h.profile.ownedMods.includes('silencer')) {
        h.profile.ownedMods.push('silencer');
      }
      if (c.optionalPartsSecured && !c.teoBenchUpgraded) {
        c.teoBenchUpgraded = true;
      }
      h.hud.pushToast(
        `Cinta entregada: +${baseCash + bonusCash} ¤ · +${exp} EXP${stealthBonus ? ' (con bono sigilo)' : ''}`
      );
    }

    c.l2Stage = 'completed';
    c.oosStage = 'available';
    c.bajamarUnlocked = true;
    markTrophyDelivered(c, 'night_tape');
    h.profile.lastSafePoint = 'Andén 6 · «Fuera de servicio» disponible';
    syncCampaignJournal(c);
    h.persistProfile();
    h.hud.updateProfileHeader(h.profile);
    h.syncBunkerCampaignUI();
    h.audio.play('evac_success', 0.65, 0.03);
  }

  private openOosOfferDialogue(): void {
    const h = this.host;
    const c = h.campaign;
    const handle = (choiceId: string) => {
      if (choiceId === 'oos_accept') {
        c.oosStage = 'accepted';
        c.oosDeferredOffer = false;
        c.bajamarUnlocked = true;
        c.selectedSector = 'aduana_bajamar';
        h.profile.lastSafePoint = 'Andén 6 · Encargo «Fuera de servicio» activo';
        syncCampaignJournal(c);
        h.persistProfile();
        h.syncBunkerCampaignUI();
        h.audio.play('quest_complete', 0.55, 0.04);
        h.hud.openDialogue(buildOosAcceptedBriefingDialogue(h.getUpcomingBajamarConfig()), {
          onChoice: () => {},
          onComplete: () =>
            h.hud.pushToast('«Fuera de servicio» aceptado · Revisa la ficha de despliegue en la compuerta'),
          onDismiss: () => {},
        });
      } else if (choiceId === 'oos_ask') {
        c.oosAskedDetails = true;
        c.oosDeferredOffer = true;
        syncCampaignJournal(c);
        h.persistProfile();
        h.hud.openDialogue(buildOosAskDetailsDialogue(), {
          onChoice: handle,
          onComplete: () => {},
          onDismiss: () => {
            h.persistProfile();
          },
          onAdvanceLine: () => h.audio.play('ui_equip', 0.25, 0.06),
        });
      } else if (choiceId === 'oos_defer') {
        c.oosDeferredOffer = true;
        h.persistProfile();
        h.hud.pushToast('Estado guardado: al volver con Mara retomará «Fuera de servicio» sin repetir la escena.');
      }
    };

    h.hud.openDialogue(buildOosOfferDialogue(c), {
      onChoice: handle,
      onComplete: () => {},
      onDismiss: () => {
        c.oosDeferredOffer = true;
        h.persistProfile();
      },
      onAdvanceLine: () => h.audio.play('ui_equip', 0.25, 0.06),
    });
  }

  private openOosTurnInFlow(dataKind: 'exterior' | 'cabin'): void {
    const h = this.host;
    const c = h.campaign;
    h.hud.openDialogue(buildOosTurnInDialogue(dataKind), {
      onChoice: (choiceId) => {
        const recipient = choiceId === 'freq_teo' ? 'teo' : 'baliceros';
        c.frequencyRecipient = recipient;
        c.oosStage = 'completed';
        if (!c.oosRewardClaimed) {
          const def = getMissionById('mission_out_of_service');
          c.oosRewardClaimed = true;
          const cash = def?.reward.cash ?? 1450;
          const exp = def?.reward.exp ?? 800;
          h.profile.rubles += cash;
          h.profile.totalExp += exp;
          h.profile.level = computeLevelFromExp(h.profile.totalExp);
          h.profile.apAmmoRounds += def?.reward.apAmmo ?? 25;
          h.player.apAmmoRounds = h.profile.apAmmoRounds;
          c.oosPendingRewardChoice = true;
          c.oosDuplicatePiecePending = Boolean(h.profile.headArmor && h.profile.headArmor.id === 43);
          h.hud.pushToast(`«Fuera de servicio» completado: +${cash} ¤ · +${exp} EXP`);
        }
        c.nextBajamarConfig = c.nextBajamarConfig === 'normal' ? 'hoist_maintenance' : 'normal';
        c.poligonoUnlocked = true;
        if (!c.poligonoStage || c.poligonoStage === 'locked') {
          c.poligonoStage = 'available';
        }
        h.profile.chapter = Math.max(h.profile.chapter, 3);
        h.profile.lastSafePoint = `Andén 6 · Frecuencia asignada a ${recipient === 'teo' ? 'Teo' : 'Los Baliceros'}`;
        syncCampaignJournal(c);
        h.persistProfile();
        h.hud.updateProfileHeader(h.profile);
        h.syncBunkerCampaignUI();
        h.audio.play('evac_success', 0.65, 0.03);

        h.hud.openDialogue(buildOosFrequencyConfirmDialogue(recipient), {
          onChoice: () => {},
          onComplete: () => this.openOosRewardChoiceFlow(),
          onDismiss: () => this.openOosRewardChoiceFlow(),
          onAdvanceLine: () => h.audio.play('ui_equip', 0.25, 0.06),
        });
      },
      onComplete: () => {},
      onDismiss: () => {
        h.hud.pushToast('Datos pendientes conservados: habla con Mara para elegir el destino de la frecuencia.');
      },
      onAdvanceLine: () => h.audio.play('ui_equip', 0.25, 0.06),
    });
  }

  private openOosRewardChoiceFlow(): void {
    const h = this.host;
    const c = h.campaign;
    if (!c.oosPendingRewardChoice) {
      if (c.oosDuplicatePiecePending) this.openDuplicatePieceChoiceFlow();
      return;
    }
    const freeSlots =
      Math.max(0, getBackpackCapacity(h.profile) - h.profile.backpack.length) +
      Math.max(0, STASH_CAPACITY - h.profile.stash.length);
    const hasSpaceFor3 = freeSlots >= 3;

    h.hud.openDialogue(buildOosRewardChoiceDialogue(hasSpaceFor3), {
      onChoice: (choiceId) => {
        let picked: RewardChoiceOptionId | null = null;
        if (choiceId === 'reward_medkit_pack') {
          if (!hasSpaceFor3) {
            h.hud.pushToast(
              'Sin espacio para el Kit médico (necesitas 3 huecos libres en Mochila/Taquilla). Premio guardado como pendiente.'
            );
            h.syncBunkerCampaignUI();
            return;
          }
          picked = 'medkit_pack';
          h.pushToBackpackOrStash(
            makeLootItem('medkit_big', {
              itemId: 'item_medkit_l',
              id: 15,
              name: 'Botiquín de Campaña (G)',
              description: 'Premio de «Fuera de servicio». Restaura +85 HP.',
              value: 480,
              weight: 0.6,
              quality: 3,
            })
          );
          for (let i = 0; i < 2; i++) {
            h.pushToBackpackOrStash(
              makeLootItem('bandage', {
                itemId: 'item_bandage',
                id: 10,
                name: 'Venda estanca',
                description: 'Premio de «Fuera de servicio». Detiene sangrado y cura +14 HP.',
                value: 80,
                weight: 0.15,
                quality: 1,
              })
            );
          }
          h.hud.pushToast('✓ Recibido: Kit médico de campaña (Botiquín G + 2 Vendas)');
        } else if (choiceId === 'reward_armor_service') {
          picked = 'armor_service';
          if (h.profile.bodyArmor) {
            h.profile.bodyArmor.maxDurability = Math.min(140, h.profile.bodyArmor.maxDurability + 15);
            h.profile.bodyArmor.durability = h.profile.bodyArmor.maxDurability;
            h.player.bodyArmor = h.profile.bodyArmor;
          }
          if (h.profile.headArmor) {
            h.profile.headArmor.maxDurability = Math.min(115, h.profile.headArmor.maxDurability + 15);
            h.profile.headArmor.durability = h.profile.headArmor.maxDurability;
            h.player.headArmor = h.profile.headArmor;
          }
          h.hud.pushToast('✓ Blindaje reparado al 100 % y reforzado (+15 durabilidad máx.)');
        } else if (choiceId === 'reward_backpack_upgrade') {
          picked = 'backpack_upgrade';
          if (h.profile.perks.backpack < 2) {
            h.profile.perks.backpack++;
            h.hud.pushToast(`✓ Mochila ampliada permanentemente (+4 huecos -> ${getBackpackCapacity(h.profile)})`);
          } else {
            h.profile.rubles += 650;
            h.hud.pushToast('✓ Mochila ya al máximo: abonados +650 ¤ de compensación');
          }
        }

        if (picked) {
          c.oosPendingRewardChoice = false;
          c.oosRewardChoicePicked = picked;
          syncCampaignJournal(c);
          h.persistProfile();
          h.hud.updateProfileHeader(h.profile);
          h.syncBunkerCampaignUI();
          if (c.oosDuplicatePiecePending) {
            this.openDuplicatePieceChoiceFlow();
          }
        }
      },
      onComplete: () => {},
      onDismiss: () => {
        h.hud.pushToast('Tu elección de premio sigue pendiente con Mara.');
      },
    });
  }

  private openDuplicatePieceChoiceFlow(): void {
    const h = this.host;
    const c = h.campaign;
    if (!c.oosDuplicatePiecePending) return;
    const creditVal = 480;
    h.hud.openDialogue(buildDuplicateGearChoiceDialogue('Casco Portuario Nv. 2', creditVal), {
      onChoice: (choiceId) => {
        c.oosDuplicatePiecePending = false;
        if (choiceId === 'dup_credit') {
          h.profile.rubles += creditVal;
          h.audio.play('shop_sell', 0.55, 0.05);
          h.hud.pushToast(`✓ Pieza repetida cambiada por +${creditVal} ¤ de crédito de taller.`);
        } else {
          const helm = cloneArmor(h.db, 43);
          if (helm) h.pushToBackpackOrStash(h.armorToLootItem(helm));
          h.hud.pushToast('✓ Casco Portuario guardado como repuesto en tu inventario.');
        }
        h.persistProfile();
        h.hud.updateProfileHeader(h.profile);
        h.syncBunkerCampaignUI();
      },
      onComplete: () => {},
      onDismiss: () => {},
    });
  }
}
