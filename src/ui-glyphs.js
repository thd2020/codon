// Shared procedural SVG artwork library for Codon's Visual-First UI.
// Zero dependencies, zero DOM assumptions, works identically in browser & headless Node.
// Designed for luminous dark-field optical glass chrome (no heavy SVG filters).

let _uidSeq = 0;

function wrapSvg(body, size, viewBox, cls = 'ui-glyph') {
  const s = Number.isFinite(size) ? size : 48;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${s}" height="${s}" class="${cls}" aria-hidden="true">${body}</svg>`;
}

// ============================================================================
// 1. 48 UNIQUE BIOLOGICAL NODE GLYPHS (48x48 viewBox)
//    Every node ID in src/evolution.js has its own multi-layered illustration:
//    translucent biological fills + inner glow accents + crisp anatomical strokes.
// ============================================================================
const NODE_GLYPHS = Object.freeze({
  // --------------------------------------------------------------------------
  // MOVEMENT — Locomotion & Morphology (jade #6ad4bc, cyan #82d4e2, amber #e5ba62)
  // --------------------------------------------------------------------------
  flagellar_bundle: `
    <circle cx="13" cy="24" r="9.5" fill="#6ad4bc" opacity="0.14"/>
    <rect x="6" y="18.5" width="12" height="11" rx="5.5" fill="#18524c" stroke="#6ad4bc" stroke-width="1.8"/>
    <circle cx="12" cy="24" r="2.6" fill="#82d4e2" opacity="0.55"/>
    <circle cx="18" cy="21" r="1.8" fill="#e5ba62"/>
    <circle cx="18" cy="24" r="2" fill="#6ad4bc"/>
    <circle cx="18" cy="27" r="1.8" fill="#e5ba62"/>
    <path d="M19.5 21 C24 14, 28 24, 33 18 C37 13, 40 21, 43 18" fill="none" stroke="#82d4e2" stroke-width="2" stroke-linecap="round"/>
    <path d="M19.5 24 C25 19, 28 29, 34 24 C38 20, 41 27, 44 24" fill="none" stroke="#6ad4bc" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M19.5 27 C24 33, 29 24, 34 30 C38 34, 41 27, 43 30" fill="none" stroke="#8ff5e0" stroke-width="1.8" stroke-linecap="round" opacity="0.85"/>
    <path d="M23 13 C28 11, 34 11, 39 13" fill="none" stroke="#6ad4bc" stroke-width="1.1" stroke-dasharray="2.5 3" opacity="0.55"/>
  `,

  motor_array: `
    <ellipse cx="24" cy="24" rx="11" ry="7.5" fill="#6ad4bc" opacity="0.18" stroke="#6ad4bc" stroke-width="1.8"/>
    <ellipse cx="24" cy="24" rx="6.5" ry="3.8" fill="#82d4e2" opacity="0.22"/>
    <circle cx="13.5" cy="24" r="2.2" fill="#e5ba62" stroke="#0b1a24" stroke-width="0.9"/>
    <circle cx="34.5" cy="24" r="2.2" fill="#e5ba62" stroke="#0b1a24" stroke-width="0.9"/>
    <circle cx="18.5" cy="17.2" r="2" fill="#6ad4bc"/>
    <circle cx="29.5" cy="17.2" r="2" fill="#6ad4bc"/>
    <circle cx="18.5" cy="30.8" r="2" fill="#6ad4bc"/>
    <circle cx="29.5" cy="30.8" r="2" fill="#6ad4bc"/>
    <path d="M11.5 24 C8 21, 6 27, 4 24" fill="none" stroke="#82d4e2" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M36.5 24 C40 21, 42 27, 44 24" fill="none" stroke="#82d4e2" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M18 15.2 C16 11, 20 9, 17 5.5" fill="none" stroke="#6ad4bc" stroke-width="1.7" stroke-linecap="round"/>
    <path d="M30 15.2 C32 11, 28 9, 31 5.5" fill="none" stroke="#6ad4bc" stroke-width="1.7" stroke-linecap="round"/>
    <path d="M18 32.8 C16 37, 20 39, 17 42.5" fill="none" stroke="#6ad4bc" stroke-width="1.7" stroke-linecap="round"/>
    <path d="M30 32.8 C32 37, 28 39, 31 42.5" fill="none" stroke="#6ad4bc" stroke-width="1.7" stroke-linecap="round"/>
  `,

  shape_program: `
    <circle cx="24" cy="24" r="15" fill="none" stroke="#6ad4bc" stroke-width="1.1" stroke-dasharray="3 3" opacity="0.45"/>
    <rect x="8" y="10" width="12.5" height="6.2" rx="3.1" fill="#6ad4bc" opacity="0.3" stroke="#6ad4bc" stroke-width="1.6"/>
    <circle cx="34.5" cy="13.5" r="5.5" fill="#82d4e2" opacity="0.28" stroke="#82d4e2" stroke-width="1.6"/>
    <path d="M8 34.5 C10 29.5, 16 29, 19.5 31.5 C21.5 33, 20.5 37.5, 15 38 C10.5 38.5, 7 37, 8 34.5 Z" fill="#b394e6" opacity="0.3" stroke="#b394e6" stroke-width="1.6"/>
    <path d="M27.5 37.5 C30 31.5, 33.5 35.5, 36.5 31 C38.5 28.5, 41 30.5, 42 32" fill="none" stroke="#e5ba62" stroke-width="2.8" stroke-linecap="round"/>
    <circle cx="24" cy="24" r="3.4" fill="#0d2230" stroke="#8ff5e0" stroke-width="1.5"/>
    <circle cx="24" cy="24" r="1.4" fill="#e5ba62"/>
  `,

  pili_grapple: `
    <path d="M33 7 C38 11, 41 16, 40 22" fill="none" stroke="#9be3b8" stroke-width="3.5" stroke-linecap="round" opacity="0.35"/>
    <path d="M33 7 C38 11, 41 16, 40 22" fill="none" stroke="#9be3b8" stroke-width="1.5" stroke-linecap="round"/>
    <circle cx="11" cy="36" r="7" fill="#6ad4bc" opacity="0.22" stroke="#6ad4bc" stroke-width="1.8"/>
    <circle cx="15.5" cy="31.5" r="2.4" fill="#0d2230" stroke="#e5ba62" stroke-width="1.6"/>
    <line x1="17.2" y1="29.8" x2="34.5" y2="12.5" stroke="#82d4e2" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M30.5 11.5 L36.5 10.5 L35.5 16.5" fill="none" stroke="#e5ba62" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M23 27 L21 21 L27 23" fill="none" stroke="#6ad4bc" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.85"/>
    <circle cx="36" cy="11" r="2.2" fill="#e5ba62"/>
  `,

  reverse_flick: `
    <circle cx="22" cy="24" r="14" fill="#6ad4bc" opacity="0.09"/>
    <path d="M9 36 C11 28, 16 25, 22 24" fill="none" stroke="#6ad4bc" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="22" cy="24" r="4.2" fill="#e5ba62" opacity="0.3" stroke="#e5ba62" stroke-width="1.8"/>
    <circle cx="22" cy="24" r="1.6" fill="#fff3c4"/>
    <path d="M25.5 21.5 C30 16, 34 19, 39 11" fill="none" stroke="#82d4e2" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M34 11 L39.5 10.5 L39.2 16" fill="none" stroke="#82d4e2" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M13 18 A12 12 0 0 1 32 14" fill="none" stroke="#e5ba62" stroke-width="1.5" stroke-dasharray="3 2.5" stroke-linecap="round"/>
    <path d="M12.5 14 L12.5 18.5 L17 18.5" fill="none" stroke="#e5ba62" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
  `,

  kink_swimming: `
    <path d="M6 28 C11 16, 16 16, 20 26 C24 36, 29 36, 33 23 C36 14, 40 16, 43 21" fill="none" stroke="#6ad4bc" stroke-width="7" stroke-linecap="round" opacity="0.22"/>
    <path d="M6 28 C11 16, 16 16, 20 26 C24 36, 29 36, 33 23 C36 14, 40 16, 43 21" fill="none" stroke="#6ad4bc" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M7 27.5 C11.5 17.5, 16 17.5, 20 26 C24 34.5, 29 34.5, 33 23 C36 15.5, 39.5 17, 42.5 21" fill="none" stroke="#b6fff0" stroke-width="1.2" stroke-dasharray="3 3" stroke-linecap="round"/>
    <circle cx="20" cy="26" r="2.3" fill="#e5ba62"/>
    <circle cx="33" cy="23" r="2.3" fill="#e5ba62"/>
    <path d="M36 33 L41 30 L36 27" fill="none" stroke="#82d4e2" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M31 33 L36 30 L31 27" fill="none" stroke="#82d4e2" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" opacity="0.6"/>
  `,

  gliding_motility: `
    <path d="M5 35 Q24 31, 43 35" fill="none" stroke="#6ad4bc" stroke-width="2.2" stroke-linecap="round" opacity="0.65"/>
    <path d="M7 38.5 Q24 35, 41 38.5" fill="none" stroke="#6ad4bc" stroke-width="1.1" stroke-dasharray="3 3" opacity="0.35"/>
    <path d="M11 24 C11 17.5, 35 17.5, 37 24 C37 27.5, 11 27.5, 11 24 Z" fill="#6ad4bc" opacity="0.25" stroke="#6ad4bc" stroke-width="1.8"/>
    <line x1="16" y1="27" x2="14" y2="33" stroke="#e5ba62" stroke-width="1.8" stroke-linecap="round"/>
    <line x1="21.5" y1="27.3" x2="20.5" y2="32.8" stroke="#e5ba62" stroke-width="1.8" stroke-linecap="round"/>
    <line x1="27" y1="27.3" x2="27.5" y2="32.8" stroke="#e5ba62" stroke-width="1.8" stroke-linecap="round"/>
    <line x1="32.5" y1="27" x2="34.5" y2="33" stroke="#e5ba62" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="14" cy="33" r="1.4" fill="#82d4e2"/>
    <circle cx="20.5" cy="32.8" r="1.4" fill="#82d4e2"/>
    <circle cx="27.5" cy="32.8" r="1.4" fill="#82d4e2"/>
    <circle cx="34.5" cy="33" r="1.4" fill="#82d4e2"/>
    <path d="M15 13 L28 13 M25 10.5 L28.5 13 L25 15.5" fill="none" stroke="#82d4e2" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.8"/>
  `,

  gas_vesicles: `
    <path d="M18 9 L23 19 L18 29 L13 19 Z" fill="#bdf7ee" opacity="0.32" stroke="#8ff5e0" stroke-width="1.6" stroke-linejoin="round"/>
    <line x1="14.5" y1="16" x2="21.5" y2="16" stroke="#bdf7ee" stroke-width="0.9" opacity="0.7"/>
    <line x1="14" y1="19" x2="22" y2="19" stroke="#bdf7ee" stroke-width="0.9" opacity="0.7"/>
    <line x1="14.5" y1="22" x2="21.5" y2="22" stroke="#bdf7ee" stroke-width="0.9" opacity="0.7"/>
    <path d="M29 12 L33.5 21 L29 30 L24.5 21 Z" fill="#82d4e2" opacity="0.28" stroke="#82d4e2" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M10 14 L13 10 L16 14" fill="none" stroke="#6ad4bc" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M11 36 Q24 41, 37 36" fill="none" stroke="#8fb8ff" stroke-width="1.1" stroke-dasharray="2.5 2.5" opacity="0.65"/>
    <polygon points="13,34 15.5,36 13,38 10.5,36" fill="#8fb8ff" stroke="#d8e8ff" stroke-width="1"/>
    <polygon points="18.5,35.5 21,37.5 18.5,39.5 16,37.5" fill="#8fb8ff" stroke="#d8e8ff" stroke-width="1"/>
    <polygon points="24,36 26.5,38 24,40 21.5,38" fill="#8fb8ff" stroke="#d8e8ff" stroke-width="1"/>
    <polygon points="29.5,35.5 32,37.5 29.5,39.5 27,37.5" fill="#8fb8ff" stroke="#d8e8ff" stroke-width="1"/>
    <polygon points="35,34 37.5,36 35,38 32.5,36" fill="#8fb8ff" stroke="#d8e8ff" stroke-width="1"/>
  `,

  // --------------------------------------------------------------------------
  // MEMBRANE — Cell Membrane & Envelope (sea-glass #6ad4bc, ice #9df5e8, amber #e5ba62)
  // --------------------------------------------------------------------------
  naked_jelly: `
    <path d="M12 20 C11 12, 20 9, 28 11 C36 13, 40 19, 38 27 C36 35, 28 39, 19 37 C11 35, 9 28, 12 20 Z" fill="#6ad4bc" opacity="0.18" stroke="#6ad4bc" stroke-width="2"/>
    <path d="M16 21 C15.5 15.5, 21.5 13.5, 27.5 15 C33 16.5, 35 21, 33.5 26.5 C32 32, 26.5 34.5, 20 33 C14.5 31.8, 14 26.5, 16 21 Z" fill="#9df5e8" opacity="0.15" stroke="#9df5e8" stroke-width="1.3" stroke-dasharray="3 2.5"/>
    <path d="M19 16.5 C23 15, 28 16, 30.5 19" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" opacity="0.5"/>
    <circle cx="23" cy="25" r="3" fill="#6ad4bc" opacity="0.45"/>
  `,

  excess_membrane: `
    <path d="M10 24 C8 16, 14 11, 20 13 C23 8, 31 9, 32 15 C38 16, 41 23, 37 29 C40 34, 34 39, 28 37 C23 41, 15 39, 14 33 C8 32, 7 27, 10 24 Z" fill="#6ad4bc" opacity="0.2" stroke="#6ad4bc" stroke-width="1.9"/>
    <path d="M15 24 C14 19, 18.5 16.5, 22.5 17.5 C25 14.5, 29.5 15.5, 30 19 C34 20, 35 24.5, 32.5 28 C33.5 31.5, 29.5 34, 26 32.5 C22.5 35, 18 33.5, 17.5 29.5 C14.5 29, 14 26, 15 24 Z" fill="#9df5e8" opacity="0.18" stroke="#9df5e8" stroke-width="1.2"/>
    <circle cx="38" cy="11" r="3.2" fill="#6ad4bc" opacity="0.3" stroke="#9df5e8" stroke-width="1.3"/>
    <circle cx="11" cy="38" r="2.4" fill="#e5ba62" opacity="0.65"/>
  `,

  mscl_valves: `
    <path d="M5 24 L13 24 M35 24 L43 24" stroke="#6ad4bc" stroke-width="2.6" stroke-linecap="round" opacity="0.65"/>
    <circle cx="24" cy="24" r="11" fill="#102b38" stroke="#6ad4bc" stroke-width="1.8"/>
    <path d="M24 14 L27.5 21 L24 22.5 L20.5 21 Z" fill="#6ad4bc" opacity="0.7"/>
    <path d="M33.5 20.8 L27.2 24.8 L25.5 22 L28 18 Z" fill="#82d4e2" opacity="0.7"/>
    <path d="M30 32.2 L25 27.2 L27 24.5 L32 26.8 Z" fill="#6ad4bc" opacity="0.7"/>
    <path d="M18 32.2 L16 26.8 L21 24.5 L23 27.2 Z" fill="#82d4e2" opacity="0.7"/>
    <path d="M14.5 20.8 L20 18 L22.5 22 L20.8 24.8 Z" fill="#6ad4bc" opacity="0.7"/>
    <circle cx="24" cy="24" r="3.4" fill="#82d4e2" opacity="0.55" stroke="#ffffff" stroke-width="1.1"/>
    <path d="M9 17 L6 20 L9 23 M39 17 L42 20 L39 23" fill="none" stroke="#e5ba62" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="24" cy="9" r="1.8" fill="#82d4e2"/>
    <circle cx="24" cy="39" r="1.8" fill="#82d4e2"/>
  `,

  porin_enrichment: `
    <path d="M5 27 Q24 21, 43 27" fill="none" stroke="#6ad4bc" stroke-width="4.5" opacity="0.28" stroke-linecap="round"/>
    <rect x="9" y="19" width="7.5" height="12" rx="3.4" fill="#143942" stroke="#6ad4bc" stroke-width="1.7"/>
    <rect x="20.2" y="17.5" width="7.6" height="13" rx="3.5" fill="#143942" stroke="#82d4e2" stroke-width="1.8"/>
    <rect x="31.5" y="19" width="7.5" height="12" rx="3.4" fill="#143942" stroke="#6ad4bc" stroke-width="1.7"/>
    <polygon points="24,7 27,8.8 27,12.2 24,14 21,12.2 21,8.8" fill="#e5ba62" stroke="#fff2bd" stroke-width="1"/>
    <polygon points="13,34 15.5,35.5 15.5,38.5 13,40 10.5,38.5 10.5,35.5" fill="#e5ba62" opacity="0.85"/>
    <polygon points="35,34 37.5,35.5 37.5,38.5 35,40 32.5,38.5 32.5,35.5" fill="#e5ba62" opacity="0.85"/>
    <path d="M24 20 L24 36 M21.5 33.5 L24 36.5 L26.5 33.5" fill="none" stroke="#e5ba62" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
  `,

  hopanoid_stiffener: `
    <line x1="6" y1="13" x2="42" y2="13" stroke="#6ad4bc" stroke-width="2" opacity="0.7"/>
    <line x1="6" y1="35" x2="42" y2="35" stroke="#6ad4bc" stroke-width="2" opacity="0.7"/>
    <path d="M10 15 v18 M38 15 v18" stroke="#6ad4bc" stroke-width="1.5" stroke-dasharray="3 2.5" opacity="0.55"/>
    <polygon points="18,16 21.5,18 21.5,22 18,24 14.5,22 14.5,18" fill="#e5ba62" opacity="0.35" stroke="#e5ba62" stroke-width="1.5"/>
    <polygon points="24,19 27.5,21 27.5,25 24,27 20.5,25 20.5,21" fill="#e5ba62" opacity="0.48" stroke="#e5ba62" stroke-width="1.5"/>
    <polygon points="30,16 33.5,18 33.5,22 30,24 26.5,22 26.5,18" fill="#e5ba62" opacity="0.35" stroke="#e5ba62" stroke-width="1.5"/>
    <polygon points="24,27 27.5,29 27.5,32.5 24,34 20.5,32.5 20.5,29" fill="#e5ba62" opacity="0.4" stroke="#ffe49c" stroke-width="1.4"/>
    <circle cx="10" cy="13" r="2" fill="#9df5e8"/>
    <circle cx="38" cy="13" r="2" fill="#9df5e8"/>
    <circle cx="10" cy="35" r="2" fill="#9df5e8"/>
    <circle cx="38" cy="35" r="2" fill="#9df5e8"/>
  `,

  o_antigen_remodel: `
    <path d="M6 36 Q24 27, 42 36" fill="none" stroke="#6ad4bc" stroke-width="3" stroke-linecap="round"/>
    <path d="M14 32 L12 24 L16 19 L14 13" fill="none" stroke="#82d4e2" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M24 30 L24 22 L21 16 L24 10" fill="none" stroke="#b394e6" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M34 32 L36 24 L32 19 L34 13" fill="none" stroke="#e06c75" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
    <polygon points="14,9.5 16.5,12.5 14,15.5 11.5,12.5" fill="#82d4e2"/>
    <polygon points="24,7 26.5,10 24,13 21.5,10" fill="#b394e6"/>
    <polygon points="34,9.5 36.5,12.5 34,15.5 31.5,12.5" fill="#e06c75"/>
    <path d="M29 10 C34 8, 39 9, 42 13" fill="none" stroke="#e5ba62" stroke-width="1.3" stroke-dasharray="2 2.5" opacity="0.75"/>
  `,

  capsule_cloak: `
    <circle cx="24" cy="24" r="18" fill="#82d4e2" opacity="0.11" stroke="#82d4e2" stroke-width="1.2" stroke-dasharray="4 3"/>
    <circle cx="24" cy="24" r="13.5" fill="#6ad4bc" opacity="0.17" stroke="#9df5e8" stroke-width="1.4"/>
    <rect x="15.5" y="19" width="17" height="10" rx="5" fill="#174a50" stroke="#6ad4bc" stroke-width="1.8"/>
    <circle cx="11" cy="13" r="1.6" fill="#9df5e8" opacity="0.8"/>
    <circle cx="38" cy="15" r="1.8" fill="#9df5e8" opacity="0.8"/>
    <circle cx="36" cy="36" r="1.5" fill="#9df5e8" opacity="0.7"/>
    <circle cx="13" cy="35" r="1.4" fill="#9df5e8" opacity="0.7"/>
    <path d="M19 22.5 H29" stroke="#bdf7ee" stroke-width="1.4" stroke-linecap="round" opacity="0.5"/>
  `,

  rebuild_wall: `
    <rect x="7" y="13" width="34" height="22" rx="11" fill="#6ad4bc" opacity="0.16" stroke="#6ad4bc" stroke-width="2.2"/>
    <rect x="11.5" y="17" width="25" height="14" rx="7" fill="#102b38" stroke="#9df5e8" stroke-width="1.4"/>
    <path d="M15 13.5 L19 20 L15 28 L19 34.5 M24 13 L20 20 L24 28 L20 35 M29 13 L33 20 L29 28 L33 35" fill="none" stroke="#e5ba62" stroke-width="1.5" stroke-linejoin="round" opacity="0.9"/>
    <line x1="15" y1="20" x2="33" y2="20" stroke="#6ad4bc" stroke-width="1.3" opacity="0.8"/>
    <line x1="15" y1="28" x2="33" y2="28" stroke="#6ad4bc" stroke-width="1.3" opacity="0.8"/>
    <circle cx="24" cy="24" r="2.4" fill="#e5ba62"/>
  `,

  // --------------------------------------------------------------------------
  // ORGANELLES — Organelles & Bioenergetics (orchid #b394e6, gold #e5ba62, jade #6ad4bc)
  // --------------------------------------------------------------------------
  pts_glycolysis: `
    <path d="M6 15 Q24 11, 42 15" fill="none" stroke="#7ce068" stroke-width="2.2" opacity="0.65"/>
    <rect x="19" y="10" width="10" height="8" rx="3" fill="#183f2c" stroke="#7ce068" stroke-width="1.7"/>
    <polygon points="24,5 26.8,6.6 26.8,9.8 24,11.4 21.2,9.8 21.2,6.6" fill="#e5ba62"/>
    <path d="M24 18 L24 24 L15 33 M24 24 L33 33" fill="none" stroke="#b394e6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="24" cy="24" r="3" fill="#b394e6" stroke="#eedbff" stroke-width="1.2"/>
    <circle cx="14.5" cy="35" r="4" fill="#f08c2a" opacity="0.32" stroke="#f08c2a" stroke-width="1.6"/>
    <circle cx="33.5" cy="35" r="4" fill="#f08c2a" opacity="0.32" stroke="#f08c2a" stroke-width="1.6"/>
    <circle cx="10" cy="25" r="1.8" fill="#e5ba62"/>
    <circle cx="38" cy="25" r="1.8" fill="#e5ba62"/>
  `,

  respiration_chain: `
    <path d="M5 27 Q24 23, 43 27" fill="none" stroke="#6ad4bc" stroke-width="3" opacity="0.45"/>
    <path d="M10 20 h5 v11 h-5 z" fill="#f0644f" opacity="0.85" stroke="#ffc1b5" stroke-width="1.1"/>
    <rect x="21" y="21.5" width="6" height="8.5" rx="2" fill="#f59a2c" opacity="0.88" stroke="#ffe0a8" stroke-width="1.1"/>
    <rect x="33" y="19.5" width="6.5" height="11" rx="2.5" fill="#d9325f" opacity="0.88" stroke="#ffaac0" stroke-width="1.1"/>
    <path d="M15 26 C18 29, 20 29, 21 26 C26 23, 29 29, 33 25" fill="none" stroke="#e5ba62" stroke-width="1.7" stroke-linecap="round"/>
    <path d="M12.5 18 V10 M10.5 12.5 L12.5 9.5 L14.5 12.5" fill="none" stroke="#72cfe3" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M36 18 V10 M34 12.5 L36 9.5 L38 12.5" fill="none" stroke="#72cfe3" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="24" cy="11" r="2.1" fill="#72cfe3" opacity="0.8"/>
  `,

  storage_granules: `
    <circle cx="17" cy="19" r="9.5" fill="#e5ba62" opacity="0.18" stroke="#e5ba62" stroke-width="1.5"/>
    <circle cx="17" cy="19" r="3" fill="#e5ba62"/>
    <circle cx="13" cy="15" r="2" fill="#ffe49c"/>
    <circle cx="21" cy="15" r="2" fill="#ffe49c"/>
    <circle cx="13" cy="23" r="2" fill="#ffe49c"/>
    <circle cx="21" cy="23" r="2" fill="#ffe49c"/>
    <circle cx="17" cy="12.5" r="1.5" fill="#e5ba62"/>
    <circle cx="17" cy="25.5" r="1.5" fill="#e5ba62"/>
    <polygon points="32,22 39,26 39,34 32,38 25,34 25,26" fill="#9a6cf5" opacity="0.34" stroke="#b394e6" stroke-width="1.8" stroke-linejoin="round"/>
    <polygon points="32,25.5 35.5,28 35.5,32 32,34.5 28.5,32 28.5,28" fill="#b394e6" opacity="0.55"/>
    <circle cx="32" cy="30" r="1.8" fill="#ffffff" opacity="0.8"/>
  `,

  atp_synthase_gear: `
    <path d="M7 33 H41" stroke="#6ad4bc" stroke-width="2" opacity="0.45"/>
    <rect x="15" y="29" width="18" height="8" rx="3" fill="#174d48" stroke="#6ad4bc" stroke-width="1.8"/>
    <line x1="19.5" y1="29.5" x2="19.5" y2="36.5" stroke="#6ad4bc" stroke-width="1.3"/>
    <line x1="24" y1="29.5" x2="24" y2="36.5" stroke="#6ad4bc" stroke-width="1.3"/>
    <line x1="28.5" y1="29.5" x2="28.5" y2="36.5" stroke="#6ad4bc" stroke-width="1.3"/>
    <rect x="22" y="21" width="4" height="8.5" rx="1.5" fill="#82d4e2"/>
    <circle cx="24" cy="16" r="8" fill="#b394e6" opacity="0.28" stroke="#b394e6" stroke-width="1.8"/>
    <circle cx="20.5" cy="14" r="2.4" fill="#b394e6" opacity="0.7"/>
    <circle cx="27.5" cy="14" r="2.4" fill="#b394e6" opacity="0.7"/>
    <circle cx="24" cy="18.5" r="2.4" fill="#e5c3ff" opacity="0.8"/>
    <circle cx="11" cy="11" r="2.3" fill="#e5ba62"/>
    <circle cx="37" cy="11" r="2.3" fill="#e5ba62"/>
    <circle cx="24" cy="5.5" r="2" fill="#ffe8a1"/>
  `,

  proteorhodopsin: `
    <path d="M5 26 H43" stroke="#b394e6" stroke-width="2.5" opacity="0.35"/>
    <rect x="13" y="17" width="3.8" height="17" rx="1.9" fill="#b394e6" opacity="0.75"/>
    <rect x="18.5" y="15.5" width="3.8" height="19" rx="1.9" fill="#d97ef5" opacity="0.85"/>
    <rect x="24" y="15.5" width="3.8" height="19" rx="1.9" fill="#b394e6" opacity="0.85"/>
    <rect x="29.5" y="17" width="3.8" height="17" rx="1.9" fill="#9a6cf5" opacity="0.75"/>
    <circle cx="23.2" cy="25" r="3.2" fill="#e5ba62" stroke="#ffffff" stroke-width="1.1"/>
    <path d="M9 8 L18 16 M14 7 L20 13" stroke="#e5ba62" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M35 16 V7 M32.5 10 L35 6.5 L37.5 10" fill="none" stroke="#72cfe3" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
  `,

  photolyase: `
    <path d="M9 12 C17 16, 17 24, 24 27 C31 30, 31 37, 39 39" fill="none" stroke="#b394e6" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M39 12 C31 16, 31 24, 24 27 C17 30, 17 37, 9 39" fill="none" stroke="#82d4e2" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="15" y1="16" x2="33" y2="16" stroke="#b394e6" stroke-width="1.3" opacity="0.65"/>
    <line x1="15" y1="35" x2="33" y2="35" stroke="#82d4e2" stroke-width="1.3" opacity="0.65"/>
    <circle cx="24" cy="26" r="5.5" fill="#4f7cff" opacity="0.32" stroke="#85b5ff" stroke-width="1.7"/>
    <circle cx="24" cy="26" r="2.2" fill="#e5ba62"/>
    <path d="M16 6 L21 15 M24 5 L24 14 M32 6 L27 15" stroke="#85b5ff" stroke-width="1.6" stroke-linecap="round"/>
  `,

  thylakoid_centre: `
    <path d="M12 7 L18 13 M24 5 L24 12 M36 7 L30 13" stroke="#e5ba62" stroke-width="1.6" stroke-linecap="round"/>
    <ellipse cx="24" cy="18" rx="14" ry="4.5" fill="#52c498" opacity="0.34" stroke="#6ad4bc" stroke-width="1.7"/>
    <ellipse cx="24" cy="24.5" rx="15.5" ry="4.8" fill="#1fb57a" opacity="0.4" stroke="#6df2c4" stroke-width="1.8"/>
    <ellipse cx="24" cy="31" rx="14" ry="4.5" fill="#52c498" opacity="0.34" stroke="#6ad4bc" stroke-width="1.7"/>
    <ellipse cx="24" cy="37" rx="10.5" ry="3.4" fill="#1fb57a" opacity="0.28" stroke="#6ad4bc" stroke-width="1.4"/>
    <circle cx="38" cy="15" r="2.1" fill="#82d4e2"/>
    <circle cx="41" cy="20" r="1.4" fill="#82d4e2" opacity="0.8"/>
  `,

  carboxysome: `
    <polygon points="24,6 39,15 39,33 24,42 9,33 9,15" fill="#6ad4bc" opacity="0.18" stroke="#6ad4bc" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="24,13 33,24 24,35 15,24" fill="#b394e6" opacity="0.22" stroke="#b394e6" stroke-width="1.3" stroke-linejoin="round"/>
    <line x1="24" y1="6" x2="24" y2="13" stroke="#8ff5e0" stroke-width="1.2"/>
    <line x1="39" y1="15" x2="33" y2="24" stroke="#8ff5e0" stroke-width="1.2"/>
    <line x1="39" y1="33" x2="33" y2="24" stroke="#8ff5e0" stroke-width="1.2"/>
    <line x1="24" y1="42" x2="24" y2="35" stroke="#8ff5e0" stroke-width="1.2"/>
    <line x1="9" y1="33" x2="15" y2="24" stroke="#8ff5e0" stroke-width="1.2"/>
    <line x1="9" y1="15" x2="15" y2="24" stroke="#8ff5e0" stroke-width="1.2"/>
    <polygon points="24,20 27.5,22 27.5,26 24,28 20.5,26 20.5,22" fill="#e5ba62" stroke="#fff3c4" stroke-width="1"/>
  `,

  // --------------------------------------------------------------------------
  // WEAPONS — Weapons & Secretions (coral #e06c75, amber #e5ba62, cyan #82d4e2)
  // --------------------------------------------------------------------------
  secreted_hydrolase: `
    <path d="M8 31 C8 21, 14 17, 17 17" fill="none" stroke="#6ad4bc" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="24" cy="24" r="5" fill="#e06c75" opacity="0.3" stroke="#e06c75" stroke-width="1.6"/>
    <path d="M24 24 L29 21.5 M24 24 L29 26.5" stroke="#0d1e2b" stroke-width="2.2"/>
    <circle cx="35" cy="14" r="4" fill="#e5ba62" opacity="0.35" stroke="#e5ba62" stroke-width="1.5"/>
    <circle cx="36" cy="32" r="4.2" fill="#e06c75" opacity="0.35" stroke="#e06c75" stroke-width="1.5"/>
    <circle cx="19" cy="13" r="2.2" fill="#e5ba62" opacity="0.8"/>
    <circle cx="31" cy="23" r="2" fill="#ff9fb5"/>
    <circle cx="24" cy="36" r="2.4" fill="#e5ba62" opacity="0.75"/>
    <path d="M13 24 L19 24 M15 19 L21 15 M15 29 L21 33" stroke="#e06c75" stroke-width="1.2" stroke-dasharray="2 2.5" opacity="0.7"/>
  `,

  tethered_hydrolase: `
    <path d="M8 36 Q24 28, 40 36" fill="none" stroke="#6ad4bc" stroke-width="3" stroke-linecap="round"/>
    <line x1="15" y1="33" x2="15" y2="23" stroke="#e06c75" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="24" y1="31" x2="24" y2="20" stroke="#e06c75" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="33" y1="33" x2="33" y2="23" stroke="#e06c75" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M11 19 A4.5 4.5 0 1 0 19 19 L15 22 Z" fill="#e06c75" opacity="0.85"/>
    <path d="M20 15.5 A4.5 4.5 0 1 0 28 15.5 L24 18.5 Z" fill="#e5ba62" opacity="0.9"/>
    <path d="M29 19 A4.5 4.5 0 1 0 37 19 L33 22 Z" fill="#e06c75" opacity="0.85"/>
    <circle cx="24" cy="10" r="2.6" fill="#7ce068" stroke="#d9ffcf" stroke-width="1"/>
  `,

  t6ss_spear: `
    <path d="M8 34 L16 42" stroke="#6ad4bc" stroke-width="3" stroke-linecap="round"/>
    <path d="M12 36 L25 23" stroke="#e06c75" stroke-width="6.5" stroke-linecap="round" opacity="0.3"/>
    <path d="M11 33 L16 38 M15 29 L20 34 M19 25 L24 30" stroke="#e06c75" stroke-width="2.1" stroke-linecap="round"/>
    <line x1="14" y1="34" x2="39" y2="9" stroke="#ffd2dc" stroke-width="2.3" stroke-linecap="round"/>
    <polygon points="41,7 38,16 32,10" fill="#e06c75" stroke="#ffe5ec" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M30 8 C34 6, 40 12, 38 16" fill="none" stroke="#e5ba62" stroke-width="1.4" stroke-linecap="round" opacity="0.85"/>
  `,

  colicin_cloud: `
    <circle cx="22" cy="24" r="13" fill="#e06c75" opacity="0.16"/>
    <circle cx="30" cy="21" r="9.5" fill="#b394e6" opacity="0.18"/>
    <circle cx="19" cy="28" r="8" fill="#f59a2c" opacity="0.16"/>
    <path d="M12 22 C16 14, 29 12, 34 20 C38 27, 30 36, 21 35 C13 34, 9 28, 12 22 Z" fill="none" stroke="#e06c75" stroke-width="1.6" stroke-dasharray="4 3"/>
    <rect x="17" y="18" width="11" height="3.2" rx="1.6" transform="rotate(-24 22.5 19.6)" fill="#e06c75" stroke="#ffd4df" stroke-width="0.9"/>
    <rect x="21" y="26" width="11" height="3.2" rx="1.6" transform="rotate(18 26.5 27.6)" fill="#e5ba62" stroke="#fff0c4" stroke-width="0.9"/>
    <circle cx="15" cy="30" r="2" fill="#b394e6"/>
    <circle cx="34" cy="16" r="1.8" fill="#e06c75"/>
  `,

  vesicle_decoys: `
    <path d="M7 38 C7 29, 13 24, 18 24" fill="none" stroke="#6ad4bc" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="23" cy="20" r="6.5" fill="#e06c75" opacity="0.22" stroke="#e06c75" stroke-width="1.7"/>
    <circle cx="23" cy="20" r="2.2" fill="#e5ba62"/>
    <circle cx="35" cy="14" r="4.8" fill="#b394e6" opacity="0.24" stroke="#b394e6" stroke-width="1.6"/>
    <circle cx="35" cy="14" r="1.6" fill="#ffffff"/>
    <circle cx="34" cy="31" r="5.4" fill="#82d4e2" opacity="0.22" stroke="#82d4e2" stroke-width="1.6"/>
    <circle cx="34" cy="31" r="1.8" fill="#e5ba62"/>
    <path d="M23 11 V13.5 M23 26.5 V29 M14 20 H16.5 M29.5 20 H32" stroke="#e06c75" stroke-width="1.3" stroke-linecap="round"/>
  `,

  tailocin_dart: `
    <line x1="7" y1="39" x2="17" y2="29" stroke="#82d4e2" stroke-width="1.5" stroke-dasharray="3 2.5" opacity="0.7"/>
    <line x1="11" y1="41" x2="21" y2="31" stroke="#e06c75" stroke-width="1.3" stroke-dasharray="3 2.5" opacity="0.6"/>
    <g transform="rotate(-45 25 23)">
      <rect x="13" y="19.5" width="17" height="7" rx="2" fill="#e06c75" opacity="0.35" stroke="#e06c75" stroke-width="1.7"/>
      <line x1="17" y1="19.5" x2="17" y2="26.5" stroke="#ffd2dc" stroke-width="1.2"/>
      <line x1="21.5" y1="19.5" x2="21.5" y2="26.5" stroke="#ffd2dc" stroke-width="1.2"/>
      <line x1="26" y1="19.5" x2="26" y2="26.5" stroke="#ffd2dc" stroke-width="1.2"/>
      <polygon points="30,19 40,23 30,27" fill="#e5ba62" stroke="#fff3c4" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M13 19.5 L9 15.5 M13 26.5 L9 30.5" stroke="#82d4e2" stroke-width="1.7" stroke-linecap="round"/>
    </g>
  `,

  ros_burst: `
    <circle cx="24" cy="24" r="16" fill="none" stroke="#e06c75" stroke-width="1.3" stroke-dasharray="3 3" opacity="0.65"/>
    <polygon points="24,6 27.5,16.5 38,10 31.5,20.5 42,24 31.5,27.5 38,38 27.5,31.5 24,42 20.5,31.5 10,38 16.5,27.5 6,24 16.5,20.5 10,10 20.5,16.5" fill="#e06c75" opacity="0.28" stroke="#e5ba62" stroke-width="1.6" stroke-linejoin="round"/>
    <circle cx="24" cy="24" r="5.5" fill="#e5ba62" stroke="#ffffff" stroke-width="1.4"/>
    <circle cx="24" cy="24" r="2.2" fill="#ffffff"/>
  `,

  flagellar_harpoon: `
    <path d="M7 39 C11 33, 15 38, 19 31 C22 26, 25 28, 28 22" fill="none" stroke="#6ad4bc" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="27" y1="22" x2="39" y2="9" stroke="#e06c75" stroke-width="2.4" stroke-linecap="round"/>
    <polygon points="41,7 37.5,17 31,10.5" fill="#e06c75" stroke="#ffe0e8" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M31.5 16.5 L26 15.5 M33 15 L34.5 20.5" stroke="#e5ba62" stroke-width="1.9" stroke-linecap="round"/>
    <circle cx="8" cy="38" r="2.8" fill="#184a48" stroke="#6ad4bc" stroke-width="1.6"/>
  `,

  // --------------------------------------------------------------------------
  // SENSES — Senses & Signaling (cyan #72cfe3, jade #6ad4bc, amber #e5ba62)
  // --------------------------------------------------------------------------
  chemoreceptor_array: `
    <path d="M9 36 Q24 28, 39 36" fill="none" stroke="#72cfe3" stroke-width="2.8" stroke-linecap="round"/>
    <line x1="15" y1="33" x2="15" y2="21" stroke="#72cfe3" stroke-width="2" stroke-linecap="round"/>
    <line x1="21" y1="31" x2="21" y2="18.5" stroke="#82d4e2" stroke-width="2" stroke-linecap="round"/>
    <line x1="27" y1="31" x2="27" y2="18.5" stroke="#82d4e2" stroke-width="2" stroke-linecap="round"/>
    <line x1="33" y1="33" x2="33" y2="21" stroke="#72cfe3" stroke-width="2" stroke-linecap="round"/>
    <circle cx="15" cy="19.5" r="2.2" fill="#72cfe3"/>
    <circle cx="21" cy="17" r="2.3" fill="#9df5ff"/>
    <circle cx="27" cy="17" r="2.3" fill="#9df5ff"/>
    <circle cx="33" cy="19.5" r="2.2" fill="#72cfe3"/>
    <path d="M13 13 A14 14 0 0 1 35 13" fill="none" stroke="#e5ba62" stroke-width="1.4" stroke-dasharray="3 2.5" opacity="0.8"/>
    <path d="M17 9.5 A10 10 0 0 1 31 9.5" fill="none" stroke="#6ad4bc" stroke-width="1.3" opacity="0.7"/>
  `,

  nutrient_noses: `
    <circle cx="24" cy="34" r="5" fill="#123846" stroke="#72cfe3" stroke-width="1.8"/>
    <path d="M20.5 30 L13 21 M24 29 L24 18 M27.5 30 L35 21" stroke="#72cfe3" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="12" cy="19.5" r="3" fill="#e5ba62" opacity="0.85"/>
    <circle cx="24" cy="16" r="3" fill="#6ad4bc" opacity="0.88"/>
    <circle cx="36" cy="19.5" r="3" fill="#e06c75" opacity="0.85"/>
    <path d="M9 13 A18 18 0 0 1 39 13" fill="none" stroke="#72cfe3" stroke-width="1.4" stroke-dasharray="3 3" opacity="0.7"/>
    <path d="M14 9 A13 13 0 0 1 34 9" fill="none" stroke="#82d4e2" stroke-width="1.2" opacity="0.5"/>
  `,

  redox_o2_sense: `
    <circle cx="17.5" cy="20" r="7" fill="#72cfe3" opacity="0.24" stroke="#82d4e2" stroke-width="1.8"/>
    <circle cx="30.5" cy="20" r="7" fill="#72cfe3" opacity="0.24" stroke="#82d4e2" stroke-width="1.8"/>
    <line x1="22.5" y1="18.5" x2="25.5" y2="18.5" stroke="#ffffff" stroke-width="1.4"/>
    <line x1="22.5" y1="21.5" x2="25.5" y2="21.5" stroke="#ffffff" stroke-width="1.4"/>
    <circle cx="15.5" cy="18" r="1.6" fill="#ffffff" opacity="0.7"/>
    <circle cx="28.5" cy="18" r="1.6" fill="#ffffff" opacity="0.7"/>
    <path d="M8 33 Q16 29, 24 33 T40 33" fill="none" stroke="#6ad4bc" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M11 38 Q18 35, 24 38 T37 38" fill="none" stroke="#72cfe3" stroke-width="1.3" stroke-dasharray="2.5 2.5" opacity="0.65"/>
  `,

  uv_thermosense: `
    <circle cx="34" cy="13" r="5" fill="#e5ba62" opacity="0.32" stroke="#e5ba62" stroke-width="1.6"/>
    <path d="M27 16 L18 22 M30 20 L23 26 M36 21 L32 28" stroke="#b394e6" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M10 34 C10 23, 19 19, 27 25 C22 29, 20 33, 21 38 C15 39, 10 37, 10 34 Z" fill="#154754" stroke="#72cfe3" stroke-width="1.8"/>
    <circle cx="15.5" cy="31.5" r="2.2" fill="#6ad4bc"/>
    <path d="M34 5 V7 M42 13 H40 M40 7 L38.5 8.5" stroke="#e5ba62" stroke-width="1.5" stroke-linecap="round"/>
  `,

  e_dna_resonance: `
    <ellipse cx="24" cy="33" rx="12" ry="4.5" fill="#133946" stroke="#72cfe3" stroke-width="1.8"/>
    <path d="M16 9 C22 14, 28 16, 22 23 C18 28, 24 31, 24 37" fill="none" stroke="#e5ba62" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M31 9 C25 14, 19 16, 25 23 C29 28, 24 31, 24 37" fill="none" stroke="#6ad4bc" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="20" y1="13" x2="27" y2="13" stroke="#fff0bd" stroke-width="1.3"/>
    <line x1="21" y1="19" x2="27" y2="19" stroke="#fff0bd" stroke-width="1.3"/>
    <line x1="21" y1="25" x2="27" y2="25" stroke="#fff0bd" stroke-width="1.3"/>
    <circle cx="24" cy="39" r="2.2" fill="#e5ba62"/>
  `,

  predator_chatter: `
    <circle cx="14" cy="33" r="4.5" fill="#72cfe3" opacity="0.3" stroke="#72cfe3" stroke-width="1.8"/>
    <path d="M17 24 A11 11 0 0 1 25 32" fill="none" stroke="#72cfe3" stroke-width="1.7" stroke-linecap="round"/>
    <path d="M17 18 A17 17 0 0 1 31 32" fill="none" stroke="#82d4e2" stroke-width="1.5" stroke-dasharray="3 2.5" stroke-linecap="round"/>
    <path d="M17 12 A23 23 0 0 1 37 32" fill="none" stroke="#e06c75" stroke-width="1.5" stroke-dasharray="3 3" stroke-linecap="round"/>
    <polygon points="36,10 41,17 33,16" fill="#e06c75" stroke="#ffd2dc" stroke-width="1.1" stroke-linejoin="round"/>
    <circle cx="27" cy="18" r="1.8" fill="#e5ba62"/>
    <circle cx="32" cy="23" r="1.8" fill="#e5ba62"/>
  `,

  spherical_microlens: `
    <line x1="6" y1="15" x2="15" y2="18" stroke="#e5ba62" stroke-width="1.5" stroke-linecap="round"/>
    <line x1="5" y1="24" x2="12" y2="24" stroke="#e5ba62" stroke-width="1.5" stroke-linecap="round"/>
    <line x1="6" y1="33" x2="15" y2="30" stroke="#e5ba62" stroke-width="1.5" stroke-linecap="round"/>
    <circle cx="24" cy="24" r="12" fill="#72cfe3" opacity="0.2" stroke="#82d4e2" stroke-width="2"/>
    <path d="M15 18 L34.5 24 L15 30" fill="#e5ba62" opacity="0.2" stroke="#ffe49c" stroke-width="1.3"/>
    <line x1="12" y1="24" x2="34.5" y2="24" stroke="#fff3c4" stroke-width="1.4"/>
    <circle cx="35.5" cy="24" r="3.6" fill="#e5ba62" stroke="#ffffff" stroke-width="1.3"/>
    <circle cx="35.5" cy="24" r="6.5" fill="none" stroke="#e5ba62" stroke-width="1" opacity="0.5"/>
  `,

  quorum_lux: `
    <circle cx="24" cy="24" r="17" fill="#32f0c8" opacity="0.11"/>
    <circle cx="24" cy="24" r="11" fill="#72cfe3" opacity="0.2" stroke="#72cfe3" stroke-width="1.2" stroke-dasharray="3 3"/>
    <circle cx="24" cy="24" r="5.5" fill="#6df7db" stroke="#ffffff" stroke-width="1.4"/>
    <circle cx="11" cy="14" r="2.6" fill="#72cfe3" opacity="0.85"/>
    <circle cx="37" cy="16" r="2.2" fill="#6ad4bc" opacity="0.85"/>
    <circle cx="35" cy="35" r="2.8" fill="#72cfe3" opacity="0.85"/>
    <circle cx="13" cy="34" r="2" fill="#6ad4bc" opacity="0.75"/>
    <path d="M24 9 V13 M24 35 V39 M9 24 H13 M35 24 H39" stroke="#a6fff0" stroke-width="1.5" stroke-linecap="round"/>
  `,

  // --------------------------------------------------------------------------
  // DEFENCE — Endocytosis, Immunity & Genome (amber #e5ba62, jade #6ad4bc, coral #e06c75)
  // --------------------------------------------------------------------------
  endocytic_sip: `
    <path d="M10 15 C8 27, 14 38, 25 38 C36 38, 40 28, 38 15 C34 14, 31 19, 30 24 C29 28, 19 28, 18 24 C17 19, 14 14, 10 15 Z" fill="#e5ba62" opacity="0.2" stroke="#6ad4bc" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="24" cy="17" r="4.5" fill="#f28ab0" opacity="0.75" stroke="#ffd2e4" stroke-width="1.2"/>
    <circle cx="21" cy="11" r="1.8" fill="#e5ba62"/>
    <circle cx="28" cy="12" r="1.5" fill="#e5ba62"/>
    <path d="M24 23 V28 M21.5 26 L24 29 L26.5 26" fill="none" stroke="#e5ba62" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
  `,

  whole_cell_swallow: `
    <path d="M13 10 C6 17, 7 32, 16 38 C26 43, 38 38, 40 27 C41 21, 38 14, 34 10 C32 13, 33 20, 31 25 C28 31, 19 31, 16 25 C14 20, 16 13, 13 10 Z" fill="#e5ba62" opacity="0.2" stroke="#e5ba62" stroke-width="2" stroke-linejoin="round"/>
    <rect x="18" y="13.5" width="12" height="6.2" rx="3.1" transform="rotate(-12 24 16.6)" fill="#6ad4bc" opacity="0.45" stroke="#8ff5e0" stroke-width="1.6"/>
    <path d="M15 9 L19 11 M33 9 L29 11" stroke="#ffe49c" stroke-width="1.6" stroke-linecap="round"/>
  `,

  restriction_mod: `
    <circle cx="16" cy="31" r="8" fill="#e5ba62" opacity="0.2" stroke="#e5ba62" stroke-width="1.8"/>
    <circle cx="16" cy="23" r="2" fill="#6ad4bc"/>
    <circle cx="23.5" cy="31" r="2" fill="#6ad4bc"/>
    <circle cx="16" cy="39" r="2" fill="#6ad4bc"/>
    <path d="M22 12 C28 11, 32 15, 38 14" fill="none" stroke="#e06c75" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="6 4"/>
    <path d="M27 8 L33 21 M35 9 L26 20" stroke="#ffe49c" stroke-width="2" stroke-linecap="round"/>
    <circle cx="30" cy="14.5" r="2" fill="#e5ba62"/>
  `,

  carotenoid_shield: `
    <path d="M7 29 Q24 17, 41 29" fill="none" stroke="#f59a2c" stroke-width="7" stroke-linecap="round" opacity="0.28"/>
    <path d="M7 29 Q24 17, 41 29" fill="none" stroke="#e5ba62" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M12 31 Q24 23, 36 31" fill="none" stroke="#f0644f" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="3 2.5"/>
    <path d="M14 8 L20 18 L15 16" fill="none" stroke="#b394e6" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M26 7 L29 16 L35 10" fill="none" stroke="#b394e6" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="24" cy="36" r="2.8" fill="#82d4e2" opacity="0.65"/>
    <circle cx="30" cy="37" r="1.9" fill="#82d4e2" opacity="0.5"/>
  `,

  dissect_sequence: `
    <circle cx="18" cy="25" r="10.5" fill="#6ad4bc" opacity="0.16" stroke="#6ad4bc" stroke-width="1.7" stroke-dasharray="4 2.5"/>
    <path d="M15 26 C18 19, 25 23, 31 17 C35 13, 38 15, 41 13" fill="none" stroke="#e5ba62" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M16 30 C21 24, 27 28, 33 22 C36 18, 39 20, 41 18" fill="none" stroke="#72cfe3" stroke-width="2.1" stroke-linecap="round"/>
    <rect x="26" y="32" width="3.2" height="7" rx="1" fill="#6ad4bc"/>
    <rect x="30.5" y="30" width="3.2" height="9" rx="1" fill="#e5ba62"/>
    <rect x="35" y="33" width="3.2" height="6" rx="1" fill="#72cfe3"/>
    <rect x="39.5" y="31" width="3.2" height="8" rx="1" fill="#b394e6"/>
  `,

  crispr_memory: `
    <line x1="6" y1="26" x2="42" y2="26" stroke="#85a8b8" stroke-width="1.6"/>
    <polygon points="10,22 13,26 10,30 7,26" fill="#eaf6f5"/>
    <rect x="14.2" y="22.5" width="4.6" height="7" rx="1" fill="#6ad4bc"/>
    <polygon points="22,22 25,26 22,30 19,26" fill="#eaf6f5"/>
    <rect x="26.2" y="22.5" width="4.6" height="7" rx="1" fill="#e5ba62"/>
    <polygon points="34,22 37,26 34,30 31,26" fill="#eaf6f5"/>
    <rect x="38.2" y="22.5" width="4.4" height="7" rx="1" fill="#e06c75"/>
    <path d="M14 15 Q24 8, 34 15" fill="none" stroke="#b394e6" stroke-width="2" stroke-linecap="round"/>
    <circle cx="24" cy="11.5" r="2.8" fill="#b394e6" stroke="#eedbff" stroke-width="1.1"/>
  `,

  ribosome_fleet: `
    <path d="M6 28 Q16 20, 24 26 T42 22" fill="none" stroke="#b394e6" stroke-width="2" stroke-linecap="round"/>
    <circle cx="12" cy="25" r="4" fill="#9a6cf5" stroke="#dfd0ff" stroke-width="1.3"/>
    <circle cx="12" cy="29.5" r="2.5" fill="#b394e6"/>
    <circle cx="24" cy="24.5" r="4.4" fill="#e5ba62" stroke="#fff0c4" stroke-width="1.3"/>
    <circle cx="24" cy="29.5" r="2.7" fill="#e5ba62"/>
    <circle cx="36" cy="22.5" r="4" fill="#9a6cf5" stroke="#dfd0ff" stroke-width="1.3"/>
    <circle cx="36" cy="27" r="2.5" fill="#b394e6"/>
    <path d="M24 19 C22 15, 26 13, 24 9" fill="none" stroke="#6ad4bc" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M35 12 H41 M38 9 V15" stroke="#6ad4bc" stroke-width="1.8" stroke-linecap="round"/>
  `,

  keep_symbiont: `
    <ellipse cx="24" cy="24" rx="17.5" ry="13.5" fill="#e5ba62" opacity="0.14" stroke="#e5ba62" stroke-width="2"/>
    <circle cx="24" cy="24" r="9.5" fill="#52c498" opacity="0.22" stroke="#6ad4bc" stroke-width="1.6" stroke-dasharray="3 2"/>
    <ellipse cx="24" cy="24" rx="6.2" ry="4.4" fill="#52c498" opacity="0.72" stroke="#b6fff0" stroke-width="1.4"/>
    <line x1="20" y1="23" x2="28" y2="23" stroke="#0c3a2e" stroke-width="1.1"/>
    <line x1="20.5" y1="25.5" x2="27.5" y2="25.5" stroke="#0c3a2e" stroke-width="1.1"/>
    <circle cx="12" cy="20" r="1.7" fill="#e5ba62"/>
    <circle cx="36" cy="20" r="1.7" fill="#e5ba62"/>
    <circle cx="35" cy="29" r="1.6" fill="#82d4e2"/>
    <circle cx="13" cy="29" r="1.6" fill="#82d4e2"/>
  `,
});

export function getNodeGlyph(nodeId, size = 48) {
  const body = NODE_GLYPHS[nodeId] || NODE_GLYPHS.flagellar_bundle;
  return wrapSvg(body, size, '0 0 48 48', `ui-glyph ui-glyph--node ui-glyph--${nodeId || 'unknown'}`);
}

// ============================================================================
// 2. 6 SUBDOMAIN EMBLEMS (28x28 viewBox)
// ============================================================================
const SUBDOMAIN_GLYPHS = Object.freeze({
  movement: `
    <circle cx="20" cy="14" r="4.5" fill="#6ad4bc" opacity="0.24" stroke="#6ad4bc" stroke-width="1.3"/>
    <circle cx="20" cy="14" r="1.6" fill="#e5ba62"/>
    <path d="M15.5 14 C12 9, 9 19, 4.5 14" fill="none" stroke="#82d4e2" stroke-width="1.45" stroke-linecap="round"/>
    <path d="M15.8 11.5 C12.5 7, 9 13, 5.5 9.5" fill="none" stroke="#6ad4bc" stroke-width="1.4" stroke-linecap="round" opacity="0.75"/>
  `,
  membrane: `
    <ellipse cx="14" cy="14" rx="10" ry="7" fill="#6ad4bc" opacity="0.2" stroke="#6ad4bc" stroke-width="1.35"/>
    <ellipse cx="14" cy="14" rx="6" ry="3.8" fill="none" stroke="#9df5e8" stroke-width="1.2" stroke-dasharray="2.5 2"/>
    <circle cx="14" cy="7" r="1.8" fill="#e5ba62"/>
  `,
  organelles: `
    <circle cx="14" cy="14" r="6.5" fill="#b394e6" opacity="0.24" stroke="#b394e6" stroke-width="1.3"/>
    <circle cx="14" cy="14" r="2.4" fill="#e5ba62"/>
    <path d="M14 4 V7.5 M14 20.5 V24 M4 14 H7.5 M20.5 14 H24 M7 7 L9.5 9.5 M18.5 18.5 L21 21 M21 7 L18.5 9.5 M9.5 18.5 L7 21" stroke="#b394e6" stroke-width="1.5" stroke-linecap="round"/>
  `,
  weapons: `
    <path d="M6 22 L15 13" stroke="#e06c75" stroke-width="3.6" stroke-linecap="round" opacity="0.32"/>
    <line x1="6.5" y1="21.5" x2="21.5" y2="6.5" stroke="#ffd2dc" stroke-width="1.35" stroke-linecap="round"/>
    <polygon points="23,5 20.5,11.8 16.2,7.5" fill="#e06c75" stroke="#ffe0e8" stroke-width="1" stroke-linejoin="round"/>
    <path d="M10 14 L14 18" stroke="#e5ba62" stroke-width="1.3" stroke-linecap="round"/>
  `,
  senses: `
    <circle cx="14" cy="14" r="2.8" fill="#72cfe3"/>
    <path d="M9 9.5 A6.5 6.5 0 0 0 9 18.5 M19 9.5 A6.5 6.5 0 0 1 19 18.5" fill="none" stroke="#82d4e2" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M5.5 6.5 A11 11 0 0 0 5.5 21.5 M22.5 6.5 A11 11 0 0 1 22.5 21.5" fill="none" stroke="#72cfe3" stroke-width="1.4" stroke-linecap="round" opacity="0.72"/>
  `,
  defence: `
    <path d="M14 4 L22 7.5 V13.8 C22 18.8 18.6 22.3 14 24 C9.4 22.3 6 18.8 6 13.8 V7.5 Z" fill="#e5ba62" opacity="0.2" stroke="#e5ba62" stroke-width="1.3" stroke-linejoin="round"/>
    <circle cx="14" cy="13.8" r="3.4" fill="#6ad4bc" opacity="0.5" stroke="#9df5e8" stroke-width="1.2"/>
  `,
  wheel: `
    <circle cx="14" cy="14" r="10" fill="none" stroke="#6ad4bc" stroke-width="1.5" opacity="0.5"/>
    <path d="M14 4 A10 10 0 0 1 24 14" fill="none" stroke="#e5ba62" stroke-width="1.45" stroke-linecap="round"/>
    <path d="M14 24 A10 10 0 0 1 4 14" fill="none" stroke="#b394e6" stroke-width="1.45" stroke-linecap="round"/>
    <circle cx="14" cy="14" r="4.5" fill="#72cfe3" opacity="0.25" stroke="#72cfe3" stroke-width="1.4"/>
    <circle cx="14" cy="14" r="1.7" fill="#e5ba62"/>
  `,
});

export function getSubdomainGlyph(subdomainId, size = 28) {
  const body = SUBDOMAIN_GLYPHS[subdomainId] || SUBDOMAIN_GLYPHS.wheel;
  return wrapSvg(body, size, '0 0 28 28', `ui-glyph ui-glyph--subdomain ui-glyph--${subdomainId || 'wheel'}`);
}

// ============================================================================
// 3. 4 ANATOMICAL FORM SILHOUETTES (28x28 viewBox) — Etched Optical Hairlines
// ============================================================================
const FORM_GLYPHS = Object.freeze({
  rod: `
    <path d="M2.5 14 C4.6 11.8, 6.4 16.2, 8.6 14" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" opacity="0.62"/>
    <rect x="8.8" y="9.8" width="16.2" height="8.4" rx="4.2" fill="currentColor" fill-opacity="0.10" stroke="currentColor" stroke-width="1.25"/>
    <path d="M13 14 Q16.8 12.2, 20.8 14" fill="none" stroke="currentColor" stroke-width="1.0" stroke-linecap="round" opacity="0.55"/>
  `,
  sphere: `
    <circle cx="14" cy="14" r="8.4" fill="currentColor" fill-opacity="0.10" stroke="currentColor" stroke-width="1.25"/>
    <circle cx="14" cy="14" r="5" fill="none" stroke="currentColor" stroke-width="0.95" stroke-dasharray="2.2 2.2" opacity="0.52"/>
    <path d="M10.4 10.2 A5.4 5.4 0 0 1 16.4 9.2" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" opacity="0.72"/>
  `,
  sheet: `
    <path d="M4.2 15.8 C6.6 9.8, 11.5 8.2, 16 10 C20 11.6, 23.6 11.2, 24.2 14.5 C24.8 18, 20 20.8, 13.8 20.6 C8.6 20.4, 3.3 19, 4.2 15.8 Z" fill="currentColor" fill-opacity="0.10" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round"/>
    <path d="M8.8 15 C11.6 13.2, 16.4 13.6, 19.8 15" fill="none" stroke="currentColor" stroke-width="1.0" stroke-linecap="round" opacity="0.55"/>
  `,
  tendril: `
    <path d="M4.5 19.5 C8.5 11.2, 12.5 18.8, 17 12 C20 7.6, 22.8 8.6, 24.5 10.4" fill="none" stroke="currentColor" stroke-width="4.2" stroke-linecap="round" opacity="0.12"/>
    <path d="M4.5 19.5 C8.5 11.2, 12.5 18.8, 17 12 C20 7.6, 22.8 8.6, 24.5 10.4" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/>
    <circle cx="24.2" cy="10.2" r="1.3" fill="currentColor"/>
  `,
});

export function getFormGlyph(formId, size = 28) {
  const body = FORM_GLYPHS[formId] || FORM_GLYPHS.rod;
  return wrapSvg(body, size, '0 0 28 28', `ui-glyph ui-glyph--form ui-glyph--${formId || 'rod'}`);
}

// ============================================================================
// 4. 35 ORGANELLE & METABOLITE GLYPHS (40x40 viewBox)
//    Covers all 21 keys in hero.anchors, metabolism.anchors, feeding.anchors
//    plus dynamic evo-attachment & metabolite keys.
// ============================================================================
const ORGANELLE_GLYPHS = Object.freeze({
  // hero.anchors (12)
  envelope: `
    <path d="M5 17 Q20 9, 35 17" fill="none" stroke="#9df5e8" stroke-width="1.65" stroke-linecap="round"/>
    <path d="M5 24 Q20 16, 35 24" fill="none" stroke="#6ad4bc" stroke-width="1.65" stroke-linecap="round"/>
    <path d="M6 20.5 Q20 12.8, 34 20.5" fill="none" stroke="#72cfe3" stroke-width="3.5" opacity="0.22"/>
    <circle cx="13" cy="17.5" r="1.5" fill="#72cfe3"/>
    <circle cx="20" cy="16.2" r="1.5" fill="#72cfe3"/>
    <circle cx="27" cy="17.5" r="1.5" fill="#72cfe3"/>
    <path d="M9 28 Q20 22, 31 28" fill="none" stroke="#6ad4bc" stroke-width="1.2" stroke-dasharray="2.5 2.5" opacity="0.55"/>
  `,
  nucleoid: `
    <circle cx="20" cy="20" r="13.5" fill="#f0a51e" opacity="0.13"/>
    <path d="M12 16 C15 9, 27 10, 29 17 C31 24, 24 31, 16 29 C9 27, 9 19, 16 17 C23 15, 28 21, 23 26 C18 30, 12 24, 15 19" fill="none" stroke="#e5ba62" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M15 13 C22 12, 27 19, 21 24" fill="none" stroke="#ffe49c" stroke-width="1.3" stroke-linecap="round" opacity="0.8"/>
  `,
  plasmid: `
    <circle cx="20" cy="20" r="11" fill="#f2668b" opacity="0.16" stroke="#f2668b" stroke-width="1.55"/>
    <circle cx="20" cy="20" r="7.5" fill="none" stroke="#ffaac0" stroke-width="1.1" stroke-dasharray="3 2.5"/>
    <path d="M20 9 A11 11 0 0 1 30.5 17" fill="none" stroke="#e5ba62" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="11" cy="26" r="2" fill="#82d4e2"/>
  `,
  polysome: `
    <path d="M5 24 Q14 14, 21 21 T35 16" fill="none" stroke="#b48cff" stroke-width="1.9" stroke-linecap="round"/>
    <circle cx="11" cy="19.5" r="3.6" fill="#9a6cf5" stroke="#e4d6ff" stroke-width="1.1"/>
    <circle cx="20" cy="20.5" r="4" fill="#9a6cf5" stroke="#e4d6ff" stroke-width="1.1"/>
    <circle cx="29" cy="18.5" r="3.6" fill="#9a6cf5" stroke="#e4d6ff" stroke-width="1.1"/>
    <path d="M20 15.5 C18.5 12, 21.5 10.5, 20 7.5" fill="none" stroke="#6ad4bc" stroke-width="1.5" stroke-linecap="round"/>
  `,
  receptors: `
    <path d="M7 30 Q20 23, 33 30" fill="none" stroke="#22b8d6" stroke-width="1.65" stroke-linecap="round"/>
    <line x1="13" y1="27" x2="13" y2="17" stroke="#22b8d6" stroke-width="1.35" stroke-linecap="round"/>
    <line x1="20" y1="25.5" x2="20" y2="15" stroke="#82d4e2" stroke-width="1.35" stroke-linecap="round"/>
    <line x1="27" y1="27" x2="27" y2="17" stroke="#22b8d6" stroke-width="1.35" stroke-linecap="round"/>
    <circle cx="13" cy="15.5" r="2.1" fill="#72cfe3"/>
    <circle cx="20" cy="13.5" r="2.2" fill="#b4f5ff"/>
    <circle cx="27" cy="15.5" r="2.1" fill="#72cfe3"/>
    <path d="M12 10 A11 11 0 0 1 28 10" fill="none" stroke="#e5ba62" stroke-width="1.3" stroke-dasharray="2.5 2"/>
  `,
  glycogen: `
    <circle cx="20" cy="20" r="12" fill="#f5d77a" opacity="0.17" stroke="#f5d77a" stroke-width="1.4"/>
    <circle cx="20" cy="20" r="3.2" fill="#e5ba62"/>
    <circle cx="14.5" cy="15.5" r="2.3" fill="#f5d77a"/>
    <circle cx="25.5" cy="15.5" r="2.3" fill="#f5d77a"/>
    <circle cx="14.5" cy="24.5" r="2.3" fill="#f5d77a"/>
    <circle cx="25.5" cy="24.5" r="2.3" fill="#f5d77a"/>
    <circle cx="20" cy="12" r="1.9" fill="#ffeaa8"/>
    <circle cx="20" cy="28" r="1.9" fill="#ffeaa8"/>
    <circle cx="12" cy="20" r="1.8" fill="#ffeaa8"/>
    <circle cx="28" cy="20" r="1.8" fill="#ffeaa8"/>
  `,
  polyP: `
    <polygon points="20,7 31,13.5 31,26.5 20,33 9,26.5 9,13.5" fill="#6a3fd0" opacity="0.34" stroke="#b394e6" stroke-width="1.35" stroke-linejoin="round"/>
    <polygon points="20,12 26.5,16 26.5,24 20,28 13.5,24 13.5,16" fill="#9a6cf5" opacity="0.5"/>
    <circle cx="20" cy="20" r="2.6" fill="#e6d6ff"/>
  `,
  atpSynthase: `
    <rect x="12" y="25.5" width="16" height="6.5" rx="2.5" fill="#174d48" stroke="#1fb595" stroke-width="1.6"/>
    <rect x="18.3" y="18.5" width="3.4" height="7" rx="1.2" fill="#6ad4bc"/>
    <circle cx="20" cy="14" r="6.8" fill="#b44fc8" opacity="0.3" stroke="#b394e6" stroke-width="1.3"/>
    <circle cx="20" cy="14" r="2.4" fill="#e8c8ff"/>
    <circle cx="10" cy="10" r="2" fill="#f5b800"/>
    <circle cx="30" cy="10" r="2" fill="#f5b800"/>
  `,
  glycolysis: `
    <polygon points="10,7 13,8.7 13,12 10,13.7 7,12 7,8.7" fill="#f2c230"/>
    <path d="M12 13 L17 18 L20 22 L14 29 M20 22 L28 29" fill="none" stroke="#f0a92a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="17" cy="18" r="2.2" fill="#f08c2a"/>
    <circle cx="20" cy="22" r="2.5" fill="#f08c2a"/>
    <circle cx="13.5" cy="30.5" r="3.4" fill="#ee6f24" opacity="0.35" stroke="#ee6f24" stroke-width="1.5"/>
    <circle cx="28.5" cy="30.5" r="3.4" fill="#ee6f24" opacity="0.35" stroke="#ee6f24" stroke-width="1.5"/>
    <circle cx="29" cy="13" r="2.2" fill="#f5b800"/>
  `,
  tca: `
    <circle cx="20" cy="20" r="10.5" fill="#d8327a" opacity="0.14" stroke="#d8327a" stroke-width="1.45" stroke-dasharray="14 4"/>
    <path d="M27 12 L30.5 14 L28 17.5" fill="none" stroke="#ff82b8" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="20" cy="9.5" r="2.2" fill="#f59a2c"/>
    <circle cx="30.5" cy="20" r="2.2" fill="#2f7cf0"/>
    <circle cx="20" cy="30.5" r="2.2" fill="#7a52f0"/>
    <circle cx="9.5" cy="20" r="2.2" fill="#f5b800"/>
  `,
  motor: `
    <rect x="9" y="15" width="12" height="10" rx="3" fill="#174d48" stroke="#1fb595" stroke-width="1.35"/>
    <circle cx="15" cy="20" r="2.5" fill="#6ad4bc"/>
    <path d="M21 20 C25 14, 29 26, 35 19" fill="none" stroke="#a9d6c4" stroke-width="1.55" stroke-linecap="round"/>
    <path d="M12 10 V14 M18 10 V14" stroke="#14b8d8" stroke-width="1.4" stroke-linecap="round"/>
  `,
  flagellum: `
    <path d="M6 25 C11 13, 16 29, 22 18 C27 9, 31 24, 35 16" fill="none" stroke="#a9d6c4" stroke-width="4.5" stroke-linecap="round" opacity="0.22"/>
    <path d="M6 25 C11 13, 16 29, 22 18 C27 9, 31 24, 35 16" fill="none" stroke="#8ff5e0" stroke-width="1.55" stroke-linecap="round"/>
    <circle cx="6" cy="25" r="2.2" fill="#1fb595"/>
  `,

  // metabolism.anchors (5)
  pts: `
    <path d="M5 20 H35" stroke="#6ad4bc" stroke-width="1.45" opacity="0.45"/>
    <rect x="13" y="14" width="14" height="12" rx="4" fill="#1a4026" stroke="#6fc84a" stroke-width="1.35"/>
    <polygon points="20,6 23,7.8 23,11.2 20,13 17,11.2 17,7.8" fill="#f2c230"/>
    <path d="M20 15 V32 M17.5 29.5 L20 32.5 L22.5 29.5" fill="none" stroke="#f0a92a" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  pdh: `
    <circle cx="20" cy="20" r="9.5" fill="#e2452f" opacity="0.2" stroke="#f08c2a" stroke-width="1.3"/>
    <circle cx="16.5" cy="17.5" r="2.5" fill="#ee6f24"/>
    <circle cx="23.5" cy="17.5" r="2.5" fill="#e2452f"/>
    <circle cx="20" cy="23.5" r="2.5" fill="#e5ba62"/>
    <circle cx="32" cy="12" r="2.2" fill="#2f7cf0"/>
    <circle cx="32" cy="28" r="2" fill="#8a9aab"/>
  `,
  complexI: `
    <path d="M6 26 H34" stroke="#6ad4bc" stroke-width="1.45" opacity="0.4"/>
    <path d="M13 14 H19 V25 H28 V30 H13 Z" fill="#f0644f" opacity="0.35" stroke="#f0644f" stroke-width="1.35" stroke-linejoin="round"/>
    <path d="M24 21 V10 M21.5 13 L24 9.5 L26.5 13" fill="none" stroke="#14b8d8" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="10" cy="19" r="2.2" fill="#2f7cf0"/>
  `,
  oxidase: `
    <path d="M6 25 H34" stroke="#6ad4bc" stroke-width="1.45" opacity="0.4"/>
    <rect x="14" y="16" width="12" height="14" rx="4" fill="#d9325f" opacity="0.34" stroke="#e06c75" stroke-width="1.35"/>
    <circle cx="11" cy="12" r="2.4" fill="#5aa8f0"/>
    <circle cx="15" cy="12" r="2.4" fill="#5aa8f0"/>
    <path d="M27 21 V10 M24.5 13 L27 9.5 L29.5 13" fill="none" stroke="#14b8d8" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="20" cy="34" r="2.3" fill="#9fd8ff"/>
  `,
  protons: `
    <path d="M5 24 Q20 18, 35 24" fill="none" stroke="#6ad4bc" stroke-width="1.45" opacity="0.5"/>
    <circle cx="11" cy="14" r="3.6" fill="#14b8d8" opacity="0.32" stroke="#72cfe3" stroke-width="1.5"/>
    <circle cx="20" cy="11.5" r="4" fill="#14b8d8" opacity="0.4" stroke="#9df5ff" stroke-width="1.5"/>
    <circle cx="29" cy="14" r="3.6" fill="#14b8d8" opacity="0.32" stroke="#72cfe3" stroke-width="1.5"/>
    <path d="M20 9.5 V13.5 M18 11.5 H22" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round"/>
    <path d="M14 31 V25 M20 32 V24 M26 31 V25" stroke="#72cfe3" stroke-width="1.4" stroke-linecap="round" opacity="0.75"/>
  `,

  // feeding.anchors (4)
  vesicle: `
    <circle cx="20" cy="20" r="12" fill="#f59ac4" opacity="0.2" stroke="#f59ac4" stroke-width="1.9"/>
    <circle cx="20" cy="20" r="8" fill="none" stroke="#ffd2e8" stroke-width="1.1" stroke-dasharray="3 2.5"/>
    <circle cx="17" cy="18" r="2.4" fill="#2fbf5a"/>
    <circle cx="23.5" cy="18.5" r="2.2" fill="#f2c230"/>
    <circle cx="20" cy="24" r="2.2" fill="#ec7fb0"/>
  `,
  glucose: `
    <polygon points="20,8 30,14 30,26 20,32 10,26 10,14" fill="#f2c230" opacity="0.26" stroke="#f2c230" stroke-width="1.45" stroke-linejoin="round"/>
    <circle cx="20" cy="20" r="3.4" fill="#fff0b0"/>
    <circle cx="30" cy="14" r="2" fill="#e5ba62"/>
  `,
  protein: `
    <path d="M12 22 C10 15, 16 10, 22 12 C28 10, 32 16, 29 22 C31 28, 24 31, 19 28 C13 30, 10 26, 12 22 Z" fill="#ec7fb0" opacity="0.28" stroke="#ec7fb0" stroke-width="1.35"/>
    <path d="M15 20 C17 16, 23 16, 25 20 C23 24, 17 24, 15 20 Z" fill="#ffd2e8" opacity="0.45"/>
  `,
  glycogenFood: `
    <circle cx="20" cy="20" r="3.4" fill="#f5d77a"/>
    <circle cx="13" cy="15" r="2.8" fill="#f5d77a" opacity="0.88"/>
    <circle cx="27" cy="15" r="2.8" fill="#f5d77a" opacity="0.88"/>
    <circle cx="14" cy="26" r="2.8" fill="#e5ba62" opacity="0.85"/>
    <circle cx="26" cy="26" r="2.8" fill="#e5ba62" opacity="0.85"/>
    <circle cx="20" cy="10.5" r="2.2" fill="#fff0c4"/>
    <circle cx="20" cy="29.5" r="2.2" fill="#fff0c4"/>
  `,

  // Dynamic evolution attachments & key metabolites
  spear: `
    <line x1="9" y1="31" x2="31" y2="9" stroke="#e06c75" stroke-width="1.65" stroke-linecap="round"/>
    <polygon points="33,7 30,15 25,10" fill="#e06c75" stroke="#ffe0e8" stroke-width="1.1"/>
    <path d="M11 25 L15 29 M15 21 L19 25" stroke="#e5ba62" stroke-width="1.35" stroke-linecap="round"/>
  `,
  pili: `
    <circle cx="10" cy="30" r="4.5" fill="#6ad4bc" opacity="0.3" stroke="#6ad4bc" stroke-width="1.6"/>
    <line x1="13" y1="27" x2="30" y2="10" stroke="#82d4e2" stroke-width="1.9" stroke-linecap="round"/>
    <path d="M26 9.5 L31.5 8.5 L30.5 14" fill="none" stroke="#e5ba62" stroke-width="1.3" stroke-linecap="round"/>
  `,
  thylakoids: `
    <ellipse cx="20" cy="15" rx="11.5" ry="3.8" fill="#52c498" opacity="0.35" stroke="#6ad4bc" stroke-width="1.6"/>
    <ellipse cx="20" cy="21" rx="12.5" ry="4" fill="#1fb57a" opacity="0.4" stroke="#6df2c4" stroke-width="1.6"/>
    <ellipse cx="20" cy="27" rx="11.5" ry="3.8" fill="#52c498" opacity="0.35" stroke="#6ad4bc" stroke-width="1.6"/>
  `,
  carboxysomes: `
    <polygon points="20,7 31,13.5 31,26.5 20,33 9,26.5 9,13.5" fill="#6ad4bc" opacity="0.2" stroke="#6ad4bc" stroke-width="1.35" stroke-linejoin="round"/>
    <polygon points="20,13 26,20 20,27 14,20" fill="#b394e6" opacity="0.3" stroke="#b394e6" stroke-width="1.3"/>
  `,
  magnetosomes: `
    <path d="M7 20 Q20 12, 33 20" fill="none" stroke="#8fb8ff" stroke-width="1.2" stroke-dasharray="2.5 2.5" opacity="0.65"/>
    <polygon points="10,18 12.5,20 10,22 7.5,20" fill="#8fb8ff"/>
    <polygon points="15,18 17.5,20 15,22 12.5,20" fill="#8fb8ff"/>
    <polygon points="20,18 22.5,20 20,22 17.5,20" fill="#d8e8ff"/>
    <polygon points="25,18 27.5,20 25,22 22.5,20" fill="#8fb8ff"/>
    <polygon points="30,18 32.5,20 30,22 27.5,20" fill="#8fb8ff"/>
  `,
  gasVesicles: `
    <path d="M15 9 L20 20 L15 31 L10 20 Z" fill="#bdf7ee" opacity="0.32" stroke="#8ff5e0" stroke-width="1.5"/>
    <path d="M25 11 L29.5 20 L25 29 L20.5 20 Z" fill="#82d4e2" opacity="0.3" stroke="#82d4e2" stroke-width="1.5"/>
  `,
  endosymbiont: `
    <circle cx="20" cy="20" r="12" fill="#52c498" opacity="0.2" stroke="#6ad4bc" stroke-width="1.6" stroke-dasharray="3 2"/>
    <ellipse cx="20" cy="20" rx="7.5" ry="5" fill="#52c498" opacity="0.72" stroke="#b6fff0" stroke-width="1.4"/>
  `,
  wall: `
    <rect x="7" y="12" width="26" height="16" rx="8" fill="#6ad4bc" opacity="0.18" stroke="#e5ba62" stroke-width="1.35"/>
    <line x1="13" y1="12.5" x2="13" y2="27.5" stroke="#6ad4bc" stroke-width="1.4"/>
    <line x1="20" y1="12.5" x2="20" y2="27.5" stroke="#6ad4bc" stroke-width="1.4"/>
    <line x1="27" y1="12.5" x2="27" y2="27.5" stroke="#6ad4bc" stroke-width="1.4"/>
    <line x1="8" y1="20" x2="32" y2="20" stroke="#e5ba62" stroke-width="1.3"/>
  `,
  capsule: `
    <circle cx="20" cy="20" r="14" fill="#82d4e2" opacity="0.14" stroke="#82d4e2" stroke-width="1.3" stroke-dasharray="3 2.5"/>
    <rect x="13" y="16" width="14" height="8" rx="4" fill="#174a50" stroke="#6ad4bc" stroke-width="1.6"/>
  `,
  atp: `
    <polygon points="20,6 23.5,15.5 34,16 25.5,22 28.5,32 20,26 11.5,32 14.5,22 6,16 16.5,15.5" fill="#f5b800" opacity="0.35" stroke="#e5ba62" stroke-width="1.3" stroke-linejoin="round"/>
    <circle cx="20" cy="20" r="3" fill="#fff3c4"/>
  `,
  nadh: `
    <circle cx="20" cy="20" r="10.5" fill="#2f7cf0" opacity="0.28" stroke="#68a8ff" stroke-width="1.35"/>
    <circle cx="20" cy="20" r="4" fill="#a8d0ff"/>
  `,
  oxygen: `
    <circle cx="15" cy="20" r="6" fill="#5aa8f0" opacity="0.32" stroke="#85c8ff" stroke-width="1.3"/>
    <circle cx="25" cy="20" r="6" fill="#5aa8f0" opacity="0.32" stroke="#85c8ff" stroke-width="1.3"/>
  `,
  aminoAcid: `
    <circle cx="20" cy="20" r="8.5" fill="#2fbf5a" opacity="0.3" stroke="#68e88c" stroke-width="1.35"/>
    <circle cx="20" cy="20" r="3" fill="#b8ffd0"/>
  `,
  sdh: `
    <path d="M6 24 H34" stroke="#6ad4bc" stroke-width="1.45" opacity="0.4"/>
    <rect x="13" y="15" width="14" height="12" rx="4" fill="#f59a2c" opacity="0.35" stroke="#e5ba62" stroke-width="1.35"/>
  `,
});

const ORGANELLE_ALIASES = Object.freeze({
  endosymbionts: 'endosymbiont',
  t6ss: 'spear',
  atp_synthase: 'atpSynthase',
  polyphosphate: 'polyP',
  chemoreceptors: 'receptors',
  bo3: 'oxidase',
  bd: 'oxidase',
});

export function getOrganelleGlyph(anchorKey, size = 40) {
  const resolved = ORGANELLE_ALIASES[anchorKey] || anchorKey;
  const body = ORGANELLE_GLYPHS[resolved] || ORGANELLE_GLYPHS.envelope;
  return wrapSvg(body, size, '0 0 40 40', `ui-glyph ui-glyph--organelle ui-glyph--${resolved || 'envelope'}`);
}

// ============================================================================
// 5. OPTICAL-INSTRUMENT HUD GLYPHS (20x20 viewBox) — 1.25px Etched Hairlines
// ============================================================================
const HUD_GLYPHS = Object.freeze({
  genome: `
    <circle cx="10" cy="10" r="7.4" fill="none" stroke="currentColor" stroke-width="1.05" opacity="0.34"/>
    <path d="M10 2.6 A7.4 7.4 0 0 1 17.4 10" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/>
    <path d="M6.8 6.6 C10 8.5, 10 11.5, 13.2 13.4 M13.2 6.6 C10 8.5, 10 11.5, 6.8 13.4" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
    <circle cx="10" cy="10" r="1.2" fill="#e5ba62"/>
  `,
  codex: `
    <rect x="3.8" y="3.2" width="12.4" height="13.6" rx="1.2" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-width="1.2"/>
    <circle cx="10" cy="8.8" r="2.8" fill="none" stroke="currentColor" stroke-width="1.15"/>
    <circle cx="10" cy="8.8" r="0.9" fill="currentColor"/>
    <line x1="6.8" y1="14" x2="13.2" y2="14" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" opacity="0.72"/>
  `,
  scan: `
    <path d="M3.6 7 V3.6 H7 M13 3.6 H16.4 V7 M16.4 13 V16.4 H13 M7 16.4 H3.6 V13" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="square"/>
    <circle cx="10" cy="10" r="2.8" fill="none" stroke="currentColor" stroke-width="1.1"/>
    <circle cx="10" cy="10" r="0.9" fill="currentColor"/>
  `,
  inspect: `
    <circle cx="10" cy="10" r="6.8" fill="none" stroke="currentColor" stroke-width="1.15" opacity="0.75"/>
    <path d="M10 1.8 V4.2 M10 15.8 V18.2 M1.8 10 H4.2 M15.8 10 H18.2" stroke="currentColor" stroke-width="1.15" stroke-linecap="square"/>
    <circle cx="10" cy="10" r="1.35" fill="currentColor"/>
  `,
  optics: `
    <circle cx="10" cy="10" r="5.6" fill="none" stroke="currentColor" stroke-width="1.15" opacity="0.82"/>
    <path d="M10 2.4 V4.4 M10 15.6 V17.6 M2.4 10 H4.4 M15.6 10 H17.6" stroke="currentColor" stroke-width="1.1" stroke-linecap="square" opacity="0.72"/>
    <circle cx="10" cy="10" r="1.5" fill="none" stroke="currentColor" stroke-width="1.1"/>
  `,
  clock: `
    <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" stroke-width="1.2"/>
    <path d="M10 6 V10 L12.8 11.8" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="10" cy="10" r="0.85" fill="currentColor"/>
  `,
  audio: `
    <path d="M3.8 8.2 H6.6 L10 5.2 V14.8 L6.6 11.8 H3.8 Z" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M12.8 7.8 A3.4 3.4 0 0 1 12.8 12.2 M15 5.8 A6.2 6.2 0 0 1 15 14.2" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"/>
  `,
  mute: `
    <path d="M3.8 8.2 H6.6 L10 5.2 V14.8 L6.6 11.8 H3.8 Z" fill="currentColor" fill-opacity="0.08" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M13 7.8 L16.8 12.2 M16.8 7.8 L13 12.2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
  `,
  weapon_none: `
    <circle cx="10" cy="10" r="6.2" fill="none" stroke="currentColor" stroke-width="1.1" stroke-dasharray="2.2 2.4" opacity="0.55"/>
    <circle cx="10" cy="10" r="1.2" fill="currentColor" opacity="0.48"/>
  `,
  weapon_spear: `
    <line x1="4" y1="16" x2="15.2" y2="4.8" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/>
    <polygon points="16.8,3.2 14.8,8.4 11.6,5.2" fill="currentColor"/>
    <path d="M7.2 10.6 L9.4 12.8" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>
  `,
  weapon_dart: `
    <line x1="4.6" y1="15.4" x2="14.4" y2="5.6" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/>
    <polygon points="16.8,3.2 14.6,8 12,5.4" fill="currentColor"/>
    <path d="M4.6 15.4 L3.4 12.4 M4.6 15.4 L7.6 16.6" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"/>
  `,
  weapon_harpoon: `
    <path d="M3.6 16.4 C6 13.5, 7.6 15.4, 9.6 12.4 L15.2 4.8" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>
    <polygon points="16.8,3.2 14.8,8.2 11.8,5.2" fill="currentColor"/>
    <path d="M12.2 8.2 L9.8 7.8 M13 9 L13.4 11.4" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"/>
  `,
  weapon_lyse: `
    <circle cx="9.6" cy="10.4" r="4.4" fill="currentColor" fill-opacity="0.10" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2.6 2"/>
    <circle cx="14.5" cy="6" r="1.6" fill="currentColor" opacity="0.82"/>
    <circle cx="14.8" cy="14" r="1.4" fill="currentColor" opacity="0.68"/>
    <circle cx="5.2" cy="6.6" r="1.2" fill="currentColor" opacity="0.62"/>
  `,
  digest: `
    <circle cx="10" cy="10" r="6.6" fill="#e5ba62" fill-opacity="0.10" stroke="#e5ba62" stroke-width="1.2" stroke-dasharray="2.6 2"/>
    <polygon points="10,5.2 11.4,8.6 14.8,10 11.4,11.4 10,14.8 8.6,11.4 5.2,10 8.6,8.6" fill="#e5ba62"/>
  `,
  dissect: `
    <path d="M6.8 4.6 C9.6 7, 10.4 13, 13.2 15.4 M13.2 4.6 C10.4 7, 9.6 13, 6.8 15.4" fill="none" stroke="#b394e6" stroke-width="1.3" stroke-linecap="round"/>
    <line x1="7.8" y1="7.3" x2="12.2" y2="7.3" stroke="#e5ba62" stroke-width="1.05"/>
    <line x1="7.8" y1="12.7" x2="12.2" y2="12.7" stroke="#e5ba62" stroke-width="1.05"/>
    <circle cx="10" cy="10" r="1.15" fill="#e6f0ee"/>
  `,
  keep: `
    <circle cx="10" cy="10" r="7" fill="#6ad4bc" fill-opacity="0.10" stroke="#6ad4bc" stroke-width="1.2"/>
    <ellipse cx="10" cy="10" rx="3.8" ry="2.4" fill="#6ad4bc" fill-opacity="0.55" stroke="#c8f5ea" stroke-width="1.0"/>
  `,
  trophic_photo: `
    <circle cx="10" cy="10" r="3.8" fill="#6ad4bc" fill-opacity="0.18" stroke="#6ad4bc" stroke-width="1.2"/>
    <path d="M10 2.6 V4.6 M10 15.4 V17.4 M2.6 10 H4.6 M15.4 10 H17.4 M4.8 4.8 L6.2 6.2 M13.8 13.8 L15.2 15.2 M15.2 4.8 L13.8 6.2 M6.2 13.8 L4.8 15.2" stroke="#e5ba62" stroke-width="1.15" stroke-linecap="round"/>
  `,
  trophic_forager: `
    <rect x="3.6" y="7.2" width="8.8" height="5.6" rx="2.8" fill="#72cfe3" fill-opacity="0.16" stroke="#72cfe3" stroke-width="1.2"/>
    <circle cx="15.4" cy="8.2" r="1.25" fill="#e5ba62"/>
    <circle cx="16.2" cy="11.8" r="1.1" fill="#6ad4bc"/>
  `,
  trophic_predator: `
    <path d="M4.2 5.8 L15.4 10 L4.2 14.2 L7.2 10 Z" fill="#e06c75" fill-opacity="0.18" stroke="#e06c75" stroke-width="1.2" stroke-linejoin="round"/>
    <circle cx="11.4" cy="10" r="1.1" fill="#f5d0d4"/>
  `,
  trophic_phage: `
    <polygon points="10,3.2 13.8,5.5 13.8,9.4 10,11.8 6.2,9.4 6.2,5.5" fill="#b394e6" fill-opacity="0.18" stroke="#b394e6" stroke-width="1.15" stroke-linejoin="round"/>
    <line x1="10" y1="11.8" x2="10" y2="15.4" stroke="#b394e6" stroke-width="1.25"/>
    <path d="M10 14.4 L6.8 17.4 M10 14.4 L13.2 17.4 M10 15 L8.6 17.6 M10 15 L11.4 17.6" stroke="#b394e6" stroke-width="1.05" stroke-linecap="round"/>
  `,
  trophic_struct: `
    <polygon points="10,3.2 16.2,7.6 14.4,15.8 5.6,15.8 3.8,7.6" fill="#9ab2b6" fill-opacity="0.14" stroke="#9ab2b6" stroke-width="1.2" stroke-linejoin="round"/>
    <line x1="10" y1="3.2" x2="10" y2="15.8" stroke="#d8ece8" stroke-width="0.95" opacity="0.58"/>
  `,
  sun: `
    <circle cx="10" cy="10" r="3.4" fill="#e5ba62" fill-opacity="0.20" stroke="#e5ba62" stroke-width="1.25"/>
    <path d="M10 2.6 V4.5 M10 15.5 V17.4 M2.6 10 H4.5 M15.5 10 H17.4 M4.8 4.8 L6.1 6.1 M13.9 13.9 L15.2 15.2 M15.2 4.8 L13.9 6.1 M6.1 13.9 L4.8 15.2" stroke="#e5ba62" stroke-width="1.2" stroke-linecap="round"/>
  `,
  moon: `
    <path d="M13.4 13.1 A6 6 0 0 1 6.9 6.6 A6 6 0 1 0 13.4 13.1 Z" fill="#b394e6" fill-opacity="0.16" stroke="#c8b8eb" stroke-width="1.25" stroke-linejoin="round"/>
    <circle cx="14.4" cy="5.6" r="0.95" fill="#e6f0ee"/>
  `,
  dawn: `
    <path d="M3.2 14.2 H16.8" stroke="#e5ba62" stroke-width="1.2" stroke-linecap="round" opacity="0.72"/>
    <path d="M5.6 14.2 A4.4 4.4 0 0 1 14.4 14.2" fill="#e5ba62" fill-opacity="0.20" stroke="#e5ba62" stroke-width="1.2"/>
    <path d="M10 4.6 V8 M8 6.8 L10 4.4 L12 6.8" fill="none" stroke="#e5ba62" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  dusk: `
    <path d="M3.2 13.4 H16.8" stroke="#d8926a" stroke-width="1.2" stroke-linecap="round" opacity="0.72"/>
    <path d="M5.6 13.4 A4.4 4.4 0 0 1 14.4 13.4" fill="#d8926a" fill-opacity="0.20" stroke="#e08b6c" stroke-width="1.2"/>
    <path d="M10 4.8 V8.4 M8 6.6 L10 8.8 L12 6.6" fill="none" stroke="#b394e6" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  uv: `
    <circle cx="10" cy="8.5" r="3" fill="#b394e6" fill-opacity="0.20" stroke="#b394e6" stroke-width="1.2"/>
    <path d="M10 2.6 V4 M5 5 L6.1 6.1 M15 5 L13.9 6.1 M4 14.4 Q7 12.2, 10 14.4 T16 14.4" fill="none" stroke="#e5ba62" stroke-width="1.2" stroke-linecap="round"/>
  `,
  integrity: `
    <path d="M10 3.2 L15.8 5.6 V10.2 C15.8 13.6 13.4 16 10 17.2 C6.6 16 4.2 13.6 4.2 10.2 V5.6 Z" fill="currentColor" fill-opacity="0.10" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M6.8 10.2 H8.6 L9.7 8.2 L10.9 12 L11.9 10.2 H13.4" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  dna: `
    <path d="M5.8 3.2 C5.8 7.2, 14.2 7.8, 14.2 10 C14.2 12.2, 5.8 12.8, 5.8 16.8" fill="none" stroke="#e5ba62" stroke-width="1.3" stroke-linecap="round"/>
    <path d="M14.2 3.2 C14.2 7.2, 5.8 7.8, 5.8 10 C5.8 12.2, 14.2 12.8, 14.2 16.8" fill="none" stroke="#6ad4bc" stroke-width="1.3" stroke-linecap="round"/>
    <line x1="7.2" y1="5.4" x2="12.8" y2="5.4" stroke="#f2dca2" stroke-width="1.0" stroke-linecap="round" opacity="0.8"/>
    <line x1="8" y1="10" x2="12" y2="10" stroke="#c4efe6" stroke-width="1.0" stroke-linecap="round" opacity="0.8"/>
    <line x1="7.2" y1="14.6" x2="12.8" y2="14.6" stroke="#f2dca2" stroke-width="1.0" stroke-linecap="round" opacity="0.8"/>
  `,
  info: `
    <circle cx="10" cy="10" r="6.8" fill="none" stroke="currentColor" stroke-width="1.15" opacity="0.72"/>
    <circle cx="10" cy="6.8" r="0.95" fill="currentColor"/>
    <line x1="10" y1="9.2" x2="10" y2="13.6" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
  `,
  wall: `
    <rect x="3.6" y="5.6" width="12.8" height="8.8" rx="4.4" fill="currentColor" fill-opacity="0.10" stroke="currentColor" stroke-width="1.25"/>
    <line x1="8" y1="6" x2="8" y2="14" stroke="currentColor" stroke-width="1.0" opacity="0.72"/>
    <line x1="12" y1="6" x2="12" y2="14" stroke="currentColor" stroke-width="1.0" opacity="0.72"/>
    <line x1="4.2" y1="10" x2="15.8" y2="10" stroke="currentColor" stroke-width="1.0" opacity="0.72"/>
  `,
  divide: `
    <circle cx="7.2" cy="10" r="4" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="1.2"/>
    <circle cx="12.8" cy="10" r="4" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="1.2"/>
  `,
});

const HUD_ALIASES = Object.freeze({
  secreted_hydrolase: 'weapon_lyse',
  tethered_hydrolase: 'weapon_lyse',
  colicin_cloud: 'weapon_lyse',
  ros_burst: 'weapon_lyse',
  vesicle_decoys: 'weapon_lyse',
  t6ss_spear: 'weapon_spear',
  tailocin_dart: 'weapon_dart',
  flagellar_harpoon: 'weapon_harpoon',
  trophic_mutualist: 'keep',
  trophic_phenomenon: 'uv',
  trophic_landmark: 'trophic_struct',
  trophic_decomposer: 'trophic_forager',
});

export function getHudGlyph(name, size = 20) {
  const resolved = HUD_ALIASES[name] || name;
  const body = HUD_GLYPHS[resolved] || HUD_GLYPHS.info;
  return wrapSvg(body, size, '0 0 20 20', `ui-glyph ui-glyph--hud ui-glyph--${resolved || 'info'}`);
}

// ============================================================================
// 6. BIOLOGICAL HONESTY MICRO-GEMS (12x12 viewBox) — Etched Faceted Marks
// ============================================================================
const HONESTY_GEMS = Object.freeze({
  established: `
    <circle cx="6" cy="6" r="4.4" fill="#6ad4bc" fill-opacity="0.18" stroke="#6ad4bc" stroke-width="1.1"/>
    <circle cx="6" cy="6" r="1.9" fill="#6ad4bc"/>
    <circle cx="4.9" cy="4.9" r="0.65" fill="#e6f0ee" opacity="0.82"/>
  `,
  debated: `
    <polygon points="6,1.4 10.6,6 6,10.6 1.4,6" fill="#e5ba62" fill-opacity="0.20" stroke="#e5ba62" stroke-width="1.1" stroke-linejoin="round"/>
    <polygon points="6,3.6 8.4,6 6,8.4 3.6,6" fill="#e5ba62"/>
  `,
  hypothesis: `
    <polygon points="6,1.6 10.6,9.6 1.4,9.6" fill="#b394e6" fill-opacity="0.20" stroke="#b394e6" stroke-width="1.1" stroke-linejoin="round"/>
    <circle cx="6" cy="7.2" r="1.2" fill="#e2d6f7"/>
  `,
  staging: `
    <circle cx="6" cy="6" r="4.5" fill="#de965a" fill-opacity="0.16" stroke="#de965a" stroke-width="1.1"/>
    <circle cx="6" cy="6" r="2.3" fill="none" stroke="#f2cca8" stroke-width="0.95"/>
    <circle cx="6" cy="6" r="0.9" fill="#de965a"/>
  `,
  invention: `
    <polygon points="6,1.2 7.3,4.7 10.8,6 7.3,7.3 6,10.8 4.7,7.3 1.2,6 4.7,4.7" fill="#e06c75" fill-opacity="0.24" stroke="#e06c75" stroke-width="1.05" stroke-linejoin="round"/>
    <circle cx="6" cy="6" r="1.2" fill="#f5d4d8"/>
  `,
  road: `
    <polygon points="6,1.4 10.3,5.5 8.7,10.3 3.3,10.3 1.7,5.5" fill="#c486d9" fill-opacity="0.20" stroke="#c486d9" stroke-width="1.05" stroke-linejoin="round"/>
    <circle cx="6" cy="6.2" r="1.35" fill="#ecd6f5"/>
  `,
});

function normalizeTone(tone) {
  const s = String(tone || '').toLowerCase().trim();
  if (s.includes('road')) return 'road';
  if (s.includes('invent')) return 'invention';
  if (s.includes('stag')) return 'staging';
  if (s.includes('hypo')) return 'hypothesis';
  if (s.includes('debat')) return 'debated';
  return 'established';
}

export function getHonestyGem(tone, size = 12) {
  const key = normalizeTone(tone);
  return wrapSvg(HONESTY_GEMS[key], size, '0 0 12 12', `ui-glyph ui-glyph--gem ui-glyph--gem-${key}`);
}

// ============================================================================
// 7. LIVE DYNAMIC CELL PORTRAIT SVG (140x140 viewBox)
//    Dark-field condenser optical plate reflecting active form, coats,
//    flagella, weapons, organelles, pigments, and endosymbionts.
// ============================================================================
export function buildCellPortraitSvg(evoState = {}, evoStats = {}, size = 140) {
  const uid = `cp${++_uidSeq}`;
  const v = evoStats?.visuals || {};
  const unlocked = evoState?.unlocked;
  const hasNode = (id) => (unlocked && typeof unlocked.has === 'function' ? unlocked.has(id) : false);

  const hasWall = Boolean(v.hasWall ?? evoStats?.hasWall ?? evoState?.wallActive);
  const rawForm = v.form || evoStats?.form || evoState?.form || 'rod';
  const form = hasWall ? 'rod' : rawForm;
  const hasCapsule = Boolean(v.hasCapsule ?? evoStats?.hasCapsule ?? hasNode('capsule_cloak'));
  const biolum = Number(v.biolum ?? (evoStats?.hasQuorumLux || hasNode('quorum_lux') ? 1 : 0));
  const rhodopsin = Number(v.rhodopsin ?? (hasNode('proteorhodopsin') ? 1 : 0));
  const carotenoid = Number(v.carotenoid ?? (hasNode('carotenoid_shield') ? 1 : 0));
  const extraFlagella = Number(v.extraFlagella ?? ((hasNode('motor_array') ? 4 : 0) + (hasNode('flagellar_harpoon') ? 2 : 0)));
  const hasSpear = Boolean(v.hasSpear ?? hasNode('t6ss_spear'));
  const hasPili = Boolean(v.hasPili ?? evoStats?.hasGrapple ?? (hasNode('pili_grapple') || hasNode('flagellar_harpoon')));
  const hasThylakoids = Boolean(v.hasThylakoids ?? hasNode('thylakoid_centre'));
  const hasCarboxysomes = Boolean(v.hasCarboxysomes ?? hasNode('carboxysome'));
  const hasGasVesicles = Boolean(v.hasGasVesicles ?? evoStats?.hasGasVesicles ?? hasNode('gas_vesicles'));
  const hasMagnetosomes = Boolean(v.hasMagnetosomes ?? hasGasVesicles);
  const hasMicrolens = Boolean(evoStats?.hasMicrolens ?? hasNode('spherical_microlens'));
  const symCount = Number(
    v.endosymbionts ?? (Array.isArray(evoState?.endosymbionts) ? evoState.endosymbionts.length : 0),
  );

  // Calibrated biological membrane & cytoplasm tones (restrained wet-mount optical glass)
  let rimColor = '#6ad4bc';
  let coreInner = '#1e5c58';
  let coreOuter = '#0b222c';
  if (rhodopsin > 0 && carotenoid > 0) {
    rimColor = '#df9ec8';
    coreInner = '#58385c';
    coreOuter = '#1b1526';
  } else if (rhodopsin > 0) {
    rimColor = '#b894e6';
    coreInner = '#3e2961';
    coreOuter = '#141226';
  } else if (carotenoid > 0) {
    rimColor = '#e5ba62';
    coreInner = '#5c411d';
    coreOuter = '#1e1712';
  }

  let bodyShape = '';
  let innerRimShape = '';
  let capsuleShape = '';
  let wallOverlay = '';
  let rearX = 43;
  let frontX = 97;

  if (form === 'sphere') {
    rearX = 46;
    frontX = 94;
    capsuleShape = `<circle cx="70" cy="70" r="34" fill="#72cfe3" fill-opacity="0.08" stroke="#a8dcd6" stroke-width="1" stroke-dasharray="3.5 3"/>`;
    bodyShape = `<circle cx="70" cy="70" r="24" fill="url(#${uid}-fill)" stroke="${rimColor}" stroke-width="1.8"/>`;
    innerRimShape = `<circle cx="70" cy="70" r="20.6" fill="none" stroke="#e6f0ee" stroke-width="0.8" opacity="0.20"/>`;
  } else if (form === 'sheet') {
    rearX = 39;
    frontX = 101;
    capsuleShape = `<path d="M31 72 C35 45, 58 37, 78 43 C97 49, 111 55, 110 72 C109 89, 92 101, 69 99 C47 97, 29 88, 31 72 Z" fill="#72cfe3" fill-opacity="0.08" stroke="#a8dcd6" stroke-width="1" stroke-dasharray="3.5 3"/>`;
    bodyShape = `<path d="M38 72 C41 53, 59 46, 76 51 C91 55, 102 60, 101 72 C100 84, 87 93, 69 91 C52 90, 36 84, 38 72 Z" fill="url(#${uid}-fill)" stroke="${rimColor}" stroke-width="1.8"/>`;
    innerRimShape = `<path d="M44 72 C47 58, 61 52, 75 56 C87 59, 95 63, 94 72 C93 80, 83 86, 69 85 C56 84, 43 80, 44 72 Z" fill="none" stroke="#e6f0ee" stroke-width="0.8" opacity="0.18"/>`;
  } else if (form === 'tendril') {
    rearX = 32;
    frontX = 106;
    capsuleShape = `<path d="M27 83 C43 52, 62 94, 83 62 C93 48, 106 50, 113 59" fill="none" stroke="#72cfe3" stroke-width="26" stroke-linecap="round" opacity="0.08"/>`;
    bodyShape = `<path d="M32 82 C47 55, 64 90, 82 62 C91 50, 101 52, 106 59" fill="none" stroke="${rimColor}" stroke-width="18" stroke-linecap="round" opacity="0.20"/>
      <path d="M32 82 C47 55, 64 90, 82 62 C91 50, 101 52, 106 59" fill="none" stroke="url(#${uid}-fill)" stroke-width="14.5" stroke-linecap="round"/>
      <path d="M32 82 C47 55, 64 90, 82 62 C91 50, 101 52, 106 59" fill="none" stroke="${rimColor}" stroke-width="1.65" stroke-linecap="round"/>`;
    innerRimShape = `<path d="M36 80 C49 58, 64 87, 81 62 C89 53, 98 54, 103 59" fill="none" stroke="#e6f0ee" stroke-width="0.9" stroke-linecap="round" opacity="0.24"/>`;
  } else {
    rearX = 42;
    frontX = 98;
    capsuleShape = `<rect x="33" y="45" width="74" height="50" rx="25" fill="#72cfe3" fill-opacity="0.08" stroke="#a8dcd6" stroke-width="1" stroke-dasharray="3.5 3"/>`;
    bodyShape = `<rect x="42" y="53" width="56" height="34" rx="17" fill="url(#${uid}-fill)" stroke="${rimColor}" stroke-width="1.8"/>`;
    innerRimShape = `<rect x="45.5" y="56.5" width="49" height="27" rx="13.5" fill="none" stroke="#e6f0ee" stroke-width="0.8" opacity="0.20"/>`;
    if (hasWall) {
      wallOverlay = `
        <rect x="40" y="51" width="60" height="38" rx="19" fill="none" stroke="#e5ba62" stroke-width="1.8" stroke-dasharray="4.5 3"/>
        <path d="M54 53 V87 M64 53 V87 M74 53 V87 M84 53 V87 M44 64 H96 M44 76 H96" stroke="#e5ba62" stroke-width="0.85" opacity="0.38"/>
      `;
    }
  }

  const baseFlagella = `
    <path d="M${rearX} 67 C${rearX - 11} 58, ${rearX - 20} 72, ${rearX - 31} 63" fill="none" stroke="#8ad4dc" stroke-width="1.2" stroke-linecap="round" opacity="0.72"/>
    <path d="M${rearX} 70 C${rearX - 13} 64, ${rearX - 21} 78, ${rearX - 33} 71" fill="none" stroke="#6ad4bc" stroke-width="1.5" stroke-linecap="round" opacity="0.85"/>
    <path d="M${rearX} 73 C${rearX - 10} 81, ${rearX - 19} 68, ${rearX - 30} 78" fill="none" stroke="#b6e8de" stroke-width="1.1" stroke-linecap="round" opacity="0.62"/>
  `;

  let extraFlagMarkup = '';
  if (extraFlagella > 0) {
    const anchors = [
      [56, 53, 'M56 53 C51 43, 44 47, 37 37'],
      [56, 87, 'M56 87 C51 97, 44 93, 37 103'],
      [74, 52, 'M74 52 C70 40, 62 43, 57 32'],
      [74, 88, 'M74 88 C70 100, 62 97, 57 108'],
      [86, 55, 'M86 55 C88 44, 80 41, 79 31'],
      [86, 85, 'M86 85 C88 96, 80 99, 79 109'],
    ];
    const count = Math.min(anchors.length, extraFlagella);
    for (let i = 0; i < count; i++) {
      const [bx, by, d] = anchors[i];
      extraFlagMarkup += `<circle cx="${bx}" cy="${by}" r="1.8" fill="#e5ba62" stroke="#08131b" stroke-width="0.7"/><path d="${d}" fill="none" stroke="#8ad4dc" stroke-width="1.15" stroke-linecap="round" opacity="0.76"/>`;
    }
  }

  const piliMarkup = hasPili
    ? `
      <line x1="${frontX - 6}" y1="58" x2="${frontX + 14}" y2="42" stroke="#8ad4dc" stroke-width="1.05" stroke-dasharray="2.5 2" stroke-linecap="round" opacity="0.72"/>
      <circle cx="${frontX + 14.5}" cy="41.5" r="1.4" fill="#e5ba62"/>
      <line x1="${frontX - 6}" y1="82" x2="${frontX + 13}" y2="96" stroke="#8ad4dc" stroke-width="1.05" stroke-dasharray="2.5 2" stroke-linecap="round" opacity="0.72"/>
      <circle cx="${frontX + 13.5}" cy="96.5" r="1.4" fill="#e5ba62"/>
    `
    : '';

  const spearMarkup = hasSpear
    ? `
      <line x1="${frontX - 10}" y1="70" x2="${frontX + 4}" y2="70" stroke="#e06c75" stroke-width="3.6" stroke-linecap="round" opacity="0.38"/>
      <line x1="${frontX - 8}" y1="70" x2="${frontX + 20}" y2="70" stroke="#f4ccd0" stroke-width="1.5" stroke-linecap="round"/>
      <polygon points="${frontX + 24},70 ${frontX + 15},66.5 ${frontX + 15},73.5" fill="#e06c75" stroke="#f7dce0" stroke-width="0.8"/>
    `
    : '';

  const microlensMarkup = hasMicrolens && form === 'sphere'
    ? `
      <path d="M51 56 L92 70 L51 84" fill="#e5ba62" fill-opacity="0.12" stroke="#f2dca2" stroke-width="0.95"/>
      <circle cx="93" cy="70" r="2.8" fill="#e5ba62" stroke="#e6f0ee" stroke-width="0.8"/>
    `
    : '';

  const nucleoidMarkup = `
    <path d="M56 68 C61 61, 74 62, 77 69 C80 76, 68 79, 62 75 C57 71, 65 65, 73 68" fill="none" stroke="#e5ba62" stroke-width="1.45" stroke-linecap="round" opacity="0.62"/>
  `;

  const thylakoidMarkup = hasThylakoids
    ? `
      <ellipse cx="64" cy="61" rx="9" ry="2.4" fill="#46c494" fill-opacity="0.45" stroke="#9be5d2" stroke-width="0.85"/>
      <ellipse cx="64" cy="65" rx="10" ry="2.4" fill="#2d9e74" fill-opacity="0.45" stroke="#8adcc4" stroke-width="0.85"/>
      <ellipse cx="76" cy="77" rx="9" ry="2.4" fill="#46c494" fill-opacity="0.42" stroke="#9be5d2" stroke-width="0.85"/>
    `
    : '';

  const carboxysomeMarkup = hasCarboxysomes
    ? `
      <polygon points="82,61 86,63.3 86,67.7 82,70 78,67.7 78,63.3" fill="#b394e6" fill-opacity="0.42" stroke="#e6f0ee" stroke-width="0.85"/>
      <polygon points="55,75 58.5,77 58.5,81 55,83 51.5,81 51.5,77" fill="#6ad4bc" fill-opacity="0.42" stroke="#e6f0ee" stroke-width="0.85"/>
    `
    : '';

  const gasMagMarkup = hasGasVesicles || hasMagnetosomes
    ? `
      ${hasGasVesicles ? `<path d="M54 58 L57 63 L54 68 L51 63 Z" fill="#dff2f0" fill-opacity="0.65" stroke="#a6dcd4" stroke-width="0.8"/>` : ''}
      ${hasMagnetosomes ? `
        <polygon points="60,72 62,74 60,76 58,74" fill="#8cb4df"/>
        <polygon points="65,72 67,74 65,76 63,74" fill="#b8d0ec"/>
        <polygon points="70,72 72,74 70,76 68,74" fill="#8cb4df"/>
        <polygon points="75,72 77,74 75,76 73,74" fill="#b8d0ec"/>
      ` : ''}
    `
    : '';

  let symbiontMarkup = '';
  const symPositions = [
    [77, 67],
    [60, 74],
    [71, 79],
  ];
  const clampedSym = Math.min(3, Math.max(0, Math.round(symCount)));
  for (let i = 0; i < clampedSym; i++) {
    const [sx, sy] = symPositions[i];
    symbiontMarkup += `
      <circle cx="${sx}" cy="${sy}" r="6.2" fill="#46c494" fill-opacity="0.16" stroke="#9be5d2" stroke-width="0.85" stroke-dasharray="2 1.8"/>
      <ellipse cx="${sx}" cy="${sy}" rx="4" ry="2.6" fill="#46c494" stroke="#d4f5ea" stroke-width="0.95"/>
    `;
  }

  const biolumMarkup = biolum > 0
    ? `<circle cx="70" cy="70" r="${biolum > 0.6 ? 50 : 40}" fill="url(#${uid}-bio)" opacity="${biolum > 0.6 ? 0.52 : 0.28}"/>`
    : '';

  const receptorMarkup = form !== 'tendril'
    ? `<path d="M${frontX - 3} 63 L${frontX + 1.5} 62 M${frontX - 1.5} 70 L${frontX + 2.5} 70 M${frontX - 3} 77 L${frontX + 1.5} 78" stroke="#72cfe3" stroke-width="1.25" stroke-linecap="round" opacity="0.78"/>`
    : '';

  const body = `
    <defs>
      <radialGradient id="${uid}-bg" cx="50%" cy="46%" r="54%">
        <stop offset="0%" stop-color="#0d1f2a" stop-opacity="0.96"/>
        <stop offset="72%" stop-color="#07121a" stop-opacity="0.98"/>
        <stop offset="100%" stop-color="#050c12" stop-opacity="1"/>
      </radialGradient>
      <radialGradient id="${uid}-fill" cx="42%" cy="36%" r="65%">
        <stop offset="0%" stop-color="${coreInner}" stop-opacity="0.90"/>
        <stop offset="100%" stop-color="${coreOuter}" stop-opacity="0.94"/>
      </radialGradient>
      <radialGradient id="${uid}-bio" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#6ad4bc" stop-opacity="0.46"/>
        <stop offset="60%" stop-color="#72cfe3" stop-opacity="0.14"/>
        <stop offset="100%" stop-color="#72cfe3" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <circle cx="70" cy="70" r="66" fill="url(#${uid}-bg)" stroke="rgba(214,236,232,0.18)" stroke-width="0.95"/>
    <circle cx="70" cy="70" r="54" fill="none" stroke="rgba(214,236,232,0.08)" stroke-width="0.75" stroke-dasharray="2 5"/>
    <path d="M70 8 V14 M70 126 V132 M8 70 H14 M126 70 H132" stroke="rgba(214,236,232,0.22)" stroke-width="0.85" stroke-linecap="square"/>
    ${biolumMarkup}
    ${hasCapsule ? capsuleShape : ''}
    ${baseFlagella}
    ${extraFlagMarkup}
    ${piliMarkup}
    ${bodyShape}
    ${innerRimShape}
    ${wallOverlay}
    ${nucleoidMarkup}
    ${thylakoidMarkup}
    ${carboxysomeMarkup}
    ${gasMagMarkup}
    ${symbiontMarkup}
    ${microlensMarkup}
    ${receptorMarkup}
    ${spearMarkup}
  `;

  return wrapSvg(body, size, '0 0 140 140', 'ui-glyph ui-glyph--portrait');
}
