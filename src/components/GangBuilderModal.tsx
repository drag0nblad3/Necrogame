import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Copy,
  Lock,
  Plus,
  Save,
  Trash2,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import {
  EQUIPMENT_SOURCE_LABELS,
  fighterCanAccessMarketSource,
  getItemMarketSource,
  getSpyrerRigForArmor,
  getSpyrerRigForWeapon,
  inferFighterSpyrerRig,
  SPYRER_RIG_LIST,
  SPYRER_RIG_SETS,
  SpyrerRigId,
} from '../data/equipmentLists';
import {
  ABHUMAN_LINEAGES,
  ABHUMAN_LINEAGE_LIST,
  applyAbhumanLineageStats,
  BRUTE_VARIANTS,
  CHAOS_PATRONS,
  CHAOS_PATRON_LIST,
  FIGHTER_VARIANTS,
  getAbhumanLineageCostDelta,
  getAvailableBrutesForHouse,
  getDefaultBruteForHouse,
  getFighterVariantsForHouse,
  OUTCAST_ARCHETYPES,
  OUTCAST_ARCHETYPE_LIST,
  VENATOR_LEGACIES,
} from '../data/expansionContent';
import {
  applyGeneSmithStats,
  buildCreationDiscountBreakdown,
  formatGeneSmithLabel,
} from '../data/geneSmithing';
import { createFighter, createStarterRoster, getDefaultGangName, HOUSE_LIST, HOUSES } from '../data/houses';
import { canRoleEquipWeapon, ROLE_RESTRICTIONS, validateGangComposition } from '../data/rules';
import {
  BIONICS_LIST,
  CAWDOR_FAITH_ACTS,
  ESCHER_CHEMS,
  EXOTIC_BEAST_LIST,
  getWyrdPowersForFighter,
  LEGENDARY_NAME_LIST,
  SQUAT_ANCESTRIES,
  SQUAT_ANCESTRY_LIST,
  WARGEAR_CATALOG,
  WARGEAR_LIST,
  WEAPON_ATTACHMENT_LIST,
} from '../data/wargear';
import {
  ARMOR_CATALOG,
  formatWeaponStrength,
  getWeaponSlots,
  hasWeaponSpace,
  MAX_WEAPON_SLOTS,
  TRADING_POST_WEAPONS,
  WEAPON_CATALOG,
} from '../data/weapons';
import { getDefaultSpyrerRigForRole, getStarterWeaponForRole } from '../game/campaignLogic';
import {
  computeFighterCost,
  computeSavedGangTotalCost,
  createDraftGang,
  deleteSavedGang,
  duplicateSavedGang,
  loadSavedGangs,
  upsertSavedGang,
} from '../game/customGangs';
import {
  AbhumanLineageId,
  BionicId,
  BruteVariantId,
  ChaosPatronId,
  EquipmentSource,
  ExoticBeastId,
  Fighter,
  FighterRole,
  FighterStats,
  FighterVariantId,
  GeneSmithOriginId,
  GeneSmithUpgradeId,
  HouseId,
  LegendaryNameId,
  OutcastArchetypeId,
  SavedGang,
  SquatAncestryId,
  WargearId,
  WeaponAttachmentId,
} from '../types/game';
import { DiscountedPrice } from './DiscountedPrice';
import { FighterTurntable3D } from './FighterTurntable3D';
import { GeneSmithEditor } from './GeneSmithEditor';
import { HouseCrest } from './HouseCrest';
import { LongPressRule } from './RuleReminderProvider';
import { RulesReferenceModal } from './RulesReferenceModal';
import {
  getArmorReminder,
  getAttachmentReminder,
  getBeastReminder,
  getBionicReminder,
  getHouseRuleReminder,
  getLegendaryNameReminder,
  getSpyrerRigReminder,
  getStatusReminder,
  getWargearReminder,
  getWeaponReminder,
} from '../data/ruleReminders';

interface GangBuilderModalProps {
  onClose: () => void;
  onGangsChanged?: (gangs: SavedGang[]) => void;
  initialGangId?: string;
}

const ROLES: FighterRole[] = [
  'Leader',
  'Champion',
  'Specialist',
  'Ganger',
  'Prospect',
  'Juve',
  'Brute',
];

export function GangBuilderModal({
  onClose,
  onGangsChanged,
  initialGangId,
}: GangBuilderModalProps) {
  const [savedGangs, setSavedGangs] = useState<SavedGang[]>(() => loadSavedGangs());
  const [draft, setDraft] = useState<SavedGang>(() => {
    const existing = loadSavedGangs();
    if (initialGangId) {
      const found = existing.find((g) => g.id === initialGangId);
      if (found) return found;
    }
    return existing[0] || createDraftGang('spyrers', true);
  });
  const [selectedFighterId, setSelectedFighterId] = useState<string>(
    () => draft.fighters[0]?.id || ''
  );
  const [weaponCat, setWeaponCat] = useState<'All' | 'Ranged' | 'Heavy' | 'Pistol' | 'Melee' | 'Grenade'>('All');
  const [weaponSearch, setWeaponSearch] = useState('');
  const [equipSource, setEquipSource] = useState<EquipmentSource>('house_list');
  const [showLocked, setShowLocked] = useState(false);
  const [gearTab, setGearTab] = useState<'wargear' | 'extras' | 'bionics'>('wargear');
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showLegalityDetails, setShowLegalityDetails] = useState(false);
  const [showWyrdPreview, setShowWyrdPreview] = useState(false);

  const house = HOUSES[draft.houseId];
  const isFoundingMode = draft.budgetCredits > 0;
  const creationContext = isFoundingMode ? 'founding' : 'open';
  const totalCost = useMemo(() => computeSavedGangTotalCost(draft), [draft]);
  const overBudget = isFoundingMode && totalCost > draft.budgetCredits;
  const legality = useMemo(
    () => validateGangComposition(draft.houseId, draft.fighters, draft.budgetCredits, totalCost),
    [draft.houseId, draft.fighters, draft.budgetCredits, totalCost]
  );

  const selectedFighter: Fighter | undefined =
    draft.fighters.find((f) => f.id === selectedFighterId) || draft.fighters[0];

  const sourceAccess = useMemo(() => {
    if (!selectedFighter) return { allowed: true };
    return fighterCanAccessMarketSource(selectedFighter, equipSource, creationContext);
  }, [selectedFighter, equipSource, creationContext]);

  const activeSpyrerRigId: SpyrerRigId | null = useMemo(() => {
    if (draft.houseId !== 'spyrers' || !selectedFighter) return null;
    return inferFighterSpyrerRig(selectedFighter);
  }, [draft.houseId, selectedFighter]);

  const houseFighterVariants = useMemo(
    () => getFighterVariantsForHouse(draft.houseId),
    [draft.houseId]
  );

  const availableWeapons = useMemo(() => {
    const q = weaponSearch.trim().toLowerCase();
    return TRADING_POST_WEAPONS.filter((w) => {
      if (weaponCat !== 'All' && w.category !== weaponCat) return false;
      const src = getItemMarketSource(draft.houseId, 'weapon', w.id);
      if (src !== equipSource) return false;
      if (q) {
        const hay = `${w.name} ${w.traits.join(' ')} ${w.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (selectedFighter && !showLocked && equipSource === 'house_list') {
        const equipped = selectedFighter.weapons.includes(w.id);
        if (!equipped) {
          if (!canRoleEquipWeapon(draft.houseId, selectedFighter.role, w).allowed) return false;
          if (draft.houseId === 'spyrers' && activeSpyrerRigId && !selectedFighter.specialMarketAccess && isFoundingMode) {
            const wepRig = getSpyrerRigForWeapon(w.id);
            if (wepRig && wepRig.id !== activeSpyrerRigId) return false;
          }
        }
      }
      return true;
    });
  }, [
    draft.houseId,
    weaponCat,
    weaponSearch,
    equipSource,
    selectedFighter,
    showLocked,
    activeSpyrerRigId,
    isFoundingMode,
  ]);

  const availableArmor = useMemo(() => {
    return Object.values(ARMOR_CATALOG).filter((a) => {
      // Hide legacy generic hunting_rig unless the fighter already wears it
      if (a.id === 'hunting_rig' && selectedFighter?.armorId !== 'hunting_rig') return false;
      const src = getItemMarketSource(draft.houseId, 'armor', a.id);
      if (src === 'restricted') return false;
      if (selectedFighter?.armorId === a.id) return true;
      if (src === 'house_list') return true;
      return selectedFighter
        ? fighterCanAccessMarketSource(selectedFighter, src, creationContext).allowed
        : false;
    });
  }, [draft.houseId, selectedFighter, creationContext]);

  const filteredWargear = useMemo(() => {
    return WARGEAR_LIST.filter((g) => getItemMarketSource(draft.houseId, 'wargear', g.id) === equipSource);
  }, [draft.houseId, equipSource]);

  const filteredAttachments = useMemo(() => {
    return WEAPON_ATTACHMENT_LIST.filter(
      (a) => getItemMarketSource(draft.houseId, 'attachment', a.id) === equipSource
    );
  }, [draft.houseId, equipSource]);

  const filteredBeasts = useMemo(() => {
    return EXOTIC_BEAST_LIST.filter(
      (b) => getItemMarketSource(draft.houseId, 'beast', b.id) === equipSource
    );
  }, [draft.houseId, equipSource]);

  const filteredBionics = useMemo(() => {
    return BIONICS_LIST.filter(
      (b) => getItemMarketSource(draft.houseId, 'bionic', b.id) === equipSource
    );
  }, [draft.houseId, equipSource]);

  const selectSavedGang = (gang: SavedGang) => {
    setDraft(gang);
    setSelectedFighterId(gang.fighters[0]?.id || '');
    setEquipSource('house_list');
    setSaveFeedback(null);
  };

  const handleStartNew = (houseId: HouseId = 'escher') => {
    const next = createDraftGang(houseId, true);
    setDraft(next);
    setSelectedFighterId(next.fighters[0]?.id || '');
    setEquipSource('house_list');
    setSaveFeedback(null);
  };

  const handleChangeHouse = (houseId: HouseId) => {
    const nextRoster = createStarterRoster(houseId);
    setDraft((prev) => ({
      ...prev,
      houseId,
      name: `${getDefaultGangName(houseId)} Custom`,
      fighters: nextRoster,
      squatAncestry: houseId === 'squats' ? prev.squatAncestry || 'vartijan' : undefined,
      chaosPatron: houseId === 'chaos_helot' ? prev.chaosPatron || 'khorne' : undefined,
      venatorLegacy: houseId === 'venators' ? prev.venatorLegacy || 'orlock' : undefined,
    }));
    setSelectedFighterId(nextRoster[0]?.id || '');
    setEquipSource('house_list');
    setShowWyrdPreview(false);
  };

  const handleAddFighter = (role: FighterRole) => {
    if (draft.fighters.length >= 10) return;
    let nextFighter: Fighter;
    if (draft.houseId === 'spyrers' && role !== 'Brute') {
      const rig = SPYRER_RIG_SETS[getDefaultSpyrerRigForRole(role)];
      const rigWeapons = [...rig.bundledWeapons, rig.choices[0].weaponId];
      nextFighter = createFighter(draft.houseId, role, rigWeapons, undefined, rig.armorId);
      if (rig.bundledWargear.length > 0) {
        nextFighter.wargear = [...rig.bundledWargear];
      }
      nextFighter.cost = computeFighterCost(nextFighter, HOUSES.spyrers.roleCosts[role]);
    } else if (role === 'Brute') {
      const defBruteId = getDefaultBruteForHouse(draft.houseId);
      const bDef = BRUTE_VARIANTS[defBruteId];
      nextFighter = createFighter(
        draft.houseId,
        'Brute',
        [...bDef.defaultWeapons],
        undefined,
        bDef.defaultArmor,
        draft.houseId === 'venators' ? 'ogryn' : undefined,
        defBruteId
      );
      nextFighter.cost = computeFighterCost(nextFighter, bDef.cost);
    } else {
      const starterWeapon = getStarterWeaponForRole(draft.houseId, role);
      const secondary =
        starterWeapon === 'fighting_knife'
          ? 'stub_gun'
          : 'fighting_knife';
      const weapons = starterWeapon === secondary ? [starterWeapon] : [starterWeapon, secondary];
      nextFighter = createFighter(draft.houseId, role, weapons);
    }
    setDraft((prev) => ({
      ...prev,
      fighters: [...prev.fighters, nextFighter],
    }));
    setSelectedFighterId(nextFighter.id);
    setEquipSource('house_list');
  };

  const handleAddVariantFighter = (variantId: FighterVariantId) => {
    if (draft.fighters.length >= 10) return;
    const variant = FIGHTER_VARIANTS[variantId];
    if (!variant) return;
    const nextFighter = createFighter(
      draft.houseId,
      variant.role,
      [...variant.defaultWeapons],
      undefined,
      variant.defaultArmor,
      undefined,
      undefined,
      undefined,
      variantId
    );
    nextFighter.cost = computeFighterCost(nextFighter, variant.cost);
    setDraft((prev) => ({
      ...prev,
      fighters: [...prev.fighters, nextFighter],
    }));
    setSelectedFighterId(nextFighter.id);
    setEquipSource('house_list');
  };

  const handleRemoveFighter = (fighterId: string) => {
    setDraft((prev) => {
      const remaining = prev.fighters.filter((f) => f.id !== fighterId);
      if (selectedFighterId === fighterId) {
        setSelectedFighterId(remaining[0]?.id || '');
      }
      return { ...prev, fighters: remaining };
    });
  };

  const updateFighter = (fighterId: string, updater: (f: Fighter) => Fighter) => {
    setDraft((prev) => ({
      ...prev,
      fighters: prev.fighters.map((f) => {
        if (f.id !== fighterId) return f;
        const next = updater(f);
        return {
          ...next,
          cost: computeFighterCost(next, HOUSES[prev.houseId].roleCosts[next.role]),
        };
      }),
    }));
  };

  const handleToggleSpecialAccess = () => {
    if (!selectedFighter) return;
    updateFighter(selectedFighter.id, (f) => ({
      ...f,
      specialMarketAccess: !f.specialMarketAccess,
    }));
  };

  const handleChangeAbhumanLineage = (lineage: AbhumanLineageId) => {
    if (!selectedFighter || draft.houseId !== 'venators') return;
    const armor = ARMOR_CATALOG[selectedFighter.armorId] || ARMOR_CATALOG.flak;
    updateFighter(selectedFighter.id, (f) => {
      const hasUndersuit = Boolean(f.wargear?.includes('armored_undersuit'));
      const rawBase = {
        ...house.baseStats[f.role],
        sv: Math.max(2, Math.min(house.baseStats[f.role].sv, armor.save) - (hasUndersuit ? 1 : 0)),
      };
      const nextStats = applyAbhumanLineageStats(rawBase, lineage, f.role);
      return {
        ...f,
        abhumanLineage: lineage,
        stats: nextStats,
      };
    });
  };

  const handleChangeBruteVariant = (variantId: BruteVariantId) => {
    if (!selectedFighter || selectedFighter.role !== 'Brute') return;
    const bDef = BRUTE_VARIANTS[variantId];
    if (!bDef) return;
    updateFighter(selectedFighter.id, (f) => {
      const hasUndersuit = Boolean(f.wargear?.includes('armored_undersuit'));
      const armorSave = ARMOR_CATALOG[bDef.defaultArmor]?.save ?? bDef.stats.sv;
      const nextStats = {
        ...bDef.stats,
        sv: Math.max(2, Math.min(bDef.stats.sv, armorSave) - (hasUndersuit ? 1 : 0)),
      };
      return {
        ...f,
        bruteVariantId: variantId,
        armorId: bDef.defaultArmor,
        weapons: [...bDef.defaultWeapons],
        stats: nextStats,
      };
    });
  };

  const handleChangeOutcastArchetype = (archetype: OutcastArchetypeId) => {
    if (!selectedFighter || draft.houseId !== 'outcasts' || selectedFighter.role !== 'Leader') return;
    updateFighter(selectedFighter.id, (f) => {
      const baseW = house.baseStats.Leader.w;
      return {
        ...f,
        outcastArchetype: archetype,
        stats: {
          ...f.stats,
          w: archetype === 'survivor' ? Math.max(4, baseW + 1) : baseW,
        },
      };
    });
  };

  const handleApplySpyrerRigSet = (rigId: SpyrerRigId, choiceWeaponId: string) => {
    if (!selectedFighter) return;
    const rig = SPYRER_RIG_SETS[rigId];
    const choice = rig.choices.find((c) => c.weaponId === choiceWeaponId) || rig.choices[0];
    const armor = ARMOR_CATALOG[rig.armorId] || ARMOR_CATALOG.orrus_rig;
    const baseRoleSv = house.baseStats[selectedFighter.role].sv;
    updateFighter(selectedFighter.id, (f) => {
      const nonRigWargear = (f.wargear || []).filter(
        (id) => !['assault_shield', 'photo_goggles', 'grapple_launcher'].includes(id)
      );
      const nextGear = Array.from(new Set([...nonRigWargear, ...rig.bundledWargear]));
      const hasUndersuit = nextGear.includes('armored_undersuit');
      const sv = Math.max(2, Math.min(baseRoleSv, armor.save) - (hasUndersuit ? 1 : 0));
      return {
        ...f,
        armorId: rig.armorId,
        weapons: [...rig.bundledWeapons, choice.weaponId],
        wargear: nextGear,
        stats: { ...f.stats, sv },
      };
    });
  };

  const handleToggleWeapon = (weaponId: string) => {
    if (!selectedFighter) return;
    updateFighter(selectedFighter.id, (f) => {
      if (f.weapons.includes(weaponId)) {
        if (f.weapons.length <= 1) return f; // Must keep at least 1 weapon
        // Remove a single copy: a fighter can carry a matched pair
        return { ...f, weapons: f.weapons.filter((_, i) => i !== f.weapons.indexOf(weaponId)) };
      }
      if (hasWeaponSpace(f.weapons, weaponId)) return { ...f, weapons: [...f.weapons, weaponId] };
      // No room: the new weapon goes first and the last ones make way (an Unwieldy weapon needs two spaces)
      const kept = [...f.weapons];
      while (kept.length > 0 && !hasWeaponSpace(kept, weaponId)) kept.pop();
      return { ...f, weapons: [weaponId, ...kept] };
    });
  };

  const handleChangeArmor = (armorId: string) => {
    if (!selectedFighter) return;
    // If switching Spyrer Hunting Rig armor via dropdown, automatically apply that rig's intended gear set!
    if (draft.houseId === 'spyrers') {
      const rig = getSpyrerRigForArmor(armorId);
      if (rig) {
        const existingChoice =
          rig.choices.find((c) => selectedFighter.weapons.includes(c.weaponId))?.weaponId ||
          rig.choices[0].weaponId;
        handleApplySpyrerRigSet(rig.id, existingChoice);
        return;
      }
    }
    const armor = ARMOR_CATALOG[armorId] || ARMOR_CATALOG.flak;
    const baseRoleSv = house.baseStats[selectedFighter.role].sv;
    updateFighter(selectedFighter.id, (f) => {
      const hasUndersuit = Boolean(f.wargear?.includes('armored_undersuit'));
      const sv = Math.max(2, Math.min(baseRoleSv, armor.save) - (hasUndersuit ? 1 : 0));
      return {
        ...f,
        armorId,
        stats: { ...f.stats, sv },
      };
    });
  };

  const handleToggleWargear = (gearId: WargearId) => {
    if (!selectedFighter) return;
    const armor = ARMOR_CATALOG[selectedFighter.armorId] || ARMOR_CATALOG.flak;
    const baseRoleSv = house.baseStats[selectedFighter.role].sv;
    updateFighter(selectedFighter.id, (f) => {
      const current = f.wargear || [];
      const nextGear = current.includes(gearId)
        ? current.filter((id) => id !== gearId)
        : [...current, gearId];
      const hasUndersuit = nextGear.includes('armored_undersuit');
      const sv = Math.max(2, Math.min(baseRoleSv, armor.save) - (hasUndersuit ? 1 : 0));
      return {
        ...f,
        wargear: nextGear,
        stats: { ...f.stats, sv },
      };
    });
  };

  const handleToggleAttachment = (attId: WeaponAttachmentId) => {
    if (!selectedFighter) return;
    updateFighter(selectedFighter.id, (f) => {
      const current = f.attachments || [];
      if (current.includes(attId)) {
        return { ...f, attachments: current.filter((id) => id !== attId) };
      }
      if (current.length >= 2) {
        return { ...f, attachments: [attId, current[0]] };
      }
      return { ...f, attachments: [...current, attId] };
    });
  };

  const handleToggleBeast = (beastId: ExoticBeastId) => {
    if (!selectedFighter) return;
    updateFighter(selectedFighter.id, (f) => ({
      ...f,
      exoticBeast: f.exoticBeast === beastId ? undefined : beastId,
    }));
  };

  const handleToggleBionic = (bionicId: BionicId) => {
    if (!selectedFighter) return;
    updateFighter(selectedFighter.id, (f) => {
      const current = f.bionics || [];
      return {
        ...f,
        bionics: current.includes(bionicId)
          ? current.filter((id) => id !== bionicId)
          : [...current, bionicId],
      };
    });
  };

  const recomputeBaseFighterStats = (f: Fighter): FighterStats => {
    const h = HOUSES[draft.houseId];
    const variantDef = f.fighterVariantId ? FIGHTER_VARIANTS[f.fighterVariantId] : null;
    const bruteDef =
      f.role === 'Brute' && f.bruteVariantId ? BRUTE_VARIANTS[f.bruteVariantId] : null;
    const armor = ARMOR_CATALOG[f.armorId] || ARMOR_CATALOG.flak;
    const hasUndersuit = Boolean(f.wargear?.includes('armored_undersuit'));
    const rawBase = variantDef
      ? { ...variantDef.stats }
      : bruteDef
      ? { ...bruteDef.stats }
      : { ...h.baseStats[f.role] };
    rawBase.sv = Math.max(2, Math.min(rawBase.sv, armor.save) - (hasUndersuit ? 1 : 0));
    const afterLineage =
      draft.houseId === 'venators' && f.abhumanLineage
        ? applyAbhumanLineageStats(rawBase, f.abhumanLineage, f.role)
        : rawBase;
    const afterGene =
      draft.houseId === 'goliath' && f.geneSmith
        ? applyGeneSmithStats(afterLineage, f.geneSmith, f.geneSmithUpgrades)
        : afterLineage;
    if (draft.houseId === 'outcasts' && f.role === 'Leader' && (f.outcastArchetype || 'survivor') === 'survivor') {
      afterGene.w = Math.max(afterGene.w, 4);
    }
    return afterGene;
  };

  const getDisplayBattleStats = (f: Fighter): { stats: FighterStats; boosted: Set<keyof FighterStats> } => {
    const s: FighterStats = { ...f.stats };
    const boosted = new Set<keyof FighterStats>();
    const bionics = f.bionics || [];
    const wargear = f.wargear || [];
    if (bionics.includes('motive_cyber')) {
      s.m += 1;
      boosted.add('m');
    }
    if (bionics.includes('cranial_cyber')) {
      s.cl = Math.max(3, s.cl - 2);
      boosted.add('cl');
    }
    if (bionics.includes('torsonic_cyber')) {
      s.s += 1;
      boosted.add('s');
    }
    if (bionics.includes('bionic_chest')) {
      s.sv = Math.max(2, s.sv - 1);
      boosted.add('sv');
    }
    if (bionics.includes('sub_dermal_armor')) {
      s.sv = Math.max(2, s.sv - 1);
      boosted.add('sv');
    }
    if (bionics.includes('servo_harness')) {
      s.s += 1;
      s.a += 1;
      boosted.add('s');
      boosted.add('a');
    }
    if (f.armorId === 'heavy_carapace') {
      s.m = Math.max(2, s.m - 1);
    }
    if (wargear.includes('frenzon_collar')) {
      s.a += 1;
      boosted.add('a');
    }
    if (f.chemElixir === 'icrotic_slime') {
      s.m += 1;
      s.t += 1;
      boosted.add('m');
      boosted.add('t');
    }
    if (f.exoticBeast === 'sumpkroc') {
      s.w += 1;
      boosted.add('w');
    }
    if (f.exoticBeast === 'phyrr_cat') {
      s.i = Math.max(2, s.i - 1);
      boosted.add('i');
    }
    if (f.legendaryName === 'too_pretty') {
      s.cl = Math.max(3, s.cl - 2);
      boosted.add('cl');
    }
    if (f.legendaryName === 'blade_breaker') {
      s.m = Math.max(2, s.m - 1);
    }
    return { stats: s, boosted };
  };

  const handleChangeGeneSmith = (
    origin: GeneSmithOriginId | undefined,
    upgrades: GeneSmithUpgradeId[]
  ) => {
    if (!selectedFighter || draft.houseId !== 'goliath') return;
    updateFighter(selectedFighter.id, (f) => {
      const nextFighter: Fighter = {
        ...f,
        geneSmith: origin,
        geneSmithUpgrades: origin && upgrades.length > 0 ? [...upgrades] : undefined,
      };
      return {
        ...nextFighter,
        stats: recomputeBaseFighterStats(nextFighter),
      };
    });
  };

  const handleToggleEscherChem = (
    chemId: 'night_night' | 'frenzon_mix' | 'bane_venom' | 'acidic_blood' | 'icrotic_slime'
  ) => {
    if (!selectedFighter || draft.houseId !== 'escher') return;
    updateFighter(selectedFighter.id, (f) => ({
      ...f,
      chemElixir: f.chemElixir === chemId ? undefined : chemId,
    }));
  };

  const handleToggleLegendaryName = (nameId: LegendaryNameId) => {
    if (!selectedFighter) return;
    updateFighter(selectedFighter.id, (f) => ({
      ...f,
      legendaryName: f.legendaryName === nameId ? undefined : nameId,
    }));
  };

  const handleToggleThirdArm = () => {
    if (!selectedFighter) return;
    updateFighter(selectedFighter.id, (f) => ({
      ...f,
      thirdArm: !f.thirdArm,
    }));
  };

  const handleSave = () => {
    if (draft.fighters.length === 0) return;
    const nextList = upsertSavedGang(draft);
    setSavedGangs(nextList);
    onGangsChanged?.(nextList);
    setSaveFeedback('Saved to Custom Gangs');
    window.setTimeout(() => setSaveFeedback(null), 2200);
  };

  const handleDelete = (gangId: string) => {
    const nextList = deleteSavedGang(gangId);
    setSavedGangs(nextList);
    onGangsChanged?.(nextList);
    if (draft.id === gangId) {
      if (nextList.length > 0) {
        selectSavedGang(nextList[0]);
      } else {
        handleStartNew('spyrers');
      }
    }
  };

  const handleDuplicate = (gangId: string) => {
    const nextList = duplicateSavedGang(gangId);
    setSavedGangs(nextList);
    onGangsChanged?.(nextList);
    if (nextList[0]) selectSavedGang(nextList[0]);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 p-0 sm:p-3">
      <div className="w-full max-w-6xl h-[95vh] sm:max-h-[94vh] flex flex-col bg-[#12171d] border border-[#2a3440] sm:rounded-2xl rounded-t-2xl overflow-hidden">
        {/* Compact Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-[#232c36] shrink-0">
          <div className="flex items-baseline gap-3 min-w-0">
            <h2 className="font-display text-lg font-bold text-white whitespace-nowrap">
              Custom Gang Forge
            </h2>
            <span className="hidden sm:inline text-[11px] text-[#94a3b8] truncate">
              {HOUSE_LIST.length} Factions · 7 Book Roles · Live Hierarchy Validation
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setShowRulesModal(true)}
              className="min-h-[36px] px-2.5 rounded-lg bg-[#1c2530] hover:bg-[#263241] border border-[#2c3846] text-xs font-semibold text-[#e6eaee] flex items-center gap-1.5 whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#e89b2d]" />
              <span>Rules</span>
            </button>
            <button
              onClick={onClose}
              aria-label="Close"
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#94a3b8] hover:text-white hover:bg-[#1e2630] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
          {/* Left Column: Saved Custom Gangs Library */}
          <div className="lg:col-span-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#94a3b8]">
                Saved Gangs ({savedGangs.length})
              </span>
              <button
                onClick={() => handleStartNew(draft.houseId)}
                className="min-h-[30px] px-2 rounded-md bg-[#1c2530] hover:bg-[#263241] text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3 h-3" />
                <span>New</span>
              </button>
            </div>

            {savedGangs.length === 0 ? (
              <div className="p-3 rounded-xl bg-[#0e1114] border border-[#232c36] text-[11px] text-[#7c8c9e] leading-snug">
                No saved gangs yet. Customize the roster and tap Save Gang.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-[160px] lg:max-h-[560px] overflow-y-auto pr-0.5">
                {savedGangs.map((g) => {
                  const active = g.id === draft.id;
                  const cost = computeSavedGangTotalCost(g);
                  return (
                    <div
                      key={g.id}
                      className={`p-2 rounded-lg border transition-colors ${
                        active
                          ? 'bg-[#1c2430] border-[#e89b2d]'
                          : 'bg-[#161c24] border-[#252f3b] hover:border-[#3c4a5c]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => selectSavedGang(g)}
                          className="min-w-0 flex-1 text-left flex items-center gap-2"
                        >
                          <HouseCrest houseId={g.houseId} size={24} className="shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="font-display font-bold text-xs text-white truncate leading-tight">
                              {g.name}
                            </div>
                            <div className="text-[10px] font-mono-tabular text-[#8c9baa] truncate">
                              {HOUSES[g.houseId].shortName} · {g.fighters.length}f · {cost}Cr
                            </div>
                          </div>
                        </button>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            onClick={() => handleDuplicate(g.id)}
                            aria-label="Duplicate gang"
                            title="Copy gang"
                            className="p-1.5 rounded text-[#94a3b8] hover:text-white hover:bg-[#24303e]"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => handleDelete(g.id)}
                            aria-label="Delete gang"
                            title="Delete gang"
                            className="p-1.5 rounded text-[#f87171] hover:bg-[#2a1719]"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Active Gang Editor */}
          <div className="lg:col-span-9 space-y-3">
            {/* Compact Gang Identity, Budget & 1-Row Legality Bar */}
            <div className="p-3 rounded-xl bg-[#161c24] border border-[#252f3b] space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                <div className="sm:col-span-5">
                  <label className="block text-[10px] font-medium text-[#94a3b8] mb-0.5">
                    Custom Gang Name
                  </label>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                    maxLength={32}
                    className="w-full h-9 px-2.5 rounded-lg bg-[#0e1114] border border-[#2a3440] text-xs text-white focus:outline-none focus:border-[#e89b2d]"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-[10px] font-medium text-[#94a3b8] mb-0.5">
                    House / Faction (All {HOUSE_LIST.length})
                  </label>
                  <select
                    value={draft.houseId}
                    onChange={(e) => handleChangeHouse(e.target.value as HouseId)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[#0e1114] border border-[#2a3440] text-xs text-white focus:outline-none focus:border-[#e89b2d]"
                  >
                    {HOUSE_LIST.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[10px] font-medium text-[#94a3b8] mb-0.5">
                    Budget Mode
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#0e1114] border border-[#252f3b]">
                    <button
                      onClick={() => setDraft((prev) => ({ ...prev, budgetCredits: 1000 }))}
                      className={`h-8 rounded text-[11px] font-semibold transition-colors ${
                        draft.budgetCredits === 1000
                          ? 'bg-[#222c38] text-white'
                          : 'text-[#8c9baa] hover:text-white'
                      }`}
                    >
                      1000 Cr
                    </button>
                    <button
                      onClick={() => setDraft((prev) => ({ ...prev, budgetCredits: 0 }))}
                      className={`h-8 rounded text-[11px] font-semibold transition-colors ${
                        draft.budgetCredits === 0
                          ? 'bg-[#222c38] text-white'
                          : 'text-[#8c9baa] hover:text-white'
                      }`}
                    >
                      Open
                    </button>
                  </div>
                </div>
              </div>

              {/* 1-Row Combined House Rule + Cost + Collapsible Legality Summary */}
              <div className="pt-2 border-t border-[#232c36] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2 min-w-0">
                  <HouseCrest houseId={draft.houseId} size={20} className="shrink-0" />
                  <LongPressRule
                    reminder={getHouseRuleReminder(draft.houseId)}
                    className="text-[#cbd5e1] truncate underline decoration-dotted decoration-[#475569] cursor-help"
                  >
                    {house.houseRuleName}
                  </LongPressRule>
                  <span className="text-[#475569]">·</span>
                  <span className="flex items-center gap-1 font-semibold">
                    {legality.isBookLegal ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#4ade80] shrink-0" />
                        <span className="text-[#4ade80]">Book-Legal</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
                        <span className="text-[#fbbf24]">
                          {legality.checks.filter((c) => !c.passed).length} Rule Alert(s)
                        </span>
                      </>
                    )}
                  </span>
                  <button
                    onClick={() => setShowLegalityDetails((v) => !v)}
                    className="px-1.5 py-0.5 rounded bg-[#0e1114] border border-[#2a3440] text-[10px] font-semibold text-[#94a3b8] hover:text-white whitespace-nowrap"
                  >
                    {showLegalityDetails ? 'Hide Checks' : 'Checks'}
                  </button>
                </div>

                <div className="font-mono-tabular font-bold flex items-center gap-2.5 shrink-0">
                  <span className="text-[#8c9baa] font-normal">
                    Gangers {legality.gangerCount} · Others {legality.otherCount} · Brt {legality.bruteCount}
                  </span>
                  <span>
                    <span className={overBudget ? 'text-[#f87171]' : 'text-[#e89b2d]'}>
                      {totalCost} Cr
                    </span>
                    {draft.budgetCredits > 0 && (
                      <span className="text-[#7c8c9e]">/{draft.budgetCredits}</span>
                    )}
                  </span>
                  <span className="text-[#cbd5e1]">{draft.fighters.length}/10</span>
                </div>
              </div>

              {showLegalityDetails && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 pt-1">
                  {legality.checks.map((c) => (
                    <div
                      key={c.id}
                      className={`px-2 py-1 rounded-md border text-[10px] flex items-start gap-1.5 ${
                        c.passed
                          ? 'bg-[#0e1114] border-[#1f2936] text-[#94a3b8]'
                          : c.severity === 'error'
                          ? 'bg-[#241417] border-[#7f1d1d] text-[#fca5a5]'
                          : 'bg-[#221b11] border-[#78350f] text-[#fcd34d]'
                      }`}
                    >
                      {c.passed ? (
                        <CheckCircle2 className="w-3 h-3 text-[#4ade80] shrink-0 mt-0.5" />
                      ) : c.severity === 'error' ? (
                        <XCircle className="w-3 h-3 text-[#f87171] shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-3 h-3 text-[#fbbf24] shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <span className="font-semibold text-white/90">{c.label}: </span>
                        <span className="opacity-85">{c.detail}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Gang-Level Faction Doctrine Bar (Squat Charter, Chaos Patron, Venator Legacy, House Summaries) */}
              {draft.houseId === 'squats' && (
                <div className="pt-2 border-t border-[#232c36] space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-[#fbbf24]">Ironhead Charter Ancestry</span>
                    <span className="text-[10px] text-[#94a3b8] truncate">
                      {SQUAT_ANCESTRIES[draft.squatAncestry || 'vartijan'].summary}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {SQUAT_ANCESTRY_LIST.map((anc) => {
                      const active = (draft.squatAncestry || 'vartijan') === anc.id;
                      return (
                        <button
                          key={anc.id}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              squatAncestry: anc.id as SquatAncestryId,
                            }))
                          }
                          className={`min-h-[34px] px-2 py-1 rounded-lg border text-left transition-colors ${
                            active
                              ? 'bg-[#2a2110] border-[#f59e0b] text-white'
                              : 'bg-[#0e1114] border-[#232c36] text-[#94a3b8] hover:text-white'
                          }`}
                        >
                          <div className="text-[11px] font-semibold truncate">{anc.name}</div>
                          <div className="text-[9px] text-[#94a3b8] truncate">{anc.summary}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {draft.houseId === 'chaos_helot' && (
                <div className="pt-2 border-t border-[#232c36] space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-[#f87171]">Chaos Cult Patron Deity</span>
                    <span className="text-[10px] text-[#94a3b8] truncate">
                      {CHAOS_PATRONS[draft.chaosPatron || 'khorne'].boonDesc}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {CHAOS_PATRON_LIST.map((pat) => {
                      const active = (draft.chaosPatron || 'khorne') === pat.id;
                      return (
                        <button
                          key={pat.id}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              chaosPatron: pat.id as ChaosPatronId,
                            }))
                          }
                          className={`min-h-[34px] px-2 py-1 rounded-lg border text-left transition-colors ${
                            active
                              ? 'bg-[#2a151b] border-[#ef4444] text-white'
                              : 'bg-[#0e1114] border-[#232c36] text-[#94a3b8] hover:text-white'
                          }`}
                        >
                          <div className="text-[11px] font-semibold truncate">{pat.name}</div>
                          <div className="text-[9px] text-[#94a3b8] truncate">{pat.boonTitle}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {draft.houseId === 'venators' && (
                <div className="pt-2 border-t border-[#232c36] space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-[#fbbf24]">Venator House Legacy</span>
                    <span className="text-[10px] text-[#94a3b8] truncate">
                      {
                        (
                          VENATOR_LEGACIES.find((l) => l.houseId === (draft.venatorLegacy || 'orlock')) ||
                          VENATOR_LEGACIES[0]
                        ).bonusDesc
                      }
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {VENATOR_LEGACIES.map((leg) => {
                      const active = (draft.venatorLegacy || 'orlock') === leg.houseId;
                      return (
                        <button
                          key={leg.houseId}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              venatorLegacy: leg.houseId,
                            }))
                          }
                          className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#2a2110] border-[#e89b2d] text-[#fde68a]'
                              : 'bg-[#0e1114] border-[#232c36] text-[#94a3b8] hover:text-white'
                          }`}
                        >
                          {HOUSES[leg.houseId].shortName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {(draft.houseId === 'cawdor' ||
                draft.houseId === 'enforcers' ||
                draft.houseId === 'corpsegrinder' ||
                draft.houseId === 'nomads') && (
                <div className="pt-2 border-t border-[#232c36] text-[10px] text-[#94a3b8] leading-snug">
                  {draft.houseId === 'cawdor' && (
                    <>
                      <span className="text-[#fbbf24] font-semibold">Path of Faith: </span>
                      Generates Faith Dice each round in battle to invoke{' '}
                      {Object.values(CAWDOR_FAITH_ACTS)
                        .map((a) => `${a.name} (${a.faithCost}F)`)
                        .join(' · ')}
                      .
                    </>
                  )}
                  {draft.houseId === 'enforcers' && (
                    <>
                      <span className="text-[#7dd3fc] font-semibold">Precinct Discipline: </span>
                      Enforcer Carapace & Subjugator Riot Shields hold choke points; Concussion and Photon Flash suppress rival activations.
                    </>
                  )}
                  {draft.houseId === 'corpsegrinder' && (
                    <>
                      <span className="text-[#f87171] font-semibold">Cult Masks & Blood Feast: </span>
                      Butchers & Cutters force Willpower checks to target in close quarters and harvest Meat in Campaigns for +1 S / +1 A Blood Feasts.
                    </>
                  )}
                  {draft.houseId === 'nomads' && (
                    <>
                      <span className="text-[#d9b382] font-semibold">Ash Wastes Nomads: </span>
                      Sky Mantle conceals fighters in cover beyond 12"; Stormcaller psykers summon blinding Ash Storms that Nomads see through unhindered.
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Roster & Fighter Editor Split */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
              {/* Roster Column */}
              <div className="md:col-span-5 space-y-2">
                {/* Quick Add Role Buttons (All 7 Book Roles) */}
                <div className="flex flex-wrap gap-1">
                  {ROLES.map((role) => (
                    <button
                      key={role}
                      disabled={draft.fighters.length >= 10}
                      onClick={() => handleAddFighter(role)}
                      title={`${house.roleTitles[role]} — ${ROLE_RESTRICTIONS[role].summary}`}
                      className="min-h-[30px] px-2 rounded-md bg-[#1c2530] hover:bg-[#263241] disabled:opacity-35 text-white text-[11px] font-medium flex items-center gap-1 whitespace-nowrap"
                    >
                      <UserPlus className="w-3 h-3 text-[#e89b2d]" />
                      <span>{role}</span>
                      <span className="text-[10px] font-mono-tabular text-[#8c9baa]">
                        {house.roleCosts[role]}
                      </span>
                    </button>
                  ))}
                </div>

                {/* House Specialist Fighter Variant Quick-Add Buttons */}
                {houseFighterVariants.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {houseFighterVariants.map((v) => (
                      <button
                        key={v.id}
                        disabled={draft.fighters.length >= 10}
                        onClick={() => handleAddVariantFighter(v.id)}
                        title={`${v.name} (${v.role} Variant) — ${v.summary}`}
                        className="min-h-[28px] px-2 rounded-md bg-[#221833] hover:bg-[#32224a] border border-[#6b21a8]/70 disabled:opacity-35 text-[#e9d5ff] text-[10px] font-semibold flex items-center gap-1 whitespace-nowrap"
                      >
                        <UserPlus className="w-3 h-3 text-[#c084fc]" />
                        <span>{v.shortName}</span>
                        <span className="font-mono-tabular text-[#d8b4fe]/80">{v.cost}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Fighter List */}
                <div className="divide-y divide-[#232c36] rounded-xl bg-[#161c24] border border-[#252f3b] overflow-hidden max-h-[340px] overflow-y-auto">
                  {draft.fighters.length === 0 ? (
                    <div className="p-3 text-xs text-[#7c8c9e]">
                      Tap a role above to recruit fighters.
                    </div>
                  ) : (
                    draft.fighters.map((f) => {
                      const active = f.id === selectedFighter?.id;
                      return (
                        <div
                          key={f.id}
                          className={`px-3 py-1.5 flex items-center justify-between gap-2 ${
                            active ? 'bg-[#1f2936]' : 'hover:bg-[#1a222c]'
                          }`}
                        >
                          <button
                            onClick={() => setSelectedFighterId(f.id)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="font-display text-xs font-bold text-white truncate">
                              {f.name}
                            </div>
                            <div className="text-[10px] text-[#8c9baa] truncate">
                              {f.role === 'Brute' && f.bruteVariantId && BRUTE_VARIANTS[f.bruteVariantId]
                                ? `${BRUTE_VARIANTS[f.bruteVariantId].shortName} · `
                                : f.fighterVariantId && FIGHTER_VARIANTS[f.fighterVariantId]
                                ? `${FIGHTER_VARIANTS[f.fighterVariantId].shortName} · `
                                : f.houseId === 'outcasts' && f.role === 'Leader' && f.outcastArchetype
                                ? `${OUTCAST_ARCHETYPES[f.outcastArchetype].shortLabel} · `
                                : f.abhumanLineage && f.abhumanLineage !== 'human'
                                ? `${ABHUMAN_LINEAGES[f.abhumanLineage].shortLabel} · `
                                : ''}
                              {f.geneSmith ? `${formatGeneSmithLabel(f.geneSmith, f.geneSmithUpgrades)} · ` : ''}
                              {f.chemElixir
                                ? `${ESCHER_CHEMS.find((c) => c.id === f.chemElixir)?.name || f.chemElixir} · `
                                : ''}
                              {house.roleTitles[f.role]} ·{' '}
                              {f.weapons
                                .map((w) => WEAPON_CATALOG[w]?.name)
                                .filter(Boolean)
                                .join(', ')}
                            </div>
                          </button>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <DiscountedPrice
                              breakdown={buildCreationDiscountBreakdown(f, f.cost)}
                              size="xs"
                            />
                            <button
                              onClick={() => handleRemoveFighter(f.id)}
                              aria-label={`Remove ${f.name}`}
                              className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-md text-[#94a3b8] hover:text-[#f87171] hover:bg-[#2a1719]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Fighter Loadout Inspector */}
              <div className="md:col-span-7">
                {selectedFighter ? (
                  <div className="p-3 rounded-xl bg-[#161c24] border border-[#252f3b] space-y-2.5">
                    <FighterTurntable3D fighter={selectedFighter} houseId={draft.houseId} />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] text-[#8c9baa] mb-0.5">
                          Fighter Name
                        </label>
                        <input
                          type="text"
                          value={selectedFighter.name}
                          onChange={(e) =>
                            updateFighter(selectedFighter.id, (f) => ({
                              ...f,
                              name: e.target.value,
                            }))
                          }
                          maxLength={28}
                          className="w-full h-9 px-2.5 rounded-lg bg-[#0e1114] border border-[#2a3440] text-xs text-white focus:outline-none focus:border-[#e89b2d]"
                        />
                      </div>
                      <div>
                        <LongPressRule
                          reminder={getArmorReminder(selectedFighter.armorId)}
                          className="block text-[10px] text-[#8c9baa] mb-0.5 underline decoration-dotted decoration-[#475569] cursor-help"
                        >
                          Armor ({ARMOR_CATALOG[selectedFighter.armorId]?.save <= 6 ? `${ARMOR_CATALOG[selectedFighter.armorId].save}+ Save` : 'None'}) · hold for rules
                        </LongPressRule>
                        <select
                          value={selectedFighter.armorId}
                          onChange={(e) => handleChangeArmor(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-lg bg-[#0e1114] border border-[#2a3440] text-xs text-white focus:outline-none focus:border-[#e89b2d]"
                        >
                          {availableArmor.map((a) => {
                            const src = getItemMarketSource(draft.houseId, 'armor', a.id);
                            const tag =
                              src === 'trading_post'
                                ? ' · TP'
                                : src === 'black_market'
                                ? ' · BM'
                                : '';
                            return (
                              <option key={a.id} value={a.id}>
                                {a.name} ({a.save <= 6 ? `${a.save}+` : 'None'} · {a.cost} Cr{tag})
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    </div>

                    {/* Venator Per-Fighter Abhuman Lineage Selector */}
                    {draft.houseId === 'venators' && (
                      <div className="p-2 rounded-lg bg-[#0e1114] border border-[#232c36] space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] text-[#8c9baa] font-medium">
                            Abhuman Lineage
                          </span>
                          <span className="text-[10px] text-[#e89b2d] font-medium truncate">
                            {ABHUMAN_LINEAGES[selectedFighter.abhumanLineage || 'human'].traitName}
                          </span>
                        </div>
                        <div className="grid grid-cols-5 gap-1">
                          {ABHUMAN_LINEAGE_LIST.map((lin) => {
                            const currentLin = selectedFighter.abhumanLineage || 'human';
                            const active = currentLin === lin.id;
                            const delta = getAbhumanLineageCostDelta(lin.id, selectedFighter.role);
                            return (
                              <button
                                key={lin.id}
                                type="button"
                                onClick={() => handleChangeAbhumanLineage(lin.id)}
                                title={`${lin.name} (${lin.statSummary}) — ${lin.traitSummary}`}
                                className={`min-h-[34px] px-1.5 py-1 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap flex flex-col items-center justify-center leading-tight ${
                                  active
                                    ? 'bg-[#e89b2d] text-[#0e1114]'
                                    : 'bg-[#161c24] text-[#cbd5e1] hover:bg-[#1f2936]'
                                }`}
                              >
                                <span>{lin.shortLabel}</span>
                                <span
                                  className={`font-mono-tabular text-[9px] ${
                                    active ? 'text-[#0e1114]/80' : 'text-[#8c9baa]'
                                  }`}
                                >
                                  {delta === 0 ? 'Base' : delta > 0 ? `+${delta}Cr` : `${delta}Cr`}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        <p className="text-[10px] text-[#94a3b8] leading-snug">
                          {ABHUMAN_LINEAGES[selectedFighter.abhumanLineage || 'human'].traitSummary}{' '}
                          <span className="text-[#64748b]">·</span>{' '}
                          <span className="text-[#cbd5e1]">
                            {ABHUMAN_LINEAGES[selectedFighter.abhumanLineage || 'human'].statSummary}
                          </span>
                        </p>
                      </div>
                    )}

                    {/* Iconic Brute Variant Picker (House-Exclusive + Universal Ambot & Servitor Ogryn) */}
                    {selectedFighter.role === 'Brute' && (() => {
                      const availBrutes = getAvailableBrutesForHouse(draft.houseId);
                      const activeBruteId =
                        selectedFighter.bruteVariantId || getDefaultBruteForHouse(draft.houseId);
                      const activeBrute = BRUTE_VARIANTS[activeBruteId];
                      return (
                        <div className="p-2 rounded-lg bg-[#0e1114] border border-[#232c36] space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] text-[#8c9baa] font-medium">
                              Iconic Brute Model
                            </span>
                            <span className="text-[10px] text-[#e89b2d] font-medium truncate">
                              {activeBrute.passiveName}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
                            {availBrutes.map((b) => {
                              const isSel = activeBruteId === b.id;
                              return (
                                <button
                                  key={b.id}
                                  type="button"
                                  onClick={() => handleChangeBruteVariant(b.id)}
                                  className={`min-h-[36px] px-2 py-1 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap flex flex-col items-center justify-center leading-tight ${
                                    isSel
                                      ? 'bg-[#e89b2d] text-[#0e1114]'
                                      : 'bg-[#161c24] text-[#cbd5e1] hover:bg-[#1f2936]'
                                  }`}
                                >
                                  <span className="truncate max-w-full">{b.shortName}</span>
                                  <span
                                    className={`font-mono-tabular text-[9px] ${
                                      isSel ? 'text-[#0e1114]/80' : 'text-[#8c9baa]'
                                    }`}
                                  >
                                    {b.houseExclusive ? 'House' : 'Universal'} · {b.cost}Cr
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                          <p className="text-[10px] text-[#94a3b8] leading-snug">
                            {activeBrute.passiveDesc}
                          </p>
                        </div>
                      );
                    })()}

                    {/* Underhive Outcasts Elevated Leader Archetype Picker */}
                    {draft.houseId === 'outcasts' && selectedFighter.role === 'Leader' && (() => {
                      const activeArch = selectedFighter.outcastArchetype || 'survivor';
                      const archDef = OUTCAST_ARCHETYPES[activeArch];
                      return (
                        <div className="p-2 rounded-lg bg-[#0e1114] border border-[#232c36] space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] text-[#8c9baa] font-medium">
                              Elevated Leader Archetype
                            </span>
                            <span className="text-[10px] text-[#e89b2d] font-medium truncate">
                              {archDef.traitName}
                            </span>
                          </div>
                          <div className="grid grid-cols-4 gap-1">
                            {OUTCAST_ARCHETYPE_LIST.map((a) => {
                              const isSel = activeArch === a.id;
                              return (
                                <button
                                  key={a.id}
                                  type="button"
                                  onClick={() => handleChangeOutcastArchetype(a.id)}
                                  className={`min-h-[34px] px-1.5 py-1 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap flex flex-col items-center justify-center leading-tight ${
                                    isSel
                                      ? 'bg-[#e89b2d] text-[#0e1114]'
                                      : 'bg-[#161c24] text-[#cbd5e1] hover:bg-[#1f2936]'
                                  }`}
                                >
                                  <span>{a.shortLabel}</span>
                                </button>
                              );
                            })}
                          </div>
                          <p className="text-[10px] text-[#94a3b8] leading-snug">
                            {archDef.battleEffect}
                          </p>
                        </div>
                      );
                    })()}

                    {/* Goliath Gene-Smithing Editor (Vatborn, Natborn, Unborn + Upgrades) */}
                    {draft.houseId === 'goliath' && (
                      <GeneSmithEditor
                        mode="forge"
                        origin={selectedFighter.geneSmith}
                        upgrades={selectedFighter.geneSmithUpgrades || []}
                        onChange={handleChangeGeneSmith}
                        compact
                      />
                    )}

                    {/* Escher Chem-Alchemy Elixir Picker */}
                    {draft.houseId === 'escher' && (
                      <div className="p-2.5 rounded-xl bg-[#11161d] border border-[#d946ef]/30 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[#f0abfc]">
                            Escher Chem-Alchemy Elixir
                          </span>
                          <span className="text-[10px] text-[#94a3b8]">
                            {selectedFighter.chemElixir
                              ? ESCHER_CHEMS.find((c) => c.id === selectedFighter.chemElixir)?.name
                              : 'None brewed'}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {ESCHER_CHEMS.map((chem) => {
                            const active = selectedFighter.chemElixir === chem.id;
                            return (
                              <button
                                key={chem.id}
                                type="button"
                                onClick={() => handleToggleEscherChem(chem.id)}
                                className={`min-h-[38px] px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                                  active
                                    ? 'bg-[#2c1233] border-[#d946ef] text-white'
                                    : 'bg-[#0e1114] border-[#232c36] text-[#cbd5e1] hover:border-[#4b2b55]'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="font-semibold truncate">
                                    {active ? '✓ ' : ''}
                                    {chem.name}
                                  </span>
                                  <span className="font-mono-tabular text-[#e89b2d] shrink-0">
                                    +{chem.cost} Cr
                                  </span>
                                </div>
                                <div className="text-[10px] text-[#94a3b8] truncate">
                                  {chem.effect}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Orlock Legendary Names (Leader & Champion) */}
                    {draft.houseId === 'orlock' &&
                      (selectedFighter.role === 'Leader' || selectedFighter.role === 'Champion') && (
                        <div className="p-2.5 rounded-xl bg-[#11161d] border border-[#f59e0b]/30 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-[#fde68a]">
                              Orlock Legendary Name
                            </span>
                            <span className="text-[10px] text-[#94a3b8]">
                              1 per Leader or Champion
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {LEGENDARY_NAME_LIST.map((ln) => {
                              const owned = selectedFighter.legendaryName === ln.id;
                              return (
                                <LongPressRule key={ln.id} reminder={getLegendaryNameReminder(ln.id)}>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleLegendaryName(ln.id)}
                                    className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                      owned
                                        ? 'bg-[#2b2010] border-[#f59e0b] text-[#fde68a]'
                                        : 'bg-[#0e1114] border-[#232c36] text-[#cbd5e1] hover:border-[#475569]'
                                    }`}
                                  >
                                    {owned ? '✓ ' : '+ '}
                                    "{ln.name}" ({ln.cost} Cr)
                                  </button>
                                </LongPressRule>
                              );
                            })}
                          </div>
                        </div>
                      )}

                    {/* Genestealer Cult Extra Third Arm Mutation */}
                    {draft.houseId === 'genestealer' && (
                      <div className="p-2.5 rounded-xl bg-[#11161d] border border-[#a855f7]/35 flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-[#e9d5ff]">
                            Genestealer Mutation: Extra Third Arm
                          </div>
                          <div className="text-[10px] text-[#94a3b8]">
                            +1 Melee Attack & ignores Unwieldy 2-AP heavy weapon restriction.
                          </div>
                        </div>
                        <LongPressRule reminder={getStatusReminder('third_arm')}>
                          <button
                            type="button"
                            onClick={handleToggleThirdArm}
                            className={`h-8 px-3 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap ${
                              selectedFighter.thirdArm
                                ? 'bg-[#2b1538] border-[#a855f7] text-[#e9d5ff]'
                                : 'bg-[#0e1114] border-[#232c36] text-[#cbd5e1] hover:border-[#7e22ce]'
                            }`}
                          >
                            {selectedFighter.thirdArm ? '✓ Mutated (+20 Cr)' : '+ Add Third Arm (20 Cr)'}
                          </button>
                        </LongPressRule>
                      </div>
                    )}

                    {/* Collapsible Wyrd / Psychoterica Powers Preview for Psyker-Capable Fighters */}
                    {(() => {
                      const wyrdPowers = getWyrdPowersForFighter(
                        selectedFighter.houseId,
                        selectedFighter.role,
                        {
                          fighterVariantId: selectedFighter.fighterVariantId,
                          outcastArchetype: selectedFighter.outcastArchetype,
                        }
                      );
                      if (wyrdPowers.length === 0) return null;
                      return (
                        <div className="rounded-xl bg-[#101420] border border-[#6366f1]/30 px-2.5 py-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-[#a5b4fc]">
                              Wyrd / Psychoterica Powers ({wyrdPowers.length} available in battle)
                            </span>
                            <button
                              type="button"
                              onClick={() => setShowWyrdPreview((v) => !v)}
                              className="h-7 px-2 rounded bg-[#182034] border border-[#4f46e5]/40 text-[10px] font-semibold text-[#c7d2fe] hover:text-white whitespace-nowrap"
                            >
                              {showWyrdPreview ? 'Hide Powers' : 'Inspect Powers'}
                            </button>
                          </div>
                          {showWyrdPreview && (
                            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {wyrdPowers.map((p) => (
                                <div
                                  key={p.id}
                                  className="px-2 py-1.5 rounded-lg bg-[#0c1018] border border-[#232c3d] text-[10px]"
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="font-semibold text-white">{p.name}</span>
                                    <span className="text-[9px] text-[#818cf8] uppercase">
                                      {p.discipline}
                                    </span>
                                  </div>
                                  <p className="text-[#94a3b8] leading-snug mt-0.5">{p.summary}</p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Compact Statline + Live Cyberteknika/Gear Preview + Role Restriction Summary */}
                    {(() => {
                      const { stats: effStats, boosted } = getDisplayBattleStats(selectedFighter);
                      const fighterDiscount = buildCreationDiscountBreakdown(
                        selectedFighter,
                        selectedFighter.cost
                      );
                      return (
                        <div className="text-[11px] font-mono-tabular text-[#cbd5e1] py-1.5 px-2.5 rounded-lg bg-[#0e1114] border border-[#232c36] flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                          <span className="text-white font-semibold">
                            {selectedFighter.role === 'Brute' && selectedFighter.bruteVariantId && BRUTE_VARIANTS[selectedFighter.bruteVariantId]
                              ? `${BRUTE_VARIANTS[selectedFighter.bruteVariantId].name}`
                              : selectedFighter.fighterVariantId && FIGHTER_VARIANTS[selectedFighter.fighterVariantId]
                              ? `${FIGHTER_VARIANTS[selectedFighter.fighterVariantId].name}`
                              : (
                                <>
                                  {selectedFighter.abhumanLineage && selectedFighter.abhumanLineage !== 'human'
                                    ? `${ABHUMAN_LINEAGES[selectedFighter.abhumanLineage].shortLabel} · `
                                    : ''}
                                  {selectedFighter.houseId === 'outcasts' && selectedFighter.role === 'Leader' && selectedFighter.outcastArchetype
                                    ? `${OUTCAST_ARCHETYPES[selectedFighter.outcastArchetype].shortLabel} · `
                                    : ''}
                                  {house.roleTitles[selectedFighter.role]}
                                </>
                              )}
                          </span>
                          <span className="text-[#475569]">·</span>
                          <span className={boosted.has('m') ? 'text-[#67e8f9] font-bold' : ''}>
                            M{effStats.m * 2}"
                          </span>
                          <span className={boosted.has('ws') ? 'text-[#67e8f9] font-bold' : ''}>
                            WS{effStats.ws}+
                          </span>
                          <span className={boosted.has('bs') ? 'text-[#67e8f9] font-bold' : ''}>
                            BS{effStats.bs}+
                          </span>
                          <span className={boosted.has('s') ? 'text-[#67e8f9] font-bold' : ''}>
                            S{effStats.s}
                          </span>
                          <span className={boosted.has('t') ? 'text-[#67e8f9] font-bold' : ''}>
                            T{effStats.t}
                          </span>
                          <span className={boosted.has('w') ? 'text-[#67e8f9] font-bold' : ''}>
                            W{effStats.w}
                          </span>
                          <span className={boosted.has('i') ? 'text-[#67e8f9] font-bold' : ''}>
                            I{effStats.i}+
                          </span>
                          <span className={boosted.has('a') ? 'text-[#67e8f9] font-bold' : ''}>
                            A{effStats.a}
                          </span>
                          <span className={boosted.has('cl') ? 'text-[#67e8f9] font-bold' : ''}>
                            Cl{effStats.cl}+
                          </span>
                          <span className={boosted.has('sv') ? 'text-[#67e8f9] font-bold' : ''}>
                            Sv{effStats.sv <= 6 ? `${effStats.sv}+` : '-'}
                          </span>
                          {fighterDiscount.hasDiscount && (
                            <span className="ml-auto">
                              <DiscountedPrice breakdown={fighterDiscount} size="xs" />
                            </span>
                          )}
                          <span className="text-[10px] font-sans text-[#94a3b8] w-full pt-0.5">
                            <span className="text-[#e89b2d] font-medium">
                              {ROLE_RESTRICTIONS[selectedFighter.role].category}:
                            </span>{' '}
                            {ROLE_RESTRICTIONS[selectedFighter.role].summary}
                            {boosted.size > 0 && (
                              <span className="text-[#67e8f9]"> · Cyan stats include active Cyberteknika/gear</span>
                            )}
                          </span>
                        </div>
                      );
                    })()}

                    {/* Equipment Source Switcher (House List vs Trading Post vs Black Market) + Special Access Toggle */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5 p-1.5 rounded-lg bg-[#0e1114] border border-[#232c36]">
                      <div className="flex items-center gap-1">
                        {(['house_list', 'trading_post', 'black_market'] as EquipmentSource[]).map(
                          (src) => {
                            const info = EQUIPMENT_SOURCE_LABELS[src];
                            const acc = fighterCanAccessMarketSource(
                              selectedFighter,
                              src,
                              creationContext
                            );
                            const active = equipSource === src;
                            return (
                              <button
                                key={src}
                                onClick={() => setEquipSource(src)}
                                title={acc.allowed ? info.desc : acc.reason}
                                className={`px-2 py-1 rounded text-[10px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap ${
                                  active
                                    ? src === 'house_list'
                                      ? 'bg-[#22c55e] text-[#0b130e]'
                                      : src === 'trading_post'
                                      ? 'bg-[#38bdf8] text-[#091521]'
                                      : 'bg-[#f43f5e] text-white'
                                    : 'bg-[#161c24] text-[#94a3b8] hover:text-white'
                                }`}
                              >
                                {!acc.allowed && <Lock className="w-2.5 h-2.5 shrink-0" />}
                                <span>
                                  {src === 'house_list' ? `${house.shortName} List` : info.label}
                                </span>
                              </button>
                            );
                          }
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {isFoundingMode && (
                          <button
                            onClick={handleToggleSpecialAccess}
                            title="Grant this fighter Special Access to off-list Trading Post & Black Market gear (e.g., Veteran, Outcast, or House Rule)."
                            className={`px-2 py-1 rounded border text-[10px] font-semibold transition-colors whitespace-nowrap ${
                              selectedFighter.specialMarketAccess
                                ? 'bg-[#172838] border-[#38bdf8] text-[#7dd3fc]'
                                : 'bg-[#161c24] border-[#2a3440] text-[#94a3b8] hover:text-white'
                            }`}
                          >
                            {selectedFighter.specialMarketAccess
                              ? '★ Special Access: On'
                              : 'Special Access: Off'}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Locked Source Notice (Trading Post / Black Market during Founding without Special Access) */}
                    {!sourceAccess.allowed && (
                      <div className="px-2.5 py-2 rounded-lg bg-[#221a10] border border-[#78350f] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#fde68a]">
                        <span className="flex items-center gap-1.5 min-w-0">
                          <Lock className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
                          <span>{sourceAccess.reason}</span>
                        </span>
                        {isFoundingMode && (
                          <button
                            onClick={handleToggleSpecialAccess}
                            className="px-2 py-0.5 rounded bg-[#e89b2d] text-[#0e1114] text-[10px] font-bold whitespace-nowrap shrink-0"
                          >
                            Grant Special Access
                          </button>
                        )}
                      </div>
                    )}

                    {/* SPYRER HUNTING RIG GEAR SETS (Shows Bundled Gear + Choose 1 per Armor Suit) */}
                    {draft.houseId === 'spyrers' && equipSource === 'house_list' && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-white">
                            Spyrer Hunting Rig Sets (Armor + Bundled Gear + Choice)
                          </span>
                          <span className="text-[10px] text-[#94a3b8]">
                            Select a rig choice to equip its intended set
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {SPYRER_RIG_LIST.map((rig) => {
                            const isRigEquipped =
                              selectedFighter.armorId === rig.armorId ||
                              (selectedFighter.armorId === 'hunting_rig' && activeSpyrerRigId === rig.id);
                            return (
                              <div
                                key={rig.id}
                                className={`p-2 rounded-lg border space-y-1.5 transition-colors ${
                                  isRigEquipped
                                    ? 'bg-[#1a222e] border-[#e89b2d]'
                                    : 'bg-[#0e1114] border-[#232c36]'
                                }`}
                              >
                                <LongPressRule
                                  as="div"
                                  reminder={getSpyrerRigReminder(rig.id)}
                                  className="space-y-1.5 cursor-help"
                                >
                                  <div className="flex items-center justify-between gap-1.5">
                                    <div className="min-w-0">
                                      <div className="text-[11px] font-bold text-white truncate flex items-center gap-1.5">
                                        <span
                                          className="w-2 h-2 rounded-full shrink-0"
                                          style={{ backgroundColor: rig.accentColor }}
                                        />
                                        <span className="truncate">{rig.name}</span>
                                      </div>
                                      <div className="text-[10px] text-[#8c9baa]">
                                        {rig.saveLabel} · {rig.roleTag}
                                      </div>
                                    </div>
                                    {isRigEquipped && (
                                      <span className="px-1.5 py-0.5 rounded bg-[#e89b2d]/20 text-[#fbbf24] text-[9px] font-bold uppercase shrink-0">
                                        Worn
                                      </span>
                                    )}
                                  </div>

                                  {/* Bundled together on this armor */}
                                  <div className="text-[10px] text-[#cbd5e1] bg-[#131820] px-2 py-1 rounded border border-[#1f2833]">
                                    <span className="text-[#4ade80] font-semibold">Comes Together: </span>
                                    {rig.bundledWeapons.map((wid) => WEAPON_CATALOG[wid]?.name).filter(Boolean).join(' + ')}
                                    {rig.bundledWeapons.length > 0 && rig.bundledWargear.length > 0 ? ' + ' : ''}
                                    {rig.bundledWargear
                                      .map((gid) =>
                                        gid === 'assault_shield'
                                          ? 'Mirror Shield'
                                          : gid === 'photo_goggles'
                                          ? 'Chameleoline Optics'
                                          : WARGEAR_CATALOG[gid]?.name
                                      )
                                      .filter(Boolean)
                                      .join(' + ')}
                                  </div>
                                </LongPressRule>

                                {/* Choice out of several intended for this armor */}
                                <div className="space-y-1">
                                  <div className="text-[9px] font-semibold uppercase tracking-wide text-[#94a3b8]">
                                    {rig.choicePrompt}
                                  </div>
                                  <div className="grid grid-cols-2 gap-1">
                                    {rig.choices.map((ch) => {
                                      const activeChoice =
                                        isRigEquipped && selectedFighter.weapons.includes(ch.weaponId);
                                      return (
                                        <LongPressRule
                                          key={ch.id}
                                          as="div"
                                          reminder={getWeaponReminder(ch.weaponId)}
                                        >
                                          <button
                                            onClick={() => handleApplySpyrerRigSet(rig.id, ch.weaponId)}
                                            className={`w-full px-1.5 py-1 rounded border text-left transition-colors ${
                                              activeChoice
                                                ? 'bg-[#2a2112] border-[#e89b2d] text-white'
                                                : 'bg-[#141a22] border-[#263140] text-[#cbd5e1] hover:border-[#475569]'
                                            }`}
                                          >
                                            <div className="text-[10px] font-semibold truncate">
                                              {activeChoice ? '✓ ' : ''}{ch.label}
                                            </div>
                                            <div className="text-[9px] text-[#8c9baa] truncate">
                                              {ch.note}
                                            </div>
                                          </button>
                                        </LongPressRule>
                                      );
                                    })}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Compact Tabbed Gear / Sights & Pets / Bionics & House Upgrades */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          {(
                            [
                              { id: 'wargear', label: `Wargear (${filteredWargear.length})` },
                              {
                                id: 'extras',
                                label: `Sights & Pets (${filteredAttachments.length + filteredBeasts.length})`,
                              },
                              {
                                id: 'bionics',
                                label: `Bionics & House (${filteredBionics.length})`,
                              },
                            ] as const
                          ).map((t) => (
                            <button
                              key={t.id}
                              onClick={() => setGearTab(t.id)}
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors whitespace-nowrap ${
                                gearTab === t.id
                                  ? 'bg-[#e89b2d] text-[#0e1114]'
                                  : 'bg-[#0e1114] text-[#94a3b8] hover:text-white'
                              }`}
                            >
                              {t.label}
                            </button>
                          ))}
                        </div>
                        <span className="text-[10px] text-[#7c8c9e] whitespace-nowrap">
                          Showing: {equipSource === 'house_list' ? `${house.shortName} List` : EQUIPMENT_SOURCE_LABELS[equipSource].label}
                        </span>
                      </div>

                      {gearTab === 'wargear' && (
                        <div className="flex flex-wrap gap-1">
                          {filteredWargear.length === 0 ? (
                            <span className="text-[10px] text-[#7c8c9e]">
                              No {EQUIPMENT_SOURCE_LABELS[equipSource].label} wargear in this tier.
                            </span>
                          ) : (
                            filteredWargear.map((g) => {
                              const owned = Boolean(selectedFighter.wargear?.includes(g.id));
                              const blocked = !sourceAccess.allowed && !owned;
                              return (
                                <LongPressRule key={g.id} reminder={getWargearReminder(g.id)}>
                                  <button
                                    disabled={blocked}
                                    onClick={() => handleToggleWargear(g.id)}
                                    className={`px-2 py-1 rounded-md border text-[10px] font-semibold transition-colors whitespace-nowrap disabled:opacity-40 disabled:pointer-events-none ${
                                      owned
                                        ? 'bg-[#212b38] border-[#e89b2d] text-white'
                                        : 'bg-[#0e1114] border-[#232c36] text-[#94a3b8] hover:text-white'
                                    }`}
                                  >
                                    {owned ? '✓ ' : blocked ? '🔒 ' : '+ '}
                                    {g.name} ({g.cost}Cr)
                                  </button>
                                </LongPressRule>
                              );
                            })
                          )}
                        </div>
                      )}

                      {gearTab === 'extras' && (
                        <div className="flex flex-wrap gap-1">
                          {filteredAttachments.length === 0 && filteredBeasts.length === 0 ? (
                            <span className="text-[10px] text-[#7c8c9e]">
                              No {EQUIPMENT_SOURCE_LABELS[equipSource].label} sights, ammo, or beasts in this tier.
                            </span>
                          ) : (
                            <>
                              {filteredAttachments.map((a) => {
                                const owned = Boolean(selectedFighter.attachments?.includes(a.id));
                                const blocked = !sourceAccess.allowed && !owned;
                                return (
                                  <LongPressRule key={a.id} reminder={getAttachmentReminder(a.id)}>
                                    <button
                                      disabled={blocked}
                                      onClick={() => handleToggleAttachment(a.id)}
                                      className={`px-2 py-1 rounded-md border text-[10px] font-semibold transition-colors whitespace-nowrap disabled:opacity-40 disabled:pointer-events-none ${
                                        owned
                                          ? 'bg-[#2a1d11] border-[#f59e0b] text-[#fde68a]'
                                          : 'bg-[#0e1114] border-[#232c36] text-[#94a3b8] hover:text-white'
                                      }`}
                                    >
                                      {owned ? '✓ ' : blocked ? '🔒 ' : '+ '}
                                      {a.name} ({a.cost}Cr)
                                    </button>
                                  </LongPressRule>
                                );
                              })}
                              {filteredBeasts.map((b) => {
                                const owned = selectedFighter.exoticBeast === b.id;
                                const blocked = !sourceAccess.allowed && !owned;
                                return (
                                  <LongPressRule key={b.id} reminder={getBeastReminder(b.id)}>
                                    <button
                                      disabled={blocked}
                                      onClick={() => handleToggleBeast(b.id)}
                                      className={`px-2 py-1 rounded-md border text-[10px] font-semibold transition-colors whitespace-nowrap disabled:opacity-40 disabled:pointer-events-none ${
                                        owned
                                          ? 'bg-[#11271c] border-[#22c55e] text-[#86efac]'
                                          : 'bg-[#0e1114] border-[#232c36] text-[#94a3b8] hover:text-white'
                                      }`}
                                    >
                                      {owned ? '✓ Pet: ' : blocked ? '🔒 Pet: ' : '+ Pet: '}
                                      {b.name} ({b.cost}Cr)
                                    </button>
                                  </LongPressRule>
                                );
                              })}
                            </>
                          )}
                        </div>
                      )}

                      {gearTab === 'bionics' && (
                        <div className="flex flex-wrap gap-1">
                          {filteredBionics.map((b) => {
                            const owned = Boolean(selectedFighter.bionics?.includes(b.id));
                            const blocked = !sourceAccess.allowed && !owned;
                            return (
                              <LongPressRule key={b.id} reminder={getBionicReminder(b.id)}>
                                <button
                                  disabled={blocked}
                                  onClick={() => handleToggleBionic(b.id)}
                                  className={`px-2 py-1 rounded-md border text-[10px] font-semibold transition-colors whitespace-nowrap disabled:opacity-40 disabled:pointer-events-none ${
                                    owned
                                      ? 'bg-[#0f2630] border-[#06b6d4] text-[#67e8f9]'
                                      : 'bg-[#0e1114] border-[#232c36] text-[#94a3b8] hover:text-white'
                                  }`}
                                >
                                  {owned ? '✓ ' : blocked ? '🔒 ' : '+ '}
                                  {b.name} ({b.cost}Cr)
                                </button>
                              </LongPressRule>
                            );
                          })}
                          {equipSource === 'house_list' && draft.houseId === 'genestealer' && (
                            <LongPressRule reminder={getStatusReminder('third_arm')}>
                              <button
                                onClick={handleToggleThirdArm}
                                className={`px-2 py-1 rounded-md border text-[10px] font-semibold transition-colors whitespace-nowrap ${
                                  selectedFighter.thirdArm
                                    ? 'bg-[#27162e] border-[#a855f7] text-[#e9d5ff]'
                                    : 'bg-[#0e1114] border-[#232c36] text-[#94a3b8] hover:text-white'
                                }`}
                              >
                                {selectedFighter.thirdArm ? '✓ ' : '+ '}
                                Extra Third Arm (20Cr)
                              </button>
                            </LongPressRule>
                          )}
                          {equipSource === 'house_list' &&
                            draft.houseId === 'orlock' &&
                            (selectedFighter.role === 'Leader' || selectedFighter.role === 'Champion') &&
                            LEGENDARY_NAME_LIST.map((ln) => {
                              const owned = selectedFighter.legendaryName === ln.id;
                              return (
                                <LongPressRule key={ln.id} reminder={getLegendaryNameReminder(ln.id)}>
                                  <button
                                    onClick={() => handleToggleLegendaryName(ln.id)}
                                    className={`px-2 py-1 rounded-md border text-[10px] font-semibold transition-colors whitespace-nowrap ${
                                      owned
                                        ? 'bg-[#2b2010] border-[#f59e0b] text-[#fde68a]'
                                        : 'bg-[#0e1114] border-[#232c36] text-[#94a3b8] hover:text-white'
                                    }`}
                                  >
                                    {owned ? '✓ ' : '+ '}
                                    "{ln.name}" ({ln.cost}Cr)
                                  </button>
                                </LongPressRule>
                              );
                            })}
                          {filteredBionics.length === 0 &&
                            !(
                              equipSource === 'house_list' &&
                              (draft.houseId === 'genestealer' ||
                                (draft.houseId === 'orlock' &&
                                  (selectedFighter.role === 'Leader' ||
                                    selectedFighter.role === 'Champion')))
                            ) && (
                              <span className="text-[10px] text-[#7c8c9e]">
                                {equipSource === 'house_list'
                                  ? 'Universal Bionics are stocked in the Trading Post (Van Saar Cyberteknika is on Van Saar’s House List).'
                                  : `No ${EQUIPMENT_SOURCE_LABELS[equipSource].label} bionics in this tier.`}
                              </span>
                            )}
                        </div>
                      )}
                    </div>

                    {/* Weapons Picker (Filtered strictly to active Source & fighter's legal list) */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-white">
                            Weapons ({getWeaponSlots(selectedFighter.weapons)}/{MAX_WEAPON_SLOTS} slots)
                          </span>
                          {equipSource === 'house_list' && (
                            <label className="flex items-center gap-1 text-[10px] text-[#8c9baa] cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={showLocked}
                                onChange={(e) => setShowLocked(e.target.checked)}
                                className="accent-[#e89b2d] w-3 h-3"
                              />
                              <span>Show restricted</span>
                            </label>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <input
                            type="text"
                            value={weaponSearch}
                            onChange={(e) => setWeaponSearch(e.target.value)}
                            placeholder="Search..."
                            className="h-6 w-28 sm:w-32 px-2 rounded bg-[#0e1114] border border-[#2a3440] text-[10px] text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#e89b2d]"
                          />
                          <div className="flex items-center gap-1 overflow-x-auto">
                            {(['All', 'Ranged', 'Heavy', 'Pistol', 'Melee', 'Grenade'] as const).map((cat) => (
                              <button
                                key={cat}
                                onClick={() => setWeaponCat(cat)}
                                className={`px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap ${
                                  weaponCat === cat
                                    ? 'bg-[#e89b2d] text-[#0e1114]'
                                    : 'bg-[#0e1114] text-[#94a3b8] hover:text-white'
                                }`}
                              >
                                {cat}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Quick removable badges for equipped weapons from other sources */}
                      {selectedFighter.weapons.some(
                        (wid) => getItemMarketSource(draft.houseId, 'weapon', wid) !== equipSource
                      ) && (
                        <div className="flex flex-wrap items-center gap-1 text-[10px]">
                          <span className="text-[#7c8c9e]">Equipped from other lists:</span>
                          {selectedFighter.weapons
                            .filter((wid) => getItemMarketSource(draft.houseId, 'weapon', wid) !== equipSource)
                            .map((wid, wIdx) => {
                              const w = WEAPON_CATALOG[wid];
                              const src = getItemMarketSource(draft.houseId, 'weapon', wid);
                              if (!w || src === 'restricted') return null;
                              return (
                                <LongPressRule key={`${wid}_${wIdx}`} reminder={getWeaponReminder(w)}>
                                  <button
                                    onClick={() => handleToggleWeapon(wid)}
                                    className="px-1.5 py-0.5 rounded bg-[#1d2733] border border-[#334155] text-white hover:border-[#f87171] flex items-center gap-1"
                                  >
                                    <span>{w.name}</span>
                                    <span className="text-[9px] text-[#fbbf24]">
                                      [{EQUIPMENT_SOURCE_LABELS[src].shortTag}]
                                    </span>
                                    {selectedFighter.weapons.length > 1 && (
                                      <span className="text-[#f87171]">×</span>
                                    )}
                                  </button>
                                </LongPressRule>
                              );
                            })}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[240px] overflow-y-auto pr-0.5">
                        {availableWeapons.length === 0 ? (
                          <div className="col-span-full p-3 rounded-lg bg-[#0e1114] border border-[#232c36] text-[11px] text-[#7c8c9e] text-center">
                            No matching {weaponCat === 'All' ? '' : `${weaponCat} `}weapons in{' '}
                            {equipSource === 'house_list'
                              ? `${house.shortName} List for ${selectedFighter.role}`
                              : EQUIPMENT_SOURCE_LABELS[equipSource].label}.
                          </div>
                        ) : (
                          availableWeapons.map((w) => {
                            const equipped = selectedFighter.weapons.includes(w.id);
                            const roleAccess = canRoleEquipWeapon(
                              draft.houseId,
                              selectedFighter.role,
                              w
                            );
                            const wepRig =
                              draft.houseId === 'spyrers' ? getSpyrerRigForWeapon(w.id) : null;
                            const rigMismatch = Boolean(
                              wepRig &&
                                activeSpyrerRigId &&
                                wepRig.id !== activeSpyrerRigId &&
                                !selectedFighter.specialMarketAccess &&
                                isFoundingMode
                            );
                            const blocked =
                              !equipped &&
                              (!sourceAccess.allowed ||
                                (!roleAccess.allowed && isFoundingMode) ||
                                rigMismatch);
                            return (
                              <LongPressRule
                                key={w.id}
                                as="div"
                                reminder={getWeaponReminder(w)}
                                className="min-w-0"
                              >
                                <button
                                  disabled={blocked}
                                  onClick={() => handleToggleWeapon(w.id)}
                                  className={`w-full p-2 rounded-lg border text-left transition-colors disabled:pointer-events-none ${
                                    equipped
                                      ? roleAccess.allowed && !rigMismatch
                                        ? 'bg-[#212b38] border-[#e89b2d]'
                                        : 'bg-[#2a1719] border-[#f87171]'
                                      : blocked
                                      ? 'bg-[#0b0e12] border-[#1f2630] opacity-55 cursor-not-allowed'
                                      : 'bg-[#0e1114] border-[#232c36] hover:border-[#3c4a5c]'
                                  }`}
                                >
                                  <div className="flex items-baseline justify-between gap-1.5">
                                    <span className="text-[11px] font-semibold text-white truncate flex items-center gap-1">
                                      {(!roleAccess.allowed || !sourceAccess.allowed || rigMismatch) && (
                                        <Lock className="w-3 h-3 text-[#f87171] shrink-0" />
                                      )}
                                      <span className="truncate">{w.name}</span>
                                    </span>
                                    <span className="font-mono-tabular text-[10px] text-[#e89b2d] shrink-0">
                                      {w.cost} Cr
                                    </span>
                                  </div>
                                  <div className="text-[10px] font-mono-tabular text-[#8c9baa] mt-0.5 flex items-center justify-between gap-1">
                                    <span>
                                      Rng {w.longRange * 2}" · {formatWeaponStrength(w)} · AP{w.ap} · D{w.damage}
                                    </span>
                                    {wepRig && (
                                      <span
                                        className="text-[9px] font-sans font-semibold px-1 rounded"
                                        style={{
                                          color: wepRig.accentColor,
                                          backgroundColor: `${wepRig.accentColor}20`,
                                        }}
                                      >
                                        {wepRig.id.toUpperCase()}
                                      </span>
                                    )}
                                  </div>
                                  {w.traits.length > 0 && (
                                    <div className="text-[10px] text-[#7dd3fc] truncate">
                                      {w.traits.join(' · ')}
                                    </div>
                                  )}
                                  {!roleAccess.allowed && roleAccess.reason && (
                                    <div className="text-[10px] text-[#fca5a5] leading-tight">
                                      {roleAccess.reason}
                                    </div>
                                  )}
                                  {rigMismatch && wepRig && (
                                    <div className="text-[10px] text-[#fca5a5] leading-tight">
                                      Intended for {wepRig.name} — switch rig set above
                                    </div>
                                  )}
                                </button>
                              </LongPressRule>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-5 rounded-xl bg-[#161c24] border border-[#252f3b] text-xs text-[#8c9baa] text-center">
                    Select or add a fighter to customize their name, armor, and weapons.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Compact Footer */}
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-t border-[#232c36] bg-[#0e1114] pb-safe shrink-0">
          <div className="text-xs font-medium text-[#4ade80] truncate">
            {saveFeedback ||
              (overBudget
                ? 'Over 1000 Cr standard budget (still saveable)'
                : !legality.isBookLegal
                ? 'Rule alert active (still saveable for Open Play)'
                : '')}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onClose}
              className="min-h-[40px] px-3.5 rounded-lg text-xs font-medium text-[#94a3b8] hover:text-white transition-colors whitespace-nowrap"
            >
              Done
            </button>
            <button
              onClick={handleSave}
              disabled={draft.fighters.length === 0}
              className="min-h-[40px] px-4 rounded-lg bg-[#e89b2d] hover:bg-[#f2a93f] disabled:opacity-40 text-[#0e1114] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Gang</span>
            </button>
          </div>
        </div>
      </div>

      {showRulesModal && (
        <RulesReferenceModal
          initialTab="roster"
          onClose={() => setShowRulesModal(false)}
        />
      )}
    </div>
  );
}
