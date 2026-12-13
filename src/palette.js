// Colours. Luminous wet-mount oblique microscopy: deep jewel-toned optical water by day and
// dark-field bioluminescence by night, with naturalistic translucent biochemical pigments inside
// the cell. No cartoon outlines: forms separate by refractive edge relief, SSS, depth and light.

// The cell's structures. Naturalistic wet-mount biochemical pigments that stay distinct and
// luminous against deep glacial-teal water.
export const ORGANELLE = {
  jelly: 0xd4ece6, // outer envelope: clear sea-glass bilayer
  jellyDepth: 0x4f9991, // optical colour light takes passing through the lipid-gel envelope
  jellyGlow: 0xf0a67a, // warm subsurface light transmitted through the cell
  innerMembrane: 0x4ba89b,
  cytosol: 0x6494c9, // subtle free cytosolic proteins
  dna: 0xd99b38, // warm chromatin ochre
  plasmid: 0xd96882, // muted rose-coral supercoiled DNA ring
  ribosome: 0x8768c9, // soft amethyst ribonucleoprotein
  mrna: 0xa488db, // delicate translucent mRNA strand
  glycogen: 0xe6c873, // warm translucent honey-starch rosette
  polyphosphate: 0x7a62bd, // opalescent violet-pearl granule
  receptor: 0x32a8c2, // sensory teal-cyan chemoreceptor lattice
  complexI: 0xd96452, // NADH dehydrogenase I
  sdh: 0xde8e36, // succinate dehydrogenase (complex II)
  bo3: 0xc43f63, // cytochrome bo3 oxidase
  // ATP synthase and glucose transporters keep >=45 deg off ATP's gold and >=25 deg off every
  // saturated metabolite bead hue (verified by test/metabolism.test.mjs): orchid violet (~287 deg)
  // round a jade-teal rotor, and natural leaf-emerald (~105 deg).
  atpSynthase: 0xa454ba,
  atpRotor: 0x2ba88c,
  pts: 0x63b548, // glucose transporter (PTS)
  motor: 0x2ba88c,
  flagellum: 0xc2dfd8, // translucent pearlescent protein opal
  vesicle: 0xde8eb2,
};

// Metabolites and ions: subtle refractive biochemical beads that travel the energy route.
export const METABOLITE = {
  glucose: 0xe8bc38,
  g6p: 0xe3a234,
  triose: 0xde8632,
  pyruvate: 0xd96b2e,
  acetylCoA: 0xd14b38,
  tca: 0xc93c78,
  nadh: 0x3b7de0,
  qh2: 0x7b5cde,
  proton: 0x24b4cf,
  atp: 0xe8b228,
  oxygen: 0x64a8e6,
  co2: 0x8496a6,
  water: 0x94cee8,
  aminoAcid: 0x36b55d,
  ferment: 0x96a13e,
  protein: 0xd97d8e, // food: translucent peptide floc
  glycogenFood: 0xe6c873, // food: honey-ivory glycogen rosette
};

export const BRAND = {
  plum: 0x5e3a8c,
  mint: 0x2a9d84,
  paper: 0xf2efe9,
  mintOnPlum: 0x86dcc6,
  ink: 0x2b2340,
};

// The drop: sunlit sea-foam meniscus overhead, clear aquamarine-jade wet-mount body, deep shadowed
// botanical teal below.
export const WATER = {
  surface: 0xbce8de, // luminous meniscus overhead
  light: 0x6ab3ad,
  mid: 0x3b7d80,
  deep: 0x184b52,
  haze: 0x5a9999,
  sun: 0xffe9b8,
  fog: 0x3b7d80,
  dust: 0xbce0dc, // suspended pale organic colloids
  glint: 0xfff8eb, // refractive micro-sparkles
  shaft: 0xffe8ba, // warm sunlit Tyndall beams
};
