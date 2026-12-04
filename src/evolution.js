// Multi-subdomain Evolutionary Tree & Genome system for Codon.
// 100% headless and zero-WebGL so it can be unit-tested directly in Node.
// Biological authenticity, Honesty Badges, and date stamps follow docs/design/gameplay.md (§0, §2.1, §3).

export const SUBDOMAINS = Object.freeze([
  Object.freeze({
    id: 'movement',
    name: 'Locomotion & Morphology',
    shortName: 'Movement',
    color: '#1fb595',
    accent: '#158a71',
    sectorIndex: 0,
    summary: 'Propulsion, turning, grappling, buoyancy, and wall-less body forms.',
  }),
  Object.freeze({
    id: 'membrane',
    name: 'Cell Membrane & Envelope',
    shortName: 'Membrane',
    color: '#3eb8a6',
    accent: '#288579',
    sectorIndex: 1,
    summary: 'Envelope surface area, osmotic valves, porins, cloaks, and cell wall rebuild.',
  }),
  Object.freeze({
    id: 'organelles',
    name: 'Organelles & Bioenergetics',
    shortName: 'Organelles',
    color: '#b44fc8',
    accent: '#823496',
    sectorIndex: 2,
    summary: 'ATP synthase tuning, energy reserves, light harvesting, and microcompartments.',
  }),
  Object.freeze({
    id: 'weapons',
    name: 'Weapons & Secretions',
    shortName: 'Weapons',
    color: '#d9325f',
    accent: '#a92247',
    sectorIndex: 3,
    summary: 'Enzymes, contractile spears, bacteriocins, tailocins, and decoy vesicles (key X).',
  }),
  Object.freeze({
    id: 'senses',
    name: 'Senses & Signaling',
    shortName: 'Senses',
    color: '#22b8d6',
    accent: '#1788a0',
    sectorIndex: 4,
    summary: 'Chemotaxis, aerotaxis, UV warning, optical focus, and nocturnal quorum glow.',
  }),
  Object.freeze({
    id: 'defence',
    name: 'Endocytosis, Immunity & Genome',
    shortName: 'Defence',
    color: '#e09614',
    accent: '#b0720b',
    sectorIndex: 5,
    summary: 'Whole-cell engulfment, endosymbiosis, phage immunity, UV shielding, and ribosome capacity.',
  }),
]);

export const SUBDOMAIN_MAP = Object.freeze(
  Object.fromEntries(SUBDOMAINS.map((s) => [s.id, s])),
);

export const HONESTY_BADGES = Object.freeze({
  Established: Object.freeze({
    label: 'Established',
    tone: 'established',
    meaning: 'Real mechanism in E. coli-like bacteria or documented gene transfer.',
  }),
  Debated: Object.freeze({
    label: 'Debated',
    tone: 'debated',
    meaning: 'Real phenomenon whose limits or ecological generality remain contested.',
  }),
  Hypothesis: Object.freeze({
    label: 'Hypothesis',
    tone: 'hypothesis',
    meaning: 'Published scientific hypothesis not yet settled.',
  }),
  'Codon staging': Object.freeze({
    label: 'Codon staging',
    tone: 'staging',
    meaning: 'Real biology time-compressed, exaggerated, or bridged for play.',
  }),
  'Codon invention': Object.freeze({
    label: 'Codon invention',
    tone: 'invention',
    meaning: 'A real road not taken in another clade, or Codon’s own grounded chimera.',
  }),
});

export const FORMS = Object.freeze([
  Object.freeze({
    id: 'rod',
    key: '1',
    name: 'Rod',
    requiresShapeProgram: false,
    gain: 'Fastest aligned swimming and steady baseline balance.',
    tradeoff: 'Average engulf reach and surface exposure.',
  }),
  Object.freeze({
    id: 'sphere',
    key: '2',
    name: 'Sphere',
    requiresShapeProgram: true,
    gain: '+28% armour, +45% anti-grab, and +50% microlens light focus.',
    tradeoff: '-32% swim speed, smaller uptake and engulf reach.',
  }),
  Object.freeze({
    id: 'sheet',
    key: '3',
    name: 'Sheet',
    requiresShapeProgram: true,
    gain: '+30% engulf reach, +25% uptake, and +20% light capture.',
    tradeoff: 'Higher viscous drag (-18% speed) and higher exposure.',
  }),
  Object.freeze({
    id: 'tendril',
    key: '4',
    name: 'Tendril',
    requiresShapeProgram: true,
    gain: '+45% engulf and grapple reach, +35% turn agility, squeezes gaps.',
    tradeoff: 'Fragile membrane (-15% armour) and weaker direct strikes.',
  }),
]);

export const FORM_MAP = Object.freeze(
  Object.fromEntries(FORMS.map((f) => [f.id, f])),
);

// 48 biologically authentic evolution nodes across 6 subdomains (8 nodes per subdomain).
// Coordinates (tier: 0..3, col: 0..2) are unique within every subdomain and form clean, non-crossing DAGs.
export const EVOLUTION_NODES = Object.freeze([
  // =========================================================================
  // 1. MOVEMENT — Locomotion & Morphology (8 nodes)
  // =========================================================================
  {
    id: 'flagellar_bundle',
    subdomain: 'movement',
    tier: 0,
    col: 1,
    name: 'Flagellar Bundle',
    shortName: 'Flagellar Bundle',
    cost: 0,
    proteome: 6,
    requires: [],
    startUnlocked: true,
    honesty: 'Codon staging',
    honestySub: 'wall-less MotB stator brace cheat',
    dateStamp: 'age unknown',
    summary: 'Proton-driven helical whips spin into a rear bundle for run-and-tumble swimming. A wall-less cell lacks peptidoglycan for MotB stators to brace on; Codon lets them grip anyway at reduced speed until walled or replaced.',
    effectText: 'Baseline H⁺ swimming, Burst sprint (Right-click), and Tumble (F).',
    tradeoff: 'Unbraced stators run below walled top speed and expose flagellin.',
  },
  {
    id: 'motor_array',
    subdomain: 'movement',
    tier: 1,
    col: 0,
    name: 'Polar & Lateral Motor Array',
    shortName: 'Motor Array',
    cost: 20,
    proteome: 9,
    requires: ['flagellar_bundle'],
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'ecoli_rod',
    summary: 'Adds extra polar and peritrichous flagellar motors around the body, visually sprouting additional whips for sharper thrust and rapid steering.',
    effectText: '+22% swim speed, +25% turn rate, +4 visible flagella.',
    tradeoff: '+20% phage and predator detection from exposed flagellin.',
  },
  {
    id: 'shape_program',
    subdomain: 'movement',
    tier: 1,
    col: 1,
    name: 'Morphological Forms',
    shortName: 'Shape Forms 1–4',
    cost: 25,
    proteome: 8,
    requires: ['flagellar_bundle'],
    honesty: 'Codon staging',
    honestySub: 'surface-to-volume is real; 0.4 s shift is compressed',
    dateStamp: 'age unknown',
    knowledgeGate: 'amoeba',
    summary: 'Redistributes the wall-less jelly body on demand across four real geometric stances: Rod, Sphere, Sheet, and Tendril.',
    effectText: 'Unlocks real-time form shifting on keys 1–4 (disabled while Wall is active).',
    tradeoff: 'Every form trades speed, drag, reach, or fragility against the others.',
  },
  {
    id: 'pili_grapple',
    subdomain: 'movement',
    tier: 1,
    col: 2,
    name: 'Type IV Pili Grapple',
    shortName: 'Pili Grapple',
    cost: 25,
    proteome: 7,
    requires: ['flagellar_bundle'],
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'cellulose_fibre',
    summary: 'Retractile Type IV pilus filaments extend to hook dew landmarks or wounded prey and pull with ~110 pN of molecular motor force.',
    effectText: 'Unlocks Grapple (G) to zip toward fibres/structures or reel in prey.',
    tradeoff: 'Costs ATP per pull and requires clear line of sight.',
  },
  {
    id: 'reverse_flick',
    subdomain: 'movement',
    tier: 2,
    col: 0,
    name: 'Reverse-and-Flick Tumble',
    shortName: 'Reverse-Flick',
    cost: 35,
    proteome: 6,
    requires: ['motor_array'],
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'bdellovibrio',
    summary: 'Buckles the flagellar hook during brief motor reversal to snap the heading cleanly like marine vibrios, shaking off stalking locks.',
    effectText: '-45% tumble cooldown, +20% turn agility, +15% anti-grab evasion.',
    tradeoff: 'Brief reversal spike spends extra proton motive force.',
  },
  {
    id: 'kink_swimming',
    subdomain: 'movement',
    tier: 2,
    col: 1,
    name: 'Helical Kink-Swimming',
    shortName: 'Kink-Swimming',
    cost: 50,
    proteome: 9,
    requires: ['shape_program'],
    honesty: 'Codon invention',
    honestySub: 'road not taken · Spiroplasma',
    dateStamp: 'not taken (Spiroplasma)',
    knowledgeGate: 'spirillum',
    summary: 'Propagates contractile helical kinks down a wall-less cytoskeleton like Spiroplasma — honest open-water speed that never needs a rigid wall.',
    effectText: '+20% swim speed, +25% turn agility, -15% drag and Burst H⁺ cost.',
    tradeoff: 'Higher proteome investment than simple passive drift.',
  },
  {
    id: 'gliding_motility',
    subdomain: 'movement',
    tier: 2,
    col: 2,
    name: 'Surface Gliding',
    shortName: 'Surface Gliding',
    cost: 45,
    proteome: 8,
    requires: ['pili_grapple'],
    honesty: 'Codon invention',
    honestySub: 'road not taken · Mycoplasma mobile',
    dateStamp: 'not taken (Mycoplasma)',
    knowledgeGate: 'leaf_fragment',
    summary: 'ATP-powered surface legs crawl smoothly across leaf cuticle, trichomes, and fibres without churning water or shedding noisy flagellin.',
    effectText: '-35% predator detection radius, +15% motor efficiency, quiet approach.',
    tradeoff: 'Optimized for stealth and surfaces rather than raw open-water sprint.',
  },
  {
    id: 'gas_vesicles',
    subdomain: 'movement',
    tier: 3,
    col: 1,
    name: 'Gas Vesicles & Magnetosome Chain',
    shortName: 'Gas & Magnetosomes',
    cost: 65,
    proteome: 10,
    requires: ['kink_swimming'],
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'air_bubble',
    summary: 'Assembles pearly protein gas spindles for zero-thrust vertical trim alongside a magnetic iron-oxide bead chain aligned to vertical gradients.',
    effectText: 'Effortless vertical buoyancy, orientation compass, visible pearl spindles & iron beads.',
    tradeoff: 'Significant proteome load and vulnerable to abrupt pressure shocks.',
  },

  // =========================================================================
  // 2. MEMBRANE — Cell Membrane & Envelope (8 nodes)
  // =========================================================================
  {
    id: 'naked_jelly',
    subdomain: 'membrane',
    tier: 0,
    col: 1,
    name: 'Naked Jelly Envelope',
    shortName: 'Naked Jelly',
    cost: 0,
    proteome: 0,
    requires: [],
    startUnlocked: true,
    honesty: 'Established',
    dateStamp: 'today (L-forms)',
    summary: 'A wall-deficient L-form lipid bilayer. Flexible enough to deform around food, shift forms, and squeeze through narrow leaf-drop gaps.',
    effectText: 'Enables morphological forms, endocytosis (R), and gap squeezing.',
    tradeoff: 'Zero rigid armour against impact or osmotic shock.',
  },
  {
    id: 'excess_membrane',
    subdomain: 'membrane',
    tier: 1,
    col: 0,
    name: 'Excess Membrane Synthesis',
    shortName: 'Excess Membrane',
    cost: 20,
    proteome: 5,
    requires: ['naked_jelly'],
    honesty: 'Established',
    dateStamp: 'today (L-forms)',
    summary: 'Overproduces lipid bilayer relative to cell volume, feeding wider endocytic cups and accelerating L-form blebbing division.',
    effectText: '+35% engulf reach, +15% biomass growth and membrane repair.',
    tradeoff: 'Looser envelope slightly lowers impact armour (-5%).',
  },
  {
    id: 'mscl_valves',
    subdomain: 'membrane',
    tier: 1,
    col: 1,
    name: 'MscL/MscS Relief Valves',
    shortName: 'MscL/MscS Valves',
    cost: 20,
    proteome: 5,
    requires: ['naked_jelly'],
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'mineral_crystal',
    summary: 'Tension-gated mechanosensitive pores snap open under sudden stretch to vent turgor before the membrane tears apart.',
    effectText: '+12% impact shock absorption and +20% osmotic/toxin resilience.',
    tradeoff: 'Emergency venting sheds small bursts of internal metabolites.',
  },
  {
    id: 'porin_enrichment',
    subdomain: 'membrane',
    tier: 1,
    col: 2,
    name: 'Maltose & Sugar Porins',
    shortName: 'Sugar Porins',
    cost: 20,
    proteome: 6,
    requires: ['naked_jelly'],
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'pollen_grain',
    summary: 'Packs the outer envelope with LamB-class sugar channels to drink glucose patches fast — the exact doors lytic phages grab to dock.',
    effectText: '+65% glucose uptake rate from dissolved plumes.',
    tradeoff: '+25% phage exposure (Express versus Expose).',
  },
  {
    id: 'hopanoid_stiffener',
    subdomain: 'membrane',
    tier: 2,
    col: 0,
    name: 'Hopanoid Stiffener',
    shortName: 'Hopanoid Stiffener',
    cost: 40,
    proteome: 7,
    requires: ['excess_membrane'],
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'leaf_trichome',
    summary: 'Intercalates bacterial sterol-like hopanoids into the bilayer, reinforcing membrane cohesion against heat, acid, and midday UV.',
    effectText: '+30% membrane armour, +20% UV and toxin resilience.',
    tradeoff: 'Stiffer lipids nearly double form-shifting duration (0.4 s → 0.75 s).',
  },
  {
    id: 'o_antigen_remodel',
    subdomain: 'membrane',
    tier: 2,
    col: 2,
    name: 'O-Antigen Remodel',
    shortName: 'O-Antigen Remodel',
    cost: 40,
    proteome: 7,
    requires: ['porin_enrichment'],
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'lytic_phage',
    summary: 'Rewrites the outer polysaccharide chain tips so phages and stalkers tracking your surface signature lose their lock.',
    effectText: '-35% predator detection radius, -35% phage exposure, +25% phage defence.',
    tradeoff: 'Surface sugar remodeling carries steady proteome overhead.',
  },
  {
    id: 'capsule_cloak',
    subdomain: 'membrane',
    tier: 3,
    col: 2,
    name: 'Polysaccharide Capsule Cloak',
    shortName: 'Capsule Cloak',
    cost: 60,
    proteome: 9,
    requires: ['o_antigen_remodel'],
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'coccus_cluster',
    summary: 'Surrounds the body in a translucent hydrated mucilage halo that masks receptors from phages and slips free of ciliate grabs.',
    effectText: 'Visible outer cloak, +40% phage block, +35% anti-grab, +18% armour.',
    tradeoff: 'Adds viscous drag (-8% speed) and trims uptake (-12%) & reach (-15%).',
  },
  {
    id: 'rebuild_wall',
    subdomain: 'membrane',
    tier: 3,
    col: 1,
    name: 'Rebuild Peptidoglycan Wall',
    shortName: 'Rebuild Wall',
    cost: 80,
    proteome: 12,
    keystone: true,
    toggleable: true,
    requires: ['hopanoid_stiffener', 'mscl_valves'],
    honesty: 'Established',
    dateStamp: 'after LUCA; age unknown',
    knowledgeGate: 'ecoli_rod',
    summary: 'Restores the cross-linked peptidoglycan mesh around the cell, giving flagellar stators their real mechanical brace again. Can be toggled on or shed.',
    effectText: 'Toggleable: +20% honest braced swim speed, +42% armour, retires motor cheat.',
    tradeoff: 'While active: locks body to Rod form and disables live engulfment.',
  },

  // =========================================================================
  // 3. ORGANELLES — Organelles & Bioenergetics (8 nodes)
  // =========================================================================
  {
    id: 'pts_glycolysis',
    subdomain: 'organelles',
    tier: 0,
    col: 0,
    name: 'PTS Uptake & Glycolysis',
    shortName: 'PTS & Glycolysis',
    cost: 0,
    proteome: 8,
    requires: [],
    startUnlocked: true,
    honesty: 'Established',
    dateStamp: 'LUCA (~4.2 Ga)',
    summary: 'Phosphotransferase sugar importers feed the ten-step cytosolic glycolytic cascade, splitting glucose into pyruvate, NADH, and substrate-level ATP.',
    effectText: 'Core sugar uptake and baseline anaerobic/aerobic ATP synthesis.',
    tradeoff: 'Requires continuous dissolved sugar or engulfed food.',
  },
  {
    id: 'respiration_chain',
    subdomain: 'organelles',
    tier: 0,
    col: 2,
    name: 'Respiration Chain',
    shortName: 'Respiration Chain',
    cost: 0,
    proteome: 10,
    requires: [],
    startUnlocked: true,
    honesty: 'Established',
    dateStamp: 'LUCA (~4.2 Ga)',
    summary: 'Membrane complexes I, II, and cytochrome oxidases burn NADH with oxygen to pump H⁺ across the membrane, powering motors and ATP synthase.',
    effectText: 'Sustains periplasmic proton motive force (Δp) and high aerobic ATP yield.',
    tradeoff: 'Stalls into low-yield fermentation inside anoxic pockets.',
  },
  {
    id: 'storage_granules',
    subdomain: 'organelles',
    tier: 1,
    col: 0,
    name: 'Glycogen & PolyP Granules',
    shortName: 'Storage Granules',
    cost: 25,
    proteome: 6,
    requires: ['pts_glycolysis'],
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'organic_detritus',
    summary: 'Packs surplus sugar into dense glycogen rosettes and banks overflow ATP inside violet polyphosphate granules for lean nocturnal stretches.',
    effectText: '+45% ATP and proton reserve capacity, improved low-O₂ endurance.',
    tradeoff: 'Dense internal granules add +5% viscous drag.',
  },
  {
    id: 'atp_synthase_gear',
    subdomain: 'organelles',
    tier: 1,
    col: 1,
    name: 'ATP Synthase c-Ring Tuning',
    shortName: 'ATP Synthase Gear',
    cost: 25,
    proteome: 6,
    requires: ['respiration_chain'],
    honesty: 'Established',
    dateStamp: 'pre-LUCA',
    summary: 'Tunes the rotary c-subunit gear ratio of ATP synthase so the turbine keeps synthesizing ATP cleanly even when the proton gradient dips.',
    effectText: '+25% ATP yield, +35% low-O₂ resilience, -15% Burst proton draw.',
    tradeoff: 'Occupies extra membrane raft space and proteome share.',
  },
  {
    id: 'proteorhodopsin',
    subdomain: 'organelles',
    tier: 1,
    col: 2,
    name: 'Proteorhodopsin Proton Pump',
    shortName: 'Proteorhodopsin',
    cost: 30,
    proteome: 7,
    requires: ['respiration_chain'],
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'pennate_diatom',
    summary: 'Single light-driven retinal pump transferred from marine bacteria. Blushes the membrane soft violet and converts green daylight straight into H⁺.',
    effectText: 'Purple sheen; directly pumps H⁺ PMF in daylight (+0.55 photo rate).',
    tradeoff: 'Fixes no carbon and goes silent in shade or at night.',
  },
  {
    id: 'photolyase',
    subdomain: 'organelles',
    tier: 2,
    col: 0,
    name: 'Blue-Light Photolyase & Vacuole',
    shortName: 'Photolyase Repair',
    cost: 45,
    proteome: 7,
    requires: ['storage_granules', 'atp_synthase_gear'],
    honesty: 'Established',
    honestySub: 'photolyase Established; contractile vacuole road not taken (protists)',
    dateStamp: 'age unknown',
    knowledgeGate: 'solar_uv_focus',
    summary: 'Uses visible blue-violet daylight to directly unpick UV-welded DNA dimers while a protist-inspired contractile vacuole bails excess water.',
    effectText: 'Auto-repairs UV & membrane damage in daylight (+30% repair, +15% UV buffer).',
    tradeoff: 'Photolyase cannot operate in darkness; vacuole pumping draws trickle ATP.',
  },
  {
    id: 'thylakoid_centre',
    subdomain: 'organelles',
    tier: 2,
    col: 2,
    name: 'Photosynthetic Thylakoids',
    shortName: 'Thylakoid Discs',
    cost: 60,
    proteome: 12,
    requires: ['proteorhodopsin'],
    honesty: 'Established',
    dateStamp: '≥2.43 Ga (GOE)',
    knowledgeGate: 'cyanobacterium',
    summary: 'Stacks glowing jade chlorophyll membrane discs inside the cytoplasm to harvest full solar light into strong H⁺ flow and local O₂.',
    effectText: 'Visible jade internal discs; high daytime H⁺ pumping (+1.15 photo rate).',
    tradeoff: 'Heavy proteome investment (12P) that yields nothing after dusk.',
  },
  {
    id: 'carboxysome',
    subdomain: 'organelles',
    tier: 3,
    col: 2,
    name: 'Carboxysome Microcompartments',
    shortName: 'Carboxysomes',
    cost: 75,
    proteome: 10,
    requires: ['thylakoid_centre'],
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'spirogyra_algae',
    summary: 'Assembles crisp faceted icosahedral protein shells concentrating CO₂ around RuBisCO to fix sunlight slowly into your own glucose trickle.',
    effectText: 'Visible icosahedral shells; passive daytime glucose synthesis (+0.35/s).',
    tradeoff: 'Slow autotrophic trickle compared with hunting rich prey.',
  },

  // =========================================================================
  // 4. WEAPONS — Weapons & Secretions (8 nodes, equipped via X)
  // =========================================================================
  {
    id: 'secreted_hydrolase',
    subdomain: 'weapons',
    tier: 0,
    col: 1,
    name: 'Secreted Hydrolases',
    shortName: 'Secreted Hydrolase',
    cost: 15,
    proteome: 5,
    requires: [],
    weaponId: 'secreted_hydrolase',
    weaponSpec: { cooldown: 1.6, atpCost: 5, pmfCost: 4, range: 4.5, damage: 18, kind: 'cloud' },
    honesty: 'Established',
    dateStamp: 'age unknown',
    summary: 'Sprays digestive exoenzymes into the surrounding water to soften food clumps and erode rival outer walls before engulfment.',
    effectText: 'Weapon (X): enzymatic pulse weakening walled rivals & breaking food.',
    tradeoff: 'A public good — nearby competitors can drink the digested monomers too.',
  },
  {
    id: 'tethered_hydrolase',
    subdomain: 'weapons',
    tier: 1,
    col: 0,
    name: 'Tethered Hydrolases',
    shortName: 'Tethered Hydrolase',
    cost: 30,
    proteome: 6,
    requires: ['secreted_hydrolase'],
    weaponId: 'tethered_hydrolase',
    weaponSpec: { cooldown: 1.2, atpCost: 4, pmfCost: 3, range: 2.8, damage: 24, kind: 'contact' },
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'methylobacterium',
    summary: 'Anchors digestive enzymes directly onto your outer membrane so only your cell harvests the freed sugars and amino acids.',
    effectText: 'Weapon (X): cheater-proof close digestion +20% uptake & +15% strike bonus.',
    tradeoff: 'Requires close contact rather than a wide cloud.',
  },
  {
    id: 't6ss_spear',
    subdomain: 'weapons',
    tier: 1,
    col: 1,
    name: 'Type VI Secretion Spear',
    shortName: 'T6SS Spear',
    cost: 35,
    proteome: 9,
    requires: ['secreted_hydrolase'],
    weaponId: 't6ss_spear',
    weaponSpec: { cooldown: 1.35, atpCost: 7, pmfCost: 5, range: 3.6, damage: 42, kind: 'spear' },
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'bdellovibrio',
    summary: 'Fires an inverted phage-tail-like spring needle from the front pole, puncturing adjacent rivals with high mechanical impact and effectors.',
    effectText: 'Weapon (X): visible contractile front spear dealing heavy denting damage.',
    tradeoff: 'Close-range strike with substantial ATP reload cost.',
  },
  {
    id: 'colicin_cloud',
    subdomain: 'weapons',
    tier: 1,
    col: 2,
    name: 'Colicin Toxin Cloud',
    shortName: 'Colicin Cloud',
    cost: 35,
    proteome: 8,
    requires: ['secreted_hydrolase'],
    weaponId: 'colicin_cloud',
    weaponSpec: { cooldown: 2.6, atpCost: 8, pmfCost: 7, range: 5.5, damage: 30, kind: 'cloud' },
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'ecoli_rod',
    summary: 'Releases a lingering bacteriocin plume that forms lethal pores in nearby competitors, draining their proton gradient and integrity.',
    effectText: 'Weapon (X): corrosive chemical plume damaging rivals over 2.5 s.',
    tradeoff: 'High energy release that alerts nearby chemotactic hunters.',
  },
  {
    id: 'vesicle_decoys',
    subdomain: 'weapons',
    tier: 2,
    col: 0,
    name: 'Outer-Membrane Decoy Vesicles',
    shortName: 'Decoy Vesicles',
    cost: 45,
    proteome: 7,
    requires: ['tethered_hydrolase'],
    weaponId: 'vesicle_decoys',
    weaponSpec: { cooldown: 2.8, atpCost: 6, pmfCost: 4, range: 6.5, damage: 6, kind: 'decoy' },
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'lytic_phage',
    summary: 'Buds receptor-studded membrane bubbles into the water that intercept phages and pull stalking predators off your trail.',
    effectText: 'Weapon (X): launches luminous decoy bubbles hijacking enemy locks.',
    tradeoff: 'Deals minimal direct damage and spends lipid reserves.',
  },
  {
    id: 'tailocin_dart',
    subdomain: 'weapons',
    tier: 2,
    col: 1,
    name: 'Tailocin PMF Dart',
    shortName: 'Tailocin Dart',
    cost: 55,
    proteome: 9,
    requires: ['t6ss_spear'],
    weaponId: 'tailocin_dart',
    weaponSpec: { cooldown: 1.9, atpCost: 8, pmfCost: 6, range: 11.0, damage: 34, kind: 'projectile' },
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'lytic_phage',
    summary: 'Launches domesticated headless phage tails (R-type pyocins) that punch through distant envelopes and collapse enemy proton motive force.',
    effectText: 'Weapon (X): long-range dart that damages and stalls fast hunters.',
    tradeoff: 'Requires aimed lead shot and costs both ATP and PMF.',
  },
  {
    id: 'ros_burst',
    subdomain: 'weapons',
    tier: 2,
    col: 2,
    name: 'Oxidative Burst',
    shortName: 'Oxidative Burst',
    cost: 55,
    proteome: 8,
    requires: ['colicin_cloud'],
    weaponId: 'ros_burst',
    weaponSpec: { cooldown: 3.0, atpCost: 10, pmfCost: 12, range: 6.2, damage: 38, kind: 'burst' },
    honesty: 'Debated',
    honestySub: 'self-tolerance of acute bacterial ROS release is contested',
    dateStamp: 'age unknown',
    knowledgeGate: 'tetrahymena',
    summary: 'Discharges an intense pulse of reactive peroxide radicals to drive back swarming ciliates, amoebae, and phage clouds.',
    effectText: 'Weapon (X): 360° shock pulse repelling and scorching nearby swarms.',
    tradeoff: 'Heavy H⁺ drain; pair with Catalase/Carotenoids for clean survival.',
  },
  {
    id: 'flagellar_harpoon',
    subdomain: 'weapons',
    tier: 3,
    col: 1,
    name: 'Flagellar Harpoon',
    shortName: 'Flagellar Harpoon',
    cost: 80,
    proteome: 11,
    requires: ['tailocin_dart'],
    weaponId: 'flagellar_harpoon',
    weaponSpec: { cooldown: 2.2, atpCost: 9, pmfCost: 8, range: 14.0, damage: 44, kind: 'harpoon' },
    honesty: 'Codon invention',
    honestySub: 'chimera combining flagellar whip + retractile Type IV pilus',
    dateStamp: 'invented',
    knowledgeGate: 'spirillum',
    summary: 'Fuses flagellar reach with pilus retraction motors to skewer agile rivals at mid-range and reel them straight into your endocytic cup.',
    effectText: 'Weapon (X): pierces & reels wounded prey into engulf range (+grapple range).',
    tradeoff: 'High proteome share and momentarily slows thrust while reeling.',
  },

  // =========================================================================
  // 5. SENSES — Senses & Signaling (8 nodes)
  // =========================================================================
  {
    id: 'chemoreceptor_array',
    subdomain: 'senses',
    tier: 0,
    col: 1,
    name: 'Chemoreceptor Array',
    shortName: 'Chemoreceptors',
    cost: 0,
    proteome: 6,
    requires: [],
    startUnlocked: true,
    honesty: 'Established',
    dateStamp: 'age unknown',
    summary: 'Polar hexagonal lattice of methyl-accepting chemotaxis receptors comparing chemical concentration over the last ~4 seconds.',
    effectText: 'Baseline temporal gradient sensing for nearby glucose patches.',
    tradeoff: 'Narrow chemical repertoire until expanded with specialized noses.',
  },
  {
    id: 'nutrient_noses',
    subdomain: 'senses',
    tier: 1,
    col: 0,
    name: 'Expanded Chemotaxis Noses',
    shortName: 'Nutrient Noses',
    cost: 20,
    proteome: 6,
    requires: ['chemoreceptor_array'],
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'methylobacterium',
    summary: 'Broadens receptor specificity across amino acids, sugars, and lysis debris so distant nutrient plumes resolve cleanly.',
    effectText: 'Doubles food and eDNA sensing radius (2×) and highlights nutrient plumes.',
    tradeoff: 'Dense receptor rafts claim polar membrane area.',
  },
  {
    id: 'redox_o2_sense',
    subdomain: 'senses',
    tier: 1,
    col: 1,
    name: 'O₂ & Redox Aerotaxis',
    shortName: 'O₂ & Redox Sense',
    cost: 25,
    proteome: 5,
    requires: ['chemoreceptor_array'],
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'nocturnal_anoxia',
    summary: 'Aer-class FAD redox sensors detect falling oxygen and guide you toward sunlit algae, air bubbles, and the upper meniscus at night.',
    effectText: 'Reveals local O₂ gradients and nocturnal anoxic boundaries.',
    tradeoff: 'Modest proteome investment dedicated to redox monitoring.',
  },
  {
    id: 'uv_thermosense',
    subdomain: 'senses',
    tier: 1,
    col: 2,
    name: 'UV & Thermosense',
    shortName: 'UV & Thermosense',
    cost: 25,
    proteome: 5,
    requires: ['chemoreceptor_array'],
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'leaf_trichome',
    summary: 'Temperature- and light-sensitive receptors warn you early as midday UV ramps up and pinpoint cool lateral trichome shade.',
    effectText: 'Early midday UV warning, highlights shade refuges, +10% UV dodge.',
    tradeoff: 'Warns you of danger without directly blocking radiation.',
  },
  {
    id: 'e_dna_resonance',
    subdomain: 'senses',
    tier: 2,
    col: 0,
    name: 'Natural Competence & eDNA Sense',
    shortName: 'Competence & eDNA',
    cost: 40,
    proteome: 7,
    requires: ['nutrient_noses'],
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'endocytic_seal',
    summary: 'Activates DNA-binding uptake complexes that pull drifting extracellular DNA threads out of lysis clouds and sequence them cleanly.',
    effectText: '+50% DNA yield from lysed cells, eDNA motes & scans; +15% scan speed.',
    tradeoff: 'Competence machinery draws baseline proteome share.',
  },
  {
    id: 'predator_chatter',
    subdomain: 'senses',
    tier: 2,
    col: 1,
    name: 'Predator & Phage Chatter',
    shortName: 'Predator Chatter',
    cost: 45,
    proteome: 7,
    requires: ['redox_o2_sense'],
    honesty: 'Codon staging',
    honestySub: 'Arbitrium phage-peptide eavesdropping generalized to hunters',
    dateStamp: 'age unknown',
    knowledgeGate: 'tetrahymena',
    summary: 'Eavesdrops on phage arbitrium peptides and rival quorum trails, amplifying attack telegraphs and extending optical scan lock.',
    effectText: '+35% optical scan range, +30% scan speed, clearer predator telegraphs.',
    tradeoff: 'Adds receptor complexity on the outer envelope.',
  },
  {
    id: 'spherical_microlens',
    subdomain: 'senses',
    tier: 2,
    col: 2,
    name: 'Spherical Microlens Focus',
    shortName: 'Spherical Microlens',
    cost: 50,
    proteome: 6,
    requires: ['uv_thermosense'],
    honesty: 'Codon invention',
    honestySub: 'road not taken · Synechocystis',
    dateStamp: 'not taken (Synechocystis)',
    knowledgeGate: 'pennate_diatom',
    summary: 'Uses the curved spherical body itself as a real biological ball lens, focusing crisp light spots onto the opposite membrane edge.',
    effectText: 'In Sphere form: +50% phototrophy, +65% optical scan speed, +55% scan range.',
    tradeoff: 'Deforming out of Sphere blurs focus (partial +25% scan bonus only).',
  },
  {
    id: 'quorum_lux',
    subdomain: 'senses',
    tier: 3,
    col: 1,
    name: 'Quorum Bioluminescence (lux)',
    shortName: 'Quorum Lux Glow',
    cost: 70,
    proteome: 8,
    requires: ['predator_chatter'],
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'vibrio_lux',
    summary: 'Expresses the Vibrio luciferase operon — verified functional in E. coli — igniting radiant cyan-emerald bioluminescence at dusk and night.',
    effectText: 'Nocturnal cyan-emerald glow, inspires kin sisters, lures curious prey.',
    tradeoff: 'Bright glow increases visibility to predators (+20% detection).',
  },

  // =========================================================================
  // 6. DEFENCE — Endocytosis, Immunity & Genome (8 nodes)
  // =========================================================================
  {
    id: 'endocytic_sip',
    subdomain: 'defence',
    tier: 0,
    col: 1,
    name: 'Endocytic Sip',
    shortName: 'Endocytic Sip',
    cost: 0,
    proteome: 4,
    requires: [],
    startUnlocked: true,
    honesty: 'Codon invention',
    honestySub: 'road not taken · Gemmata obscuriglobus',
    dateStamp: 'not taken (Gemmata)',
    summary: 'Deforms a membrane pocket around free protein clumps and glycogen food to pinch them into digestive vesicles.',
    effectText: 'Enables abiotic food engulfment (R) while wall-less.',
    tradeoff: 'Limited to non-living clumps until Whole-Cell Swallow evolves.',
  },
  {
    id: 'whole_cell_swallow',
    subdomain: 'defence',
    tier: 1,
    col: 0,
    name: 'Whole-Cell Swallow',
    shortName: 'Whole-Cell Swallow',
    cost: 30,
    proteome: 8,
    requires: ['endocytic_sip'],
    honesty: 'Codon invention',
    honestySub: 'road not taken · Uabimicrobium amorphum',
    dateStamp: 'not taken (Uabimicrobium)',
    knowledgeGate: 'amoeba',
    summary: 'Expands membrane invagination into full bacterial phagocytosis, letting you wrap and engulf living smaller or weakened microbes.',
    effectText: 'Unlocks live organism engulfment (R) and post-engulf Digest harvest.',
    tradeoff: 'Disabled whenever the rigid Peptidoglycan Wall is active.',
  },
  {
    id: 'restriction_mod',
    subdomain: 'defence',
    tier: 1,
    col: 1,
    name: 'Restriction-Modification',
    shortName: 'Restriction-Mod',
    cost: 25,
    proteome: 6,
    requires: ['endocytic_sip'],
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'lytic_phage',
    summary: 'Methylates your own chromosome as a password and cleaves unmethylated foreign DNA injected by phages and hostile plasmids.',
    effectText: '+35% phage defence, -25% phage exposure, -35% toxin damage.',
    tradeoff: 'Cleaves 10% of raw unguided eDNA uptake unless offset by Competence.',
  },
  {
    id: 'carotenoid_shield',
    subdomain: 'defence',
    tier: 1,
    col: 2,
    name: 'Carotenoid Sunscreen & Catalase',
    shortName: 'Carotenoid Shield',
    cost: 30,
    proteome: 7,
    requires: ['endocytic_sip'],
    honesty: 'Established',
    dateStamp: 'age unknown',
    knowledgeGate: 'solar_uv_focus',
    summary: 'Deposits warm amber carotenoid pigments into the bilayer paired with catalase enzymes that neutralize solar UV and peroxide bursts.',
    effectText: 'Blocks 75% of midday solar UV damage + warm amber shimmer.',
    tradeoff: 'Pigmented membrane stands out slightly (+15% detection).',
  },
  {
    id: 'dissect_sequence',
    subdomain: 'defence',
    tier: 2,
    col: 0,
    name: 'Dissect & Sequence',
    shortName: 'Dissect & Sequence',
    cost: 45,
    proteome: 7,
    requires: ['whole_cell_swallow'],
    honesty: 'Codon invention',
    honestySub: 'guided in-vacuole gene reading is Codon’s extrapolation',
    dateStamp: 'invented',
    knowledgeGate: 'cyanobacterium',
    summary: 'Slowly unpacks an engulfed cell’s chromosome inside the vacuole instead of burning it for calories, extracting rich DNA and blueprints.',
    effectText: 'Unlocks Dissect post-engulf choice (+2.5× DNA & node cost discounts).',
    tradeoff: 'Yields genetic knowledge rather than immediate sugar/biomass.',
  },
  {
    id: 'crispr_memory',
    subdomain: 'defence',
    tier: 2,
    col: 1,
    name: 'CRISPR Spacer Array',
    shortName: 'CRISPR Memory',
    cost: 50,
    proteome: 8,
    requires: ['restriction_mod'],
    honesty: 'Established',
    dateStamp: 'perhaps LUCA (Debated)',
    knowledgeGate: 'lytic_phage',
    summary: 'Stores inherited nucleotide spacers from every attacking lineage you survive, guiding Cas nucleases to cut repeat attackers fast.',
    effectText: '+20% base phage defence plus +20% adaptive immunity per repeat hit (up to +70%).',
    tradeoff: 'Requires surviving a first encounter with each attacker lineage.',
  },
  {
    id: 'ribosome_fleet',
    subdomain: 'defence',
    tier: 2,
    col: 2,
    name: 'Expanded Ribosome Fleet & Tags',
    shortName: 'Ribosome Fleet',
    cost: 55,
    proteome: 0,
    requires: ['carotenoid_shield'],
    honesty: 'Established',
    dateStamp: 'pre-LUCA',
    knowledgeGate: 'coccus_cluster',
    summary: 'Duplicates ribosomal RNA operons and adds targeted proteolysis degradation tags, raising total translation bandwidth and recovery speed.',
    effectText: 'Expands proteome budget +35% (100 → 135), +40% ATP repair, +35% biomass growth.',
    tradeoff: 'Larger ribosome pool demands steady nutrition to stay busy.',
  },
  {
    id: 'keep_symbiont',
    subdomain: 'defence',
    tier: 3,
    col: 0,
    name: 'Keep-Not-Digest Endosymbiosis',
    shortName: 'Keep Endosymbiont',
    cost: 85,
    proteome: 10,
    keystone: true,
    requires: ['dissect_sequence'],
    honesty: 'Codon invention',
    honestySub: 'road not taken · Tremblaya / Paulinella',
    dateStamp: 'not taken (<1.6 Ga)',
    knowledgeGate: 'cyanobacterium',
    summary: 'Holds an engulfed cyanobacterium alive inside a protected vacuole rather than digesting it — recreating the ancient threshold of organelle birth.',
    effectText: 'Unlocks Keep post-engulf choice: permanent glowing partner & passive energy.',
    tradeoff: 'Requires capturing a live phototroph while un-walled.',
  },
]);

export const EVOLUTION_NODE_MAP = Object.freeze(
  Object.fromEntries(EVOLUTION_NODES.map((n) => [n.id, n])),
);

export const WEAPON_NODES = Object.freeze(
  EVOLUTION_NODES.filter((n) => Boolean(n.weaponId)),
);

const BASE_PROTEOME_CAP = 100;
const RIBOSOME_FLEET_CAP = 135;
const DIVIDE_DNA_REWARD = 30;
const DIVIDE_RESET_BIOMASS = 15;
const MAX_ENDOSYMBIONTS = 3;
const DNA_BOOST_SOURCES = new Set(['edna', 'lysis', 'scan', 'dissect']);

function hasUnlockAllParam(params) {
  if (params && typeof params.has === 'function') {
    return params.has('unlockall');
  }
  if (typeof location !== 'undefined' && typeof location.search === 'string') {
    try {
      return new URLSearchParams(location.search).has('unlockall');
    } catch {
      return false;
    }
  }
  return false;
}

export class EvolutionSystem {
  constructor({ params = null, initialDna = 35 } = {}) {
    this._listeners = new Map();

    const startUnlocked = new Set();
    for (const node of EVOLUTION_NODES) {
      if (node.startUnlocked) startUnlocked.add(node.id);
    }

    this.state = {
      dna: initialDna,
      totalDnaEarned: initialDna,
      biomass: 0,
      generation: 1,
      form: 'rod',
      wallActive: false,
      equippedWeapon: null,
      unlocked: startUnlocked,
      observed: new Set(),
      endosymbionts: [],
      crisprMemory: {},
      proteomeUsed: 0,
      proteomeCap: BASE_PROTEOME_CAP,
      proteomeRatio: 0,
      overcharmed: false,
      canDivide: false,
      unlockedCount: startUnlocked.size,
      totalNodes: EVOLUTION_NODES.length,
    };

    // Single persistent zero-allocation stats cache (mutated in-place only on discrete state changes).
    this.stats = {
      form: 'rod',
      hasWall: false,
      hasCapsule: false,
      hasOAntigen: false,
      hasCrispr: false,
      hasRestrictionMod: false,
      hasMscL: false,
      hasGrapple: false,
      hasGliding: false,
      hasKinkSwim: false,
      hasReverseFlick: false,
      hasGasVesicles: false,
      hasRedoxSense: false,
      hasUvSense: false,
      hasPredatorChatter: false,
      hasMicrolens: false,
      hasQuorumLux: false,
      canShapeShift: false,
      canEnvelopCells: false,
      canDissect: false,
      canKeepSymbiont: false,
      equippedWeapon: null,

      // Movement & form physics
      speedMul: 1,
      turnMul: 1,
      dragMul: 1,
      tumbleCooldownMul: 1,
      buoyancy: 0,
      formShiftTime: 0.4,
      grappleRange: 0,

      // Proteome & growth
      proteomeUsed: 0,
      proteomeCap: BASE_PROTEOME_CAP,
      proteomePenalty: 0,
      biomassMul: 1,
      dnaYieldMul: 1,

      // Energy & organelles
      uptakeMul: 1,
      reachMul: 1,
      photoRate: 0,
      carboxysomeRate: 0,
      storageMul: 1,
      atpYieldMul: 1,
      lowO2Resilience: 0,
      burstCostMul: 1,
      motorEffMul: 1,
      endosymbiontPower: 0,

      // Combat, defence & UV
      armour: 0,
      fragility: 0,
      uvProtection: 0,
      photolyaseRepair: 0,
      repairRateMul: 1,
      phageExposure: 1,
      phageDefense: 0,
      toxinResistance: 0,
      antiGrab: 0,
      detectionRadiusMul: 1,
      weaponDamageMul: 1,

      // Senses & discovery scanning
      senseRadiusMul: 1,
      scanSpeedMul: 1,
      scanRangeMul: 1,

      // Direct visual descriptors consumed by hero.applyEvolution(evo.stats)
      visuals: {
        form: 'rod',
        hasWall: false,
        hasCapsule: false,
        biolum: 0,
        rhodopsin: 0,
        carotenoid: 0,
        extraFlagella: 0,
        hasSpear: false,
        hasPili: false,
        hasThylakoids: false,
        hasCarboxysomes: false,
        hasMagnetosomes: false,
        hasGasVesicles: false,
        endosymbionts: 0,
      },
    };

    this._recomputeStats();

    if (hasUnlockAllParam(params)) {
      this.unlockAll({ silent: true });
    }
  }

  // --- Event Emitter ---
  on(event, fn) {
    if (typeof fn !== 'function') return () => {};
    let set = this._listeners.get(event);
    if (!set) {
      set = new Set();
      this._listeners.set(event, set);
    }
    set.add(fn);
    return () => this.off(event, fn);
  }

  off(event, fn) {
    const set = this._listeners.get(event);
    if (set) set.delete(fn);
  }

  emit(event, payload) {
    const set = this._listeners.get(event);
    if (!set || set.size === 0) return;
    for (const fn of set) {
      fn(payload);
    }
  }

  // --- Queries ---
  getNode(nodeId) {
    return EVOLUTION_NODE_MAP[nodeId] || null;
  }

  getNodesBySubdomain(subdomainId) {
    return EVOLUTION_NODES.filter((n) => n.subdomain === subdomainId);
  }

  isUnlocked(nodeId) {
    return this.state.unlocked.has(nodeId);
  }

  isObserved(nodeId) {
    return this.state.observed.has(nodeId);
  }

  getNodeCost(nodeId) {
    const node = EVOLUTION_NODE_MAP[nodeId];
    if (!node) return Infinity;
    if (node.cost <= 0) return 0;
    return this.state.observed.has(nodeId)
      ? Math.max(1, Math.round(node.cost * 0.75))
      : node.cost;
  }

  hasPrerequisites(nodeId) {
    const node = EVOLUTION_NODE_MAP[nodeId];
    if (!node) return false;
    for (let i = 0; i < node.requires.length; i++) {
      if (!this.state.unlocked.has(node.requires[i])) return false;
    }
    return true;
  }

  getMissingPrerequisites(nodeId) {
    const node = EVOLUTION_NODE_MAP[nodeId];
    if (!node) return [];
    const missing = [];
    for (let i = 0; i < node.requires.length; i++) {
      const reqId = node.requires[i];
      if (!this.state.unlocked.has(reqId)) missing.push(reqId);
    }
    return missing;
  }

  canUnlock(nodeId) {
    const node = EVOLUTION_NODE_MAP[nodeId];
    if (!node) return false;
    if (this.state.unlocked.has(nodeId)) return false;
    if (!this.hasPrerequisites(nodeId)) return false;
    return this.state.dna >= this.getNodeCost(nodeId);
  }

  getUnlockStatus(nodeId) {
    const node = EVOLUTION_NODE_MAP[nodeId];
    if (!node) {
      return {
        status: 'invalid',
        canUnlock: false,
        cost: Infinity,
        baseCost: Infinity,
        observed: false,
        missingRequires: [],
      };
    }
    const unlocked = this.state.unlocked.has(nodeId);
    const observed = this.state.observed.has(nodeId);
    const cost = this.getNodeCost(nodeId);
    const missingRequires = this.getMissingPrerequisites(nodeId);
    if (unlocked) {
      return {
        status: 'unlocked',
        canUnlock: false,
        cost,
        baseCost: node.cost,
        observed,
        missingRequires: [],
      };
    }
    if (missingRequires.length > 0) {
      return {
        status: 'locked',
        canUnlock: false,
        cost,
        baseCost: node.cost,
        observed,
        missingRequires,
      };
    }
    if (this.state.dna < cost) {
      return {
        status: 'insufficient_dna',
        canUnlock: false,
        cost,
        baseCost: node.cost,
        observed,
        missingRequires: [],
      };
    }
    return {
      status: 'ready',
      canUnlock: true,
      cost,
      baseCost: node.cost,
      observed,
      missingRequires: [],
    };
  }

  getSubdomainProgress(subdomainId) {
    let unlocked = 0;
    let total = 0;
    for (let i = 0; i < EVOLUTION_NODES.length; i++) {
      const n = EVOLUTION_NODES[i];
      if (n.subdomain !== subdomainId) continue;
      total++;
      if (this.state.unlocked.has(n.id)) unlocked++;
    }
    return { unlocked, total };
  }

  getUnlockedWeapons() {
    const list = [];
    for (let i = 0; i < WEAPON_NODES.length; i++) {
      const n = WEAPON_NODES[i];
      if (this.state.unlocked.has(n.id)) list.push(n);
    }
    return list;
  }

  getEquippedWeaponNode() {
    if (!this.state.equippedWeapon) return null;
    return EVOLUTION_NODE_MAP[this.state.equippedWeapon] || null;
  }

  canUseForm(formId) {
    const form = FORM_MAP[formId];
    if (!form) return false;
    if (formId === 'rod') return true;
    if (this.state.wallActive) return false;
    return this.state.unlocked.has('shape_program');
  }

  getCrisprResistance(speciesId) {
    if (!speciesId || !this.state.unlocked.has('crispr_memory')) return 0;
    const hits = this.state.crisprMemory[speciesId] || 0;
    return Math.min(0.7, hits * 0.2);
  }

  // --- Mutations & Actions ---
  addDna(amount, source = 'generic') {
    if (!(amount > 0)) return 0;
    const mul = DNA_BOOST_SOURCES.has(source) ? this.stats.dnaYieldMul : 1;
    const gained = Math.max(1, Math.round(amount * mul));
    this.state.dna += gained;
    this.state.totalDnaEarned += gained;
    this.emit('dna', { delta: gained, dna: this.state.dna, source });
    return gained;
  }

  addBiomass(amount) {
    if (!(amount > 0)) return this.state.biomass;
    const prev = this.state.biomass;
    const scaled = amount * this.stats.biomassMul;
    this.state.biomass = Math.min(100, prev + scaled);
    const wasReady = this.state.canDivide;
    this.state.canDivide = this.state.biomass >= 100;
    this.emit('biomass', {
      delta: this.state.biomass - prev,
      biomass: this.state.biomass,
      canDivide: this.state.canDivide,
      justBecameReady: !wasReady && this.state.canDivide,
    });
    return this.state.biomass;
  }

  revealKnowledge(nodeIdOrList) {
    const ids = Array.isArray(nodeIdOrList) ? nodeIdOrList : [nodeIdOrList];
    const newlyRevealed = [];
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      const node = EVOLUTION_NODE_MAP[id];
      if (!node || this.state.observed.has(id)) continue;
      this.state.observed.add(id);
      newlyRevealed.push(id);
      this.emit('knowledge', {
        nodeId: id,
        node,
        cost: this.getNodeCost(id),
        baseCost: node.cost,
      });
    }
    return newlyRevealed;
  }

  revealBySpecimen(specimenId) {
    if (!specimenId) return [];
    const matched = [];
    for (let i = 0; i < EVOLUTION_NODES.length; i++) {
      if (EVOLUTION_NODES[i].knowledgeGate === specimenId) {
        matched.push(EVOLUTION_NODES[i].id);
      }
    }
    return this.revealKnowledge(matched);
  }

  unlock(nodeId, { free = false, silent = false } = {}) {
    const node = EVOLUTION_NODE_MAP[nodeId];
    if (!node) return false;
    if (this.state.unlocked.has(nodeId)) return false;
    if (!free && !this.hasPrerequisites(nodeId)) return false;

    const cost = free ? 0 : this.getNodeCost(nodeId);
    if (!free && this.state.dna < cost) return false;

    if (cost > 0) {
      this.state.dna -= cost;
    }
    this.state.unlocked.add(nodeId);
    this.state.unlockedCount = this.state.unlocked.size;

    let weaponChanged = false;
    if (node.weaponId && !this.state.equippedWeapon) {
      this.state.equippedWeapon = node.weaponId;
      weaponChanged = true;
    }

    let formChanged = false;
    let prevForm = this.state.form;
    if (nodeId === 'rebuild_wall' && !free) {
      this.state.wallActive = true;
      if (this.state.form !== 'rod') {
        this.state.form = 'rod';
        formChanged = true;
      }
    }

    this._recomputeStats();

    if (!silent) {
      if (cost > 0) {
        this.emit('dna', { delta: -cost, dna: this.state.dna, source: 'unlock', nodeId });
      }
      if (formChanged) {
        this.emit('form', { form: this.state.form, prevForm, stats: this.stats });
      }
      if (weaponChanged) {
        this.emit('weapon', { weaponId: this.state.equippedWeapon, node, stats: this.stats });
      }
      this.emit('unlock', { node, cost, stats: this.stats });
    }
    return true;
  }

  unlockAll({ silent = false } = {}) {
    for (let i = 0; i < EVOLUTION_NODES.length; i++) {
      this.state.unlocked.add(EVOLUTION_NODES[i].id);
    }
    this.state.unlockedCount = this.state.unlocked.size;
    // Keep wall off by default in showcase mode so forms & whole-cell engulfing work right away.
    this.state.wallActive = false;
    if (!this.state.equippedWeapon) {
      this.state.equippedWeapon = 't6ss_spear';
    }
    if (this.state.dna < 500) {
      this.state.dna = 500;
    }
    this._recomputeStats();
    if (!silent) {
      this.emit('unlock', { all: true, stats: this.stats });
    }
    return true;
  }

  setForm(formId) {
    if (!FORM_MAP[formId]) return false;
    if (!this.canUseForm(formId)) {
      const reason = this.state.wallActive
        ? 'Shed Peptidoglycan Wall to change form.'
        : 'Express Morphological Forms to shift shape.';
      this.emit('blocked', { action: 'form', form: formId, reason });
      return false;
    }
    if (this.state.form === formId) return true;
    const prevForm = this.state.form;
    this.state.form = formId;
    this._recomputeStats();
    this.emit('form', { form: formId, prevForm, stats: this.stats });
    return true;
  }

  toggleWall(forceActive) {
    if (!this.state.unlocked.has('rebuild_wall')) return false;
    const next = typeof forceActive === 'boolean' ? forceActive : !this.state.wallActive;
    if (next === this.state.wallActive) return next;

    this.state.wallActive = next;
    let formChanged = false;
    const prevForm = this.state.form;
    if (next && this.state.form !== 'rod') {
      this.state.form = 'rod';
      formChanged = true;
    }
    this._recomputeStats();
    if (formChanged) {
      this.emit('form', { form: 'rod', prevForm, stats: this.stats });
    }
    this.emit('wall', { wallActive: next, stats: this.stats });
    return next;
  }

  equipWeapon(weaponId) {
    const node = EVOLUTION_NODE_MAP[weaponId];
    if (!node || !node.weaponId || !this.state.unlocked.has(weaponId)) return false;
    if (this.state.equippedWeapon === weaponId) return true;
    this.state.equippedWeapon = weaponId;
    this._recomputeStats();
    this.emit('weapon', { weaponId, node, stats: this.stats });
    return true;
  }

  cycleWeapon(step = 1) {
    const unlocked = this.getUnlockedWeapons();
    if (unlocked.length === 0) return null;
    const idx = unlocked.findIndex((n) => n.id === this.state.equippedWeapon);
    const nextIdx = idx < 0
      ? 0
      : (idx + step + unlocked.length) % unlocked.length;
    const target = unlocked[nextIdx];
    this.equipWeapon(target.id);
    return target.id;
  }

  divide({ force = false } = {}) {
    if (!force && this.state.biomass < 100) return null;
    this.state.biomass = DIVIDE_RESET_BIOMASS;
    this.state.canDivide = false;
    this.state.generation += 1;
    const dnaAwarded = this.addDna(DIVIDE_DNA_REWARD, 'divide');
    const payload = {
      generation: this.state.generation,
      dnaAwarded,
      biomass: this.state.biomass,
      stats: this.stats,
    };
    this.emit('divide', payload);
    return payload;
  }

  addEndosymbiont(speciesId = 'cyanobacterium') {
    if (this.state.endosymbionts.length >= MAX_ENDOSYMBIONTS) {
      // Already at living symbiont capacity: award a clean genetic dividend instead of silently dropping.
      this.addDna(20, 'symbiont');
      return this.state.endosymbionts.length;
    }
    this.state.endosymbionts.push(speciesId);
    this._recomputeStats();
    this.emit('symbiont', {
      speciesId,
      count: this.state.endosymbionts.length,
      endosymbionts: this.state.endosymbionts,
      stats: this.stats,
    });
    return this.state.endosymbionts.length;
  }

  recordCrisprHit(speciesId) {
    if (!speciesId || !this.state.unlocked.has('crispr_memory')) return 0;
    const prev = this.state.crisprMemory[speciesId] || 0;
    const next = Math.min(4, prev + 1);
    this.state.crisprMemory[speciesId] = next;
    const resistance = this.getCrisprResistance(speciesId);
    this._recomputeStats();
    this.emit('crispr', { speciesId, spacers: next, resistance });
    return resistance;
  }

  getSummary() {
    return {
      dna: this.state.dna,
      biomass: this.state.biomass,
      generation: this.state.generation,
      form: this.state.form,
      wallActive: this.state.wallActive,
      equippedWeapon: this.state.equippedWeapon,
      proteomeUsed: this.state.proteomeUsed,
      proteomeCap: this.state.proteomeCap,
      overcharmed: this.state.overcharmed,
      proteomePenalty: this.stats.proteomePenalty,
      unlockedCount: this.state.unlockedCount,
      totalNodes: this.state.totalNodes,
      endosymbiontCount: this.state.endosymbionts.length,
    };
  }

  // Recomputes all cached mechanical & visual stats in-place (zero allocations).
  _recomputeStats() {
    const u = this.state.unlocked;
    const has = (id) => u.has(id);

    // 1. Proteome budget
    let proteomeUsed = 0;
    for (let i = 0; i < EVOLUTION_NODES.length; i++) {
      const n = EVOLUTION_NODES[i];
      if (!u.has(n.id)) continue;
      // Wall only claims its structural proteome share when actively rebuilt.
      if (n.id === 'rebuild_wall' && !this.state.wallActive) continue;
      proteomeUsed += n.proteome;
    }
    const proteomeCap = has('ribosome_fleet') ? RIBOSOME_FLEET_CAP : BASE_PROTEOME_CAP;
    const excess = Math.max(0, proteomeUsed - proteomeCap);
    // Honest mild overcharm tax (capped at 28% so heavy showcase builds stay responsive).
    const proteomePenalty = excess > 0
      ? Math.min(0.28, (excess / proteomeCap) * 0.22)
      : 0;

    this.state.proteomeUsed = proteomeUsed;
    this.state.proteomeCap = proteomeCap;
    this.state.proteomeRatio = proteomeUsed / proteomeCap;
    this.state.overcharmed = excess > 0;
    this.state.unlockedCount = u.size;

    const hasWall = has('rebuild_wall') && this.state.wallActive;
    const form = hasWall ? 'rod' : this.state.form;
    this.state.form = form;

    // 2. Form baselines
    let speedMul = 1.0;
    let turnMul = 1.0;
    let dragMul = 1.0;
    let reachMul = 1.0;
    let uptakeMul = 1.0;
    let armour = 0.0;
    let fragility = 0.0;
    let antiGrab = 0.0;
    let weaponDamageMul = 1.0;
    let formPhotoMul = 1.0;
    let formScanSpeedBonus = 0.0;
    let formScanRangeBonus = 0.0;
    let formGrappleBonus = 0.0;

    if (form === 'sphere') {
      speedMul *= 0.68;
      turnMul *= 0.92;
      dragMul *= 0.90;
      reachMul *= 0.75;
      uptakeMul *= 0.85;
      armour += 0.28;
      antiGrab += 0.45;
      if (has('spherical_microlens')) {
        formPhotoMul = 1.5;
        formScanSpeedBonus = 0.65;
        formScanRangeBonus = 0.55;
      }
    } else if (form === 'sheet') {
      speedMul *= 0.82;
      turnMul *= 0.88;
      dragMul *= 1.30;
      reachMul *= 1.30;
      uptakeMul *= 1.25;
      formPhotoMul = 1.2;
    } else if (form === 'tendril') {
      speedMul *= 0.96;
      turnMul *= 1.35;
      dragMul *= 0.94;
      reachMul *= 1.45;
      armour -= 0.15;
      fragility += 0.20;
      weaponDamageMul *= 0.72;
      formGrappleBonus = 3.0;
    }

    // 3. Movement nodes
    let tumbleCooldownMul = 1.0;
    let buoyancy = 0;
    let burstCostMul = 1.0;
    let motorEffMul = 1.0;
    let detectionRadiusMul = 1.0;
    let phageExposure = 1.0;

    if (has('motor_array')) {
      speedMul *= 1.22;
      turnMul *= 1.25;
      detectionRadiusMul *= 1.20;
      phageExposure += 0.20;
    }
    if (has('reverse_flick')) {
      turnMul *= 1.20;
      tumbleCooldownMul *= 0.55;
      antiGrab += 0.15;
    }
    if (has('kink_swimming')) {
      speedMul *= 1.20;
      turnMul *= 1.25;
      dragMul *= 0.85;
      burstCostMul *= 0.85;
    }
    if (has('gliding_motility')) {
      detectionRadiusMul *= 0.65;
      motorEffMul *= 1.15;
    }
    if (has('gas_vesicles')) {
      buoyancy = 1.0;
    }

    // 4. Membrane nodes
    let toxinResistance = 0.0;
    let phageDefense = 0.0;
    let uvProtection = 0.0;
    let repairRateMul = 1.0;
    let biomassMul = 1.0;
    let formShiftTime = 0.4;

    if (has('excess_membrane')) {
      reachMul *= 1.35;
      biomassMul *= 1.15;
      repairRateMul *= 1.15;
      armour -= 0.05;
      fragility += 0.08;
    }
    if (has('mscl_valves')) {
      armour += 0.12;
      toxinResistance += 0.20;
    }
    if (has('hopanoid_stiffener')) {
      armour += 0.30;
      uvProtection += 0.20;
      toxinResistance += 0.20;
      formShiftTime = 0.75;
    }
    if (has('porin_enrichment')) {
      uptakeMul *= 1.65;
      phageExposure += 0.25;
    }
    if (has('o_antigen_remodel')) {
      detectionRadiusMul *= 0.65;
      phageExposure -= 0.35;
      phageDefense += 0.25;
      antiGrab += 0.20;
    }
    if (has('capsule_cloak')) {
      speedMul *= 0.92;
      dragMul *= 1.12;
      uptakeMul *= 0.88;
      reachMul *= 0.85;
      armour += 0.18;
      phageExposure -= 0.45;
      phageDefense += 0.40;
      antiGrab += 0.35;
    }
    if (hasWall) {
      speedMul *= 1.20;
      motorEffMul *= 1.15;
      armour += 0.42;
      fragility = Math.max(0, fragility - 0.15);
      weaponDamageMul *= 1.10;
    }

    // 5. Organelles & Bioenergetics
    let storageMul = 1.0;
    let atpYieldMul = 1.0;
    let lowO2Resilience = 0.0;
    let photoRate = 0.0;
    let carboxysomeRate = 0.0;
    let photolyaseRepair = 0.0;

    if (has('atp_synthase_gear')) {
      atpYieldMul *= 1.25;
      lowO2Resilience += 0.35;
      burstCostMul *= 0.85;
      motorEffMul *= 1.12;
    }
    if (has('storage_granules')) {
      storageMul *= 1.45;
      lowO2Resilience += 0.20;
      dragMul *= 1.05;
    }
    if (has('proteorhodopsin')) {
      photoRate += 0.55;
      burstCostMul *= 0.92;
    }
    if (has('thylakoid_centre')) {
      photoRate += 1.15;
    }
    if (has('carboxysome')) {
      carboxysomeRate += 0.35;
    }
    if (has('photolyase')) {
      photolyaseRepair = 1.0;
      uvProtection += 0.15;
      repairRateMul *= 1.30;
    }

    // 6. Weapons passive contributions
    if (has('tethered_hydrolase')) {
      uptakeMul *= 1.20;
      weaponDamageMul *= 1.15;
    }
    const hasPili = has('pili_grapple') || has('flagellar_harpoon');
    let grappleRange = 0;
    if (has('flagellar_harpoon')) grappleRange = 16 + formGrappleBonus;
    else if (has('pili_grapple')) grappleRange = 12 + formGrappleBonus;

    // 7. Senses & Signaling
    let senseRadiusMul = 1.0;
    let scanSpeedMul = 1.0;
    let scanRangeMul = 1.0;
    let dnaYieldMul = 1.0;

    if (has('nutrient_noses')) {
      senseRadiusMul *= 2.0;
    }
    if (has('uv_thermosense')) {
      uvProtection += 0.10;
    }
    if (has('e_dna_resonance')) {
      dnaYieldMul *= 1.50;
      senseRadiusMul *= 1.35;
      scanSpeedMul += 0.15;
    }
    if (has('predator_chatter')) {
      scanSpeedMul += 0.30;
      scanRangeMul += 0.35;
    }
    if (has('spherical_microlens')) {
      scanSpeedMul += form === 'sphere' ? formScanSpeedBonus : 0.25;
      scanRangeMul += form === 'sphere' ? formScanRangeBonus : 0.25;
    }
    if (has('quorum_lux')) {
      detectionRadiusMul *= 1.20;
    }

    // 8. Defence, Endocytosis & Genome
    if (has('dissect_sequence')) {
      dnaYieldMul *= 1.20;
    }
    if (has('restriction_mod')) {
      phageDefense += 0.35;
      phageExposure -= 0.25;
      toxinResistance += 0.35;
      dnaYieldMul *= 0.90;
    }
    if (has('crispr_memory')) {
      phageDefense += 0.20;
    }
    if (has('carotenoid_shield')) {
      uvProtection += 0.75;
      detectionRadiusMul *= 1.15;
    }
    if (has('ribosome_fleet')) {
      repairRateMul *= 1.40;
      biomassMul *= 1.35;
    }

    // 9. Living Endosymbionts (from Keep-Not-Digest)
    const symCount = this.state.endosymbionts.length;
    const endosymbiontPower = symCount * 0.45;
    if (symCount > 0) {
      photoRate += symCount * 0.45;
      carboxysomeRate += symCount * 0.12;
      repairRateMul *= 1 + symCount * 0.08;
    }

    // Apply form phototrophy multiplier & proteome overcharm penalty
    photoRate *= formPhotoMul;
    speedMul *= 1 - proteomePenalty * 0.65;
    biomassMul *= 1 - proteomePenalty;

    // 10. Write in-place to persistent stats object
    const s = this.stats;
    s.form = form;
    s.hasWall = hasWall;
    s.hasCapsule = has('capsule_cloak');
    s.hasOAntigen = has('o_antigen_remodel');
    s.hasCrispr = has('crispr_memory');
    s.hasRestrictionMod = has('restriction_mod');
    s.hasMscL = has('mscl_valves');
    s.hasGrapple = hasPili;
    s.hasGliding = has('gliding_motility');
    s.hasKinkSwim = has('kink_swimming');
    s.hasReverseFlick = has('reverse_flick');
    s.hasGasVesicles = has('gas_vesicles');
    s.hasRedoxSense = has('redox_o2_sense');
    s.hasUvSense = has('uv_thermosense');
    s.hasPredatorChatter = has('predator_chatter');
    s.hasMicrolens = has('spherical_microlens');
    s.hasQuorumLux = has('quorum_lux');
    s.canShapeShift = has('shape_program') && !hasWall;
    s.canEnvelopCells = has('whole_cell_swallow') && !hasWall;
    s.canDissect = has('dissect_sequence');
    s.canKeepSymbiont = has('keep_symbiont');
    s.equippedWeapon = this.state.equippedWeapon;

    s.speedMul = Math.max(0.45, Number(speedMul.toFixed(3)));
    s.turnMul = Math.max(0.5, Number(turnMul.toFixed(3)));
    s.dragMul = Math.max(0.5, Number(dragMul.toFixed(3)));
    s.tumbleCooldownMul = Math.max(0.35, Number(tumbleCooldownMul.toFixed(3)));
    s.buoyancy = buoyancy;
    s.formShiftTime = formShiftTime;
    s.grappleRange = grappleRange;

    s.proteomeUsed = proteomeUsed;
    s.proteomeCap = proteomeCap;
    s.proteomePenalty = Number(proteomePenalty.toFixed(3));
    s.biomassMul = Math.max(0.5, Number(biomassMul.toFixed(3)));
    s.dnaYieldMul = Number(dnaYieldMul.toFixed(3));

    s.uptakeMul = Math.max(0.5, Number(uptakeMul.toFixed(3)));
    s.reachMul = Math.max(0.5, Number(reachMul.toFixed(3)));
    s.photoRate = Number(photoRate.toFixed(3));
    s.carboxysomeRate = Number(carboxysomeRate.toFixed(3));
    s.storageMul = Number(storageMul.toFixed(3));
    s.atpYieldMul = Number(atpYieldMul.toFixed(3));
    s.lowO2Resilience = Math.min(0.85, Number(lowO2Resilience.toFixed(3)));
    s.burstCostMul = Math.max(0.45, Number(burstCostMul.toFixed(3)));
    s.motorEffMul = Number(motorEffMul.toFixed(3));
    s.endosymbiontPower = Number(endosymbiontPower.toFixed(3));

    s.armour = Math.max(0, Math.min(0.85, Number(armour.toFixed(3))));
    s.fragility = Math.max(0, Math.min(0.35, Number(fragility.toFixed(3))));
    s.uvProtection = Math.max(0, Math.min(0.95, Number(uvProtection.toFixed(3))));
    s.photolyaseRepair = photolyaseRepair;
    s.repairRateMul = Number(repairRateMul.toFixed(3));
    s.phageExposure = Math.max(0.15, Number(phageExposure.toFixed(3)));
    s.phageDefense = Math.max(0, Math.min(0.92, Number(phageDefense.toFixed(3))));
    s.toxinResistance = Math.max(0, Math.min(0.85, Number(toxinResistance.toFixed(3))));
    s.antiGrab = Math.max(0, Math.min(0.90, Number(antiGrab.toFixed(3))));
    s.detectionRadiusMul = Math.max(0.35, Number(detectionRadiusMul.toFixed(3)));
    s.weaponDamageMul = Math.max(0.5, Number(weaponDamageMul.toFixed(3)));

    s.senseRadiusMul = Number(senseRadiusMul.toFixed(3));
    s.scanSpeedMul = Number(scanSpeedMul.toFixed(3));
    s.scanRangeMul = Number(scanRangeMul.toFixed(3));

    // Visual traits consumed directly by hero.applyEvolution(evo.stats)
    const v = s.visuals;
    v.form = form;
    v.hasWall = hasWall;
    v.hasCapsule = has('capsule_cloak');
    v.biolum = has('quorum_lux') ? 1.0 : (symCount > 0 ? 0.25 : 0);
    v.rhodopsin = has('proteorhodopsin') ? 1.0 : 0;
    v.carotenoid = has('carotenoid_shield') ? 1.0 : 0;
    v.extraFlagella = (has('motor_array') ? 4 : 0) + (has('flagellar_harpoon') ? 2 : 0);
    v.hasSpear = has('t6ss_spear');
    v.hasPili = hasPili;
    v.hasThylakoids = has('thylakoid_centre');
    v.hasCarboxysomes = has('carboxysome');
    v.hasMagnetosomes = has('gas_vesicles');
    v.hasGasVesicles = has('gas_vesicles');
    v.endosymbionts = symCount;
  }
}
