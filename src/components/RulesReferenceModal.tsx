import { useState } from 'react';
import { BookOpen, X } from 'lucide-react';
import {
  BRUTE_VARIANT_LIST,
  DRAMATIS_LIST,
  FIGHTER_VARIANT_LIST,
} from '../data/expansionContent';
import { HOUSE_LIST, HOUSES } from '../data/houses';
import {
  ACTION_RULES_REFERENCE,
  ROLE_RESTRICTIONS,
  WEAPON_TRAIT_RULES,
} from '../data/rules';
import {
  HOUSE_ACTIVE_RULES,
  SKILL_LIST,
  SKILL_TREE_ORDER,
  UNDERDOG_CARD_LIST,
} from '../data/skills';
import {
  BIONICS_LIST,
  EXOTIC_BEAST_LIST,
  HANGERS_ON_LIST,
  WARGEAR_LIST,
  WEAPON_ATTACHMENT_LIST,
  WYRD_DISCIPLINE_LABELS,
  WYRD_POWER_LIST,
} from '../data/wargear';
import { FighterRole, SkillTreeId, WyrdDisciplineId } from '../types/game';

interface RulesReferenceModalProps {
  onClose: () => void;
  initialTab?: 'actions' | 'traits' | 'skills' | 'houses' | 'roster';
}

const ROLE_ORDER: FighterRole[] = [
  'Leader',
  'Champion',
  'Specialist',
  'Ganger',
  'Prospect',
  'Juve',
  'Brute',
];

export function RulesReferenceModal({
  onClose,
  initialTab = 'actions',
}: RulesReferenceModalProps) {
  const [tab, setTab] = useState<'actions' | 'traits' | 'skills' | 'houses' | 'roster'>(initialTab);
  const [skillTreeFilter, setSkillTreeFilter] = useState<'All' | SkillTreeId>('All');
  const [wyrdDisciplineFilter, setWyrdDisciplineFilter] = useState<'All' | WyrdDisciplineId>('All');

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/82 p-0 sm:p-3">
      <div className="w-full max-w-4xl max-h-[92vh] flex flex-col bg-[#12171d] border border-[#2a3440] sm:rounded-2xl rounded-t-2xl overflow-hidden">
        {/* Compact Header + Tabs in One Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#232c36]">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-[#e89b2d] shrink-0" />
            <h2 className="font-display text-base font-bold text-white truncate">
              Rules & Restrictions
            </h2>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto">
            {(
              [
                { id: 'actions', label: 'Actions' },
                { id: 'skills', label: 'Skills & Gear' },
                { id: 'houses', label: 'House Rules' },
                { id: 'traits', label: `Traits (${Object.keys(WEAPON_TRAIT_RULES).length})` },
                { id: 'roster', label: 'Roles' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`h-8 px-2.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  tab === t.id
                    ? 'bg-[#e89b2d] text-[#0e1114]'
                    : 'bg-[#161c24] text-[#94a3b8] hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            onClick={onClose}
            aria-label="Close rules reference"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#94a3b8] hover:text-white hover:bg-[#1e2630] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Compact Content */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3">
          {tab === 'actions' && (
            <>
              <div className="px-3 py-2 rounded-lg bg-[#161c24] border border-[#252f3b] text-xs text-[#94a3b8] leading-snug">
                <span className="font-semibold text-white">Core Turn:</span> Reposition or swap reserves during{' '}
                <span className="text-[#4ade80] font-semibold">Deployment</span>, then each Standing fighter gets{' '}
                <span className="text-white font-semibold">2 AP</span> (a Pinned or Seriously Injured fighter can do much less). Shots roll BS, changed by range, cover (partial -1, full -2) and Aim (+1). Shooting past a closer enemy needs a Cool test. Fighters can only shoot at enemies in the 180° in front of them. Engaged fighters are locked in melee until they <span className="text-[#facc15]">Retreat</span>.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ACTION_RULES_REFERENCE.map((rule) => (
                  <div key={rule.name} className="p-2.5 rounded-lg bg-[#161c24] border border-[#252f3b]">
                    <div className="font-display text-xs font-bold text-white">{rule.name}</div>
                    <p className="text-[11px] text-[#94a3b8] mt-0.5 leading-snug">{rule.desc}</p>
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === 'skills' && (
            <div className="space-y-3">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <div className="text-xs font-semibold text-white">
                    Necromunda Skills ({SKILL_LIST.length} Total · 8 Core Trees + House Specialties)
                  </div>
                  <div className="flex items-center gap-1 overflow-x-auto">
                    {(['All', ...SKILL_TREE_ORDER] as const).map((tree) => (
                      <button
                        key={tree}
                        type="button"
                        onClick={() => setSkillTreeFilter(tree)}
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap transition-colors ${
                          skillTreeFilter === tree
                            ? 'bg-[#38bdf8] text-[#091521]'
                            : 'bg-[#161c24] text-[#94a3b8] hover:text-white'
                        }`}
                      >
                        {tree}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {SKILL_LIST.filter(
                    (sk) => skillTreeFilter === 'All' || sk.tree === skillTreeFilter
                  ).map((sk) => (
                    <div key={sk.id} className="p-2.5 rounded-lg bg-[#161c24] border border-[#252f3b]">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-display text-xs font-bold text-[#38bdf8]">
                          {sk.name}
                        </span>
                        <span className="text-[10px] font-mono-tabular text-[#8c9baa]">
                          {sk.tree} · {sk.shortTag}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#cbd5e1] mt-0.5 leading-snug">{sk.summary}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-[#fbbf24] mb-1.5">
                  Underdog-Only Tactics Cards (Awarded strictly when trailing by ≥ 50 Cr Rating)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {UNDERDOG_CARD_LIST.map((c) => (
                    <div key={c.id} className="p-2.5 rounded-lg bg-[#1c1811] border border-[#78350f]">
                      <div className="font-display text-xs font-bold text-[#fde68a]">{c.name}</div>
                      <p className="text-[11px] text-[#cbd5e1] mt-0.5 leading-snug">{c.summary}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-white mb-1.5">
                  Utility Wargear (Trading Post & Custom Gang Forge)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {WARGEAR_LIST.map((g) => (
                    <div key={g.id} className="p-2.5 rounded-lg bg-[#161c24] border border-[#252f3b]">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-display text-xs font-bold text-[#e89b2d]">{g.name}</span>
                        <span className="text-[10px] font-mono-tabular text-[#8c9baa]">
                          {g.cost} Cr · {g.rarity}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#cbd5e1] mt-0.5 leading-snug">{g.description}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <div className="text-xs font-semibold text-[#c084fc] mb-1.5">
                    Wyrd Psychic Powers ({WYRD_POWER_LIST.length} Powers · 10 Disciplines)
                  </div>
                  <div className="flex flex-wrap gap-1 mb-2">
                    <button
                      type="button"
                      onClick={() => setWyrdDisciplineFilter('All')}
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors ${
                        wyrdDisciplineFilter === 'All'
                          ? 'bg-[#a855f7] text-white'
                          : 'bg-[#191525] text-[#d8b4fe] hover:text-white'
                      }`}
                    >
                      All ({WYRD_POWER_LIST.length})
                    </button>
                    {(Object.keys(WYRD_DISCIPLINE_LABELS) as WyrdDisciplineId[]).map((discId) => (
                      <button
                        key={discId}
                        type="button"
                        onClick={() => setWyrdDisciplineFilter(discId)}
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors ${
                          wyrdDisciplineFilter === discId
                            ? 'bg-[#a855f7] text-white'
                            : 'bg-[#191525] text-[#d8b4fe] hover:text-white'
                        }`}
                      >
                        {WYRD_DISCIPLINE_LABELS[discId].name}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-1.5 max-h-[360px] overflow-y-auto pr-0.5">
                    {WYRD_POWER_LIST.filter(
                      (p) => wyrdDisciplineFilter === 'All' || p.discipline === wyrdDisciplineFilter
                    ).map((p) => {
                      const disc = WYRD_DISCIPLINE_LABELS[p.discipline];
                      return (
                        <div key={p.id} className="p-2.5 rounded-lg bg-[#191525] border border-[#4c1d95]">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-display text-xs font-bold text-[#e9d5ff]">{p.name}</span>
                            <span
                              className="text-[10px] font-mono-tabular shrink-0"
                              style={{ color: disc.color }}
                            >
                              {disc.name}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#cbd5e1] mt-0.5 leading-snug">{p.summary}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#4ade80] mb-1.5">
                    Camp Hangers-On & Hired Guns
                  </div>
                  <div className="space-y-1.5">
                    {HANGERS_ON_LIST.map((h) => (
                      <div key={h.id} className="p-2.5 rounded-lg bg-[#161c24] border border-[#252f3b]">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-display text-xs font-bold text-white">{h.name}</span>
                          <span className="text-[10px] font-mono-tabular text-[#e89b2d]">
                            {h.cost} Cr · {h.kind}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#94a3b8] mt-0.5 leading-snug">{h.summary}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <div className="text-xs font-semibold text-[#4ade80] mb-1.5">
                    Exotic Beasts (3D Companions)
                  </div>
                  <div className="space-y-1.5">
                    {EXOTIC_BEAST_LIST.map((b) => (
                      <div key={b.id} className="p-2 rounded-lg bg-[#161c24] border border-[#252f3b]">
                        <div className="flex items-baseline justify-between gap-1">
                          <span className="font-display text-[11px] font-bold text-white">{b.name}</span>
                          <span className="text-[10px] font-mono-tabular text-[#e89b2d]">{b.cost} Cr</span>
                        </div>
                        <p className="text-[10px] text-[#94a3b8] mt-0.5 leading-snug">{b.summary}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#fb923c] mb-1.5">
                    Sights & Special Ammo
                  </div>
                  <div className="space-y-1.5">
                    {WEAPON_ATTACHMENT_LIST.map((a) => (
                      <div key={a.id} className="p-2 rounded-lg bg-[#161c24] border border-[#252f3b]">
                        <div className="flex items-baseline justify-between gap-1">
                          <span className="font-display text-[11px] font-bold text-white">{a.name}</span>
                          <span className="text-[10px] font-mono-tabular text-[#e89b2d]">{a.cost} Cr</span>
                        </div>
                        <p className="text-[10px] text-[#94a3b8] mt-0.5 leading-snug">{a.summary}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#22d3ee] mb-1.5">
                    Bionics & Cyberteknika (Cures Injuries)
                  </div>
                  <div className="space-y-1.5">
                    {BIONICS_LIST.map((b) => (
                      <div key={b.id} className="p-2 rounded-lg bg-[#161c24] border border-[#252f3b]">
                        <div className="flex items-baseline justify-between gap-1">
                          <span className="font-display text-[11px] font-bold text-white">{b.name}</span>
                          <span className="text-[10px] font-mono-tabular text-[#e89b2d]">{b.cost} Cr</span>
                        </div>
                        <p className="text-[10px] text-[#94a3b8] mt-0.5 leading-snug">{b.summary}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'houses' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {HOUSE_LIST.map((h) => {
                const active = HOUSE_ACTIVE_RULES[h.id];
                return (
                  <div key={h.id} className="p-2.5 rounded-lg bg-[#161c24] border border-[#252f3b]">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-xs font-bold text-white">{h.name}</span>
                      <span className="text-[10px] font-semibold text-[#e89b2d] shrink-0">
                        {active.name}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#cbd5e1] mt-0.5 leading-snug">
                      {active.battleEffect}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'traits' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {Object.values(WEAPON_TRAIT_RULES).map((info) => (
                <div
                  key={info.trait}
                  className="p-2.5 rounded-lg bg-[#161c24] border border-[#252f3b]"
                >
                  <div className="font-display text-xs font-bold text-[#e89b2d]">
                    {info.shortLabel}
                  </div>
                  <p className="text-[11px] text-[#cbd5e1] mt-0.5 leading-snug">
                    {info.description}
                  </p>
                </div>
              ))}
            </div>
          )}

          {tab === 'roster' && (
            <>
              <div className="px-3 py-2 rounded-lg bg-[#161c24] border border-[#252f3b] text-[11px] text-[#94a3b8] grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
                <div><span className="text-white font-semibold">Leader:</span> Exactly 1 commands the gang.</div>
                <div><span className="text-white font-semibold">Hierarchy:</span> Core (Ganger/Prospect/Juve) ≥ Officers (Spyrer exempt).</div>
                <div><span className="text-white font-semibold">Caps:</span> Max 2 Champions · 1 Brute per 5 Rep (1 at founding).</div>
                <div><span className="text-white font-semibold">Weapons:</span> Max 3/fighter · Heavy = Leader/Champ/Spec/Brute · Juve = Pistol/Melee/Grenade/Sawn-Off.</div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                <div className="p-2.5 rounded-lg bg-[#121e16] border border-[#22c55e]/35">
                  <div className="font-display text-xs font-bold text-[#86efac]">House Equipment List</div>
                  <p className="text-[#cbd5e1] mt-0.5 leading-snug">
                    Always available at Gang Founding and in Campaigns with no Trade Roll. Core Gangers, Prospects & Juves equip strictly from their House List (Spyrers choose matched Hunting Rig sets).
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-[#121c29] border border-[#38bdf8]/35">
                  <div className="font-display text-xs font-bold text-[#7dd3fc]">Trading Post</div>
                  <p className="text-[#cbd5e1] mt-0.5 leading-snug">
                    Universal Guild market gear not on your House List. Requires Special Access (Leaders, Champions, Specialists & Brutes in Campaigns); Rare items require Trade Roll 10+.
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-[#241318] border border-[#f43f5e]/35">
                  <div className="font-display text-xs font-bold text-[#fda4af]">Black Market</div>
                  <p className="text-[#cbd5e1] mt-0.5 leading-snug">
                    Illicit & contraband weapons/gear. Requires Special Access & Trade Roll 10+ (Outlaws get -15% cost & instant Common contraband).
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ROLE_ORDER.map((role) => {
                  const info = ROLE_RESTRICTIONS[role];
                  return (
                    <div key={role} className="p-2.5 rounded-lg bg-[#161c24] border border-[#252f3b]">
                      <div className="flex items-baseline justify-between gap-2">
                        <div>
                          <span className="font-display text-xs font-bold text-white">{role}</span>
                          <span className="text-[11px] text-[#e89b2d] ml-1.5">{info.category}</span>
                        </div>
                        <span className="text-[10px] font-mono-tabular text-[#cbd5e1] shrink-0">
                          {info.allowedCategories.join(' · ')}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#94a3b8] mt-0.5 leading-snug">{info.summary}</p>
                    </div>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-[#232c36] space-y-2">
                <div className="text-xs font-semibold text-[#c084fc]">
                  House Specialist Fighter Variants ({FIGHTER_VARIANT_LIST.length} Archetypes)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {FIGHTER_VARIANT_LIST.map((v) => (
                    <div key={v.id} className="p-2 rounded-lg bg-[#161923] border border-[#3a2f52]">
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="font-display text-[11px] font-bold text-white">{v.name}</span>
                        <span className="text-[10px] font-mono-tabular text-[#e89b2d]">{v.cost}Cr</span>
                      </div>
                      <div className="text-[10px] text-[#c084fc]">
                        {HOUSES[v.houseId]?.shortName} · {v.role}
                      </div>
                      <p className="text-[10px] text-[#94a3b8] mt-0.5 leading-snug">{v.summary}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-[#232c36] grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <div className="text-xs font-semibold text-[#fb923c] mb-1.5">
                    Brutes ({BRUTE_VARIANT_LIST.length} Models)
                  </div>
                  <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-0.5">
                    {BRUTE_VARIANT_LIST.map((b) => (
                      <div key={b.id} className="p-2 rounded-lg bg-[#161c24] border border-[#252f3b]">
                        <div className="flex items-baseline justify-between gap-1">
                          <span className="font-display text-[11px] font-bold text-white">{b.name}</span>
                          <span className="text-[10px] font-mono-tabular text-[#e89b2d]">{b.cost}Cr</span>
                        </div>
                        <p className="text-[10px] text-[#94a3b8] mt-0.5 leading-snug">
                          {b.passiveName}: {b.passiveDesc}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#fbbf24] mb-1.5">
                    Dramatis Personae Legends ({DRAMATIS_LIST.length} Heroes)
                  </div>
                  <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-0.5">
                    {DRAMATIS_LIST.map((d) => (
                      <div key={d.id} className="p-2 rounded-lg bg-[#1c1811] border border-[#78350f]">
                        <div className="flex items-baseline justify-between gap-1">
                          <span className="font-display text-[11px] font-bold text-[#fde68a]">{d.name}</span>
                          <span className="text-[10px] font-mono-tabular text-[#e89b2d]">{d.contractCost}Cr</span>
                        </div>
                        <p className="text-[10px] text-[#cbd5e1] mt-0.5 leading-snug">
                          {d.epithet} — {d.summary}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
