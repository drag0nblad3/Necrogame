import { HouseId } from '../types/game';

export type VoiceBarkTrigger =
  | 'activate'
  | 'crit'
  | 'ooa'
  | 'jam'
  | 'overwatch'
  | 'bottle'
  | 'blast';

export interface HouseVoiceProfile {
  pitch: number;
  rate: number;
}

export const HOUSE_VOICE_PROFILES: Record<HouseId, HouseVoiceProfile> = {
  escher: { pitch: 1.18, rate: 1.08 },
  goliath: { pitch: 0.72, rate: 0.94 },
  vansaar: { pitch: 0.96, rate: 1.04 },
  orlock: { pitch: 0.88, rate: 1.0 },
  cawdor: { pitch: 1.05, rate: 1.1 },
  delaque: { pitch: 0.84, rate: 0.92 },
  enforcers: { pitch: 0.82, rate: 1.02 },
  corpsegrinder: { pitch: 0.66, rate: 0.96 },
  nomads: { pitch: 0.9, rate: 0.98 },
  squats: { pitch: 0.78, rate: 0.97 },
  spyrers: { pitch: 1.08, rate: 1.06 },
  genestealer: { pitch: 0.86, rate: 1.03 },
  chaos_helot: { pitch: 0.74, rate: 1.05 },
  venators: { pitch: 0.9, rate: 0.99 },
  outcasts: { pitch: 0.95, rate: 1.07 },
};

const HOUSE_BARKS: Record<HouseId, Record<VoiceBarkTrigger, string[]>> = {
  escher: {
    activate: [
      'Blades slick, toxin primed.',
      'Quick and lethal, sisters.',
      'Watch the flanks — I am moving.',
    ],
    crit: [
      'Right through the joint!',
      'Feel the chem-burn!',
      'Too slow to dodge that.',
    ],
    ooa: [
      'Another trophy for the House of Blades.',
      'Down in the sump where they belong.',
      'Clean cut. Next target.',
    ],
    jam: [
      'Scrap-fed feed jammed! Reloading!',
      'Dry click! Cover me!',
    ],
    overwatch: [
      'First head that peeks loses it.',
      'Lane locked. Step out and see.',
    ],
    bottle: [
      'We bleed too much — fall back to the vents!',
      'Sisters, break contact! Live to cut again!',
    ],
    blast: [
      'Light the chem-mist up!',
      'Boom! Watch the shrapnel fly!',
    ],
  },
  goliath: {
    activate: [
      'Forge-born and ready to smash.',
      'Out of my way, runts.',
      'Stimm-pumps hot. Moving in.',
    ],
    crit: [
      'Cracked their ribs!',
      'That left a dent!',
      'Harder! Hit them harder!',
    ],
    ooa: [
      'Folded like cheap scrap!',
      'House of Chains claims another!',
      'Stay down, weakling!',
    ],
    jam: [
      'Stinking gun jammed! Might just club them!',
      'Out of slugs! Give me a second!',
    ],
    overwatch: [
      'Cross this lane and get flattened.',
      'Sighting heavy. Come on then.',
    ],
    bottle: [
      'Too many down — pull back to the furnace!',
      'We regroup and crush them next cycle!',
    ],
    blast: [
      'Blow the whole gantry sky-high!',
      'Fire in the sump!',
    ],
  },
  vansaar: {
    activate: [
      'Telemetry synced. Advancing.',
      'Archeotek optics online.',
      'Executing optimal firing vector.',
    ],
    crit: [
      'Precision hit verified.',
      'Armor integrity compromised.',
      'Calculated. Neutralized.',
    ],
    ooa: [
      'Target eliminated. Updating threat index.',
      'Superior tech prevails.',
      'Hostile flatlined.',
    ],
    jam: [
      'Thermal cycling fault! Purging cell!',
      'Capacitor depleted. Recharging!',
    ],
    overwatch: [
      'Motion-tracking corridor. Fire authorized.',
      'Overwatch matrix active.',
    ],
    bottle: [
      'Casualty threshold exceeded. Tactical withdrawal.',
      'Preserve the suits — disengage now!',
    ],
    blast: [
      'Detonation confirmed. Clear blast radius.',
      'High-yield thermal spike!',
    ],
  },
  orlock: {
    activate: [
      'House of Iron holds the road.',
      'Keep your heads low and shells hot.',
      'Rolling up. Watch my six.',
    ],
    crit: [
      'Solid slug right to the chest!',
      'Rung their bell good!',
      'That will slow them down!',
    ],
    ooa: [
      'Dropped cold. Iron never bends.',
      'One less road-rat in our turf.',
      'Scratch another one!',
    ],
    jam: [
      'Bolt stuck! Clearing the breech!',
      'Mag dry! Swap and cover!',
    ],
    overwatch: [
      'Covering the choke point. Let them try.',
      'Sights downrange. Ready to bark.',
    ],
    bottle: [
      'Heat is too thick — fall back to the rig!',
      'Sound the horn, boys, we pull out!',
    ],
    blast: [
      'Demo charge blew clean!',
      'Fire in the hole — stay low!',
    ],
  },
  cawdor: {
    activate: [
      'By ash and scrap, we march!',
      'The Emperor guides my rusty blade!',
      'Purge the unfaithful from this dome!',
    ],
    crit: [
      'Judgment strikes true!',
      'Feel the Emperor’s wrath!',
      'Smite the unbeliever!',
    ],
    ooa: [
      'Their sins are paid in blood!',
      'Ash to ash! Another heretic falls!',
      'Glory to the House of Faith!',
    ],
    jam: [
      'Curse this scrap-iron! Bless the breech!',
      'Dry chamber! Pray and reload!',
    ],
    overwatch: [
      'I keep vigil over this lane!',
      'None shall pass unpunished!',
    ],
    bottle: [
      'Our faith is tested — retreat to the shrine!',
      'Scatter into the tunnels! Live to preach!',
    ],
    blast: [
      'Cleansing fire! Burn them all!',
      'Let the sacred flames roar!',
    ],
  },
  delaque: {
    activate: [
      'Unseen. Unheard. Moving.',
      'Every shadow belongs to us.',
      'Step softly, whisper sharp.',
    ],
    crit: [
      'Never even saw the angle.',
      'Precision from the dark.',
      'Right where it hurts most.',
    ],
    ooa: [
      'Silenced permanently.',
      'Another secret buried in the sump.',
      'Lights out.',
    ],
    jam: [
      'Weapon fouled. Switching to shadows.',
      'Chamber locked. Keep quiet.',
    ],
    overwatch: [
      'Watching from the dark. Waiting.',
      'Cross the wire and disappear.',
    ],
    bottle: [
      'The odds shifted. Melt back into the dark.',
      'Vanish now — we strike when they sleep.',
    ],
    blast: [
      'Chaos serves our design.',
      'Smoke and fire — perfect cover.',
    ],
  },
  enforcers: {
    activate: [
      'Palanite unit advancing. Maintain formation.',
      'Compliance sweep underway.',
      'Moving to pacify sector.',
    ],
    crit: [
      'Direct hit on perp!',
      'Armor-piercing impact confirmed.',
      'Target staggered — press the arrest!',
    ],
    ooa: [
      'Perp neutralized. Sector clear.',
      'Justice delivered under Helmawr’s writ.',
      'Suspect down and out.',
    ],
    jam: [
      'Weapon malfunction! Cycling bolt!',
      'Magazine spent! Reloading!',
    ],
    overwatch: [
      'Lethal force authorized on movement.',
      'Locking down kill-corridor.',
    ],
    bottle: [
      'Unit taking heavy fire — fall back to precinct!',
      'Abort sweep! Requesting tactical extraction!',
    ],
    blast: [
      'Concussive breach! Shield up!',
      'Hazardous detonation in sector!',
    ],
  },
  corpsegrinder: {
    activate: [
      'Fresh meat ahead…',
      'The Lord of Skin and Sinew hungers!',
      'Sharpen the cleavers!',
    ],
    crit: [
      'Carve them open!',
      'Blood sprays the grating!',
      'More! Cut deeper!',
    ],
    ooa: [
      'Harvested for the slab!',
      'Meat for the grinder!',
      'Their bones snap sweet!',
    ],
    jam: [
      'Useless gun! Time for the saw!',
      'Dry! Charge in with steel!',
    ],
    overwatch: [
      'Waiting for the prey to step close…',
      'Ambush set. Let them bleed.',
    ],
    bottle: [
      'The slaughter slows — drag the spoils back!',
      'Back to the abattoir! We hunt again!',
    ],
    blast: [
      'Roast the meat!',
      'Fire and bone! Tear it down!',
    ],
  },
  nomads: {
    activate: [
      'Dust-walkers moving through the haze.',
      'Read the wind. Strike fast.',
      'Hive-dwellers never watch the flanks.',
    ],
    crit: [
      'Clean desert shot!',
      'Pierced straight through!',
      'Like hunting sump-beasts.',
    ],
    ooa: [
      'Left for the ash wastes.',
      'Another hiver claimed by dust.',
      'Down for good.',
    ],
    jam: [
      'Grit in the receiver! Clearing!',
      'Empty! Reloading fast!',
    ],
    overwatch: [
      'Sights set on the ridge. Hold still.',
      'Ambush line ready.',
    ],
    bottle: [
      'Fade into the storm! Break off!',
      'The dunes call us back — move!',
    ],
    blast: [
      'Thunder in the wastes!',
      'Blast kicked up a storm!',
    ],
  },
  squats: {
    activate: [
      'Ironhead boots on steel. Moving.',
      'Ancestors watch — hold steady.',
      'Heavy armor forward.',
    ],
    crit: [
      'Hammered straight through their guard!',
      'Solid mining-grade punch!',
      'Cracked open like ore!',
    ],
    ooa: [
      'Settled that grudge!',
      'Ironhead steel never yields!',
      'Dropped like a slag boulder.',
    ],
    jam: [
      'Feed-chute choked! Wrenching clear!',
      'Out of shells! Slapping a fresh drum!',
    ],
    overwatch: [
      'Braced and sighted. Let them come.',
      'Holding this bulkhead like bedrock.',
    ],
    bottle: [
      'Too costly, kin — fall back to the crawler!',
      'Sound recall! Save the charter!',
    ],
    blast: [
      'Mining charge did the trick!',
      'Cleared the whole tunnel!',
    ],
  },
  spyrers: {
    activate: [
      'Rig telemetry optimal. Commencing hunt.',
      'Prey sighted in lower spire.',
      'Closing distance.',
    ],
    crit: [
      'Exquisite strike. Logging kill-score.',
      'Armor breached effortlessly.',
      'Underhive scum cannot parry that.',
    ],
    ooa: [
      'Kill confirmed. Suit evolving.',
      'Another tally for the Up-Hive vow.',
      'Flawless elimination.',
    ],
    jam: [
      'Capacitor overheated. Venting.',
      'Power dip — cycling cells.',
    ],
    overwatch: [
      'Sensors locked. First movement dies.',
      'Intercept vector armed.',
    ],
    bottle: [
      'Hunt compromised. Ascend to the Spire.',
      'Disengaging — this dome is beneath us.',
    ],
    blast: [
      'Collateral devastation logged.',
      'Thermal flare ignited.',
    ],
  },
  genestealer: {
    activate: [
      'For the Broodmind. Advance.',
      'The tunnels whisper our path.',
      'Strike before the hive wakes.',
    ],
    crit: [
      'Rending strike hits home!',
      'The Patriarch guides our aim!',
      'Flesh parts before the claw!',
    ],
    ooa: [
      'Another obstacle removed for Ascension!',
      'Fall before the Four-Armed Emperor!',
      'Taken for the brood!',
    ],
    jam: [
      'Mining gun jammed! Clearing!',
      'Dry mag! Cover the cult!',
    ],
    overwatch: [
      'Waiting in the ambush shaft.',
      'Cross here and meet the brood.',
    ],
    bottle: [
      'Back into the sumps! Protect the Patriarch!',
      'Scatter to the under-shafts!',
    ],
    blast: [
      'Mining explosives detonated!',
      'Bring the whole dome down!',
    ],
  },
  chaos_helot: {
    activate: [
      'The Dark Gods watch this dome!',
      'Chant the litany of ruin — advance!',
      'Blood and ash for the Patron!',
    ],
    crit: [
      'Warp-fire guides the blow!',
      'Feel the mark of Chaos!',
      'Torn open for the Dark Powers!',
    ],
    ooa: [
      'Another soul offered on the grating!',
      'The ritual feeds on their ruin!',
      'Claimed by the Eightfold Path!',
    ],
    jam: [
      'Cursed iron! Smite them with steel!',
      'Breech choked — keep chanting!',
    ],
    overwatch: [
      'Watching the killing lane in the Patron’s name.',
      'Step into sight and burn!',
    ],
    bottle: [
      'Back to the hidden shrine! The coven endures!',
      'Fade into the under-sump — the ritual is not finished!',
    ],
    blast: [
      'Let warp-flame swallow the walkways!',
      'Shatter the false Emperor’s steel!',
    ],
  },
  venators: {
    activate: [
      'Contract active. Eyes sharp, hunters.',
      'We get paid per head — move out.',
      'Guild warrant locked. Advancing.',
    ],
    crit: [
      'Dead or alive — mostly dead!',
      'Clean bounty shot!',
      'That’s worth fifty credits right there!',
    ],
    ooa: [
      'Bagged and tagged. Next target.',
      'Guild pays double for officers!',
      'Warrant fulfilled.',
    ],
    jam: [
      'Damn cheap ammo! Clearing jam!',
      'Dry chamber — cover my flank!',
    ],
    overwatch: [
      'Sights locked on the choke point.',
      'First bounty that steps out gets collected.',
    ],
    bottle: [
      'Not worth dying for this payout — pull out!',
      'Cut losses, hunters! Live to collect tomorrow!',
    ],
    blast: [
      'Breach charge blew clean!',
      'Flush them out of cover!',
    ],
  },
  outcasts: {
    activate: [
      'Move it, scum! The boss is watching!',
      'No House owns us — take the dome!',
      'Scrap iron and cheap slugs — let’s roll!',
    ],
    crit: [
      'Hah! Eat rusty lead, high-born!',
      'Right between the plates!',
      'Nobody laughs at sump-rats now!',
    ],
    ooa: [
      'Strip their boots and grab the gun!',
      'Another shiny House ganger in the dirt!',
      'Outcasts rule these gutters!',
    ],
    jam: [
      'Stinkin’ bootleg mag jammed! Slap it clear!',
      'Dry click! Toss me another clip!',
    ],
    overwatch: [
      'Watching the alley — first fool drops.',
      'Hold the choke, mob! Nobody passes!',
    ],
    bottle: [
      'Scatter into the vents! Live to rob another cycle!',
      'Too hot here — leg it, crew!',
    ],
    blast: [
      'Light the scrap-bomb! Boom!',
      'Blow their fancy cover to bits!',
    ],
  },
};

export function pickVoiceBark(
  houseId: HouseId,
  trigger: VoiceBarkTrigger,
  lastLine?: string
): string {
  const bank = HOUSE_BARKS[houseId]?.[trigger] || HOUSE_BARKS.orlock[trigger];
  if (!bank || bank.length === 0) return 'Moving out.';
  const filtered = bank.length > 1 && lastLine ? bank.filter((l) => l !== lastLine) : bank;
  return filtered[Math.floor(Math.random() * filtered.length)] || bank[0];
}
