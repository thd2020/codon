import {
  DISCOVERY_STAGES,
  EVOLUTION_NODE_LABELS,
  HONESTY_META,
  STAGE_LABELS,
  codonCipherFor,
  formatCodonRibbon,
  generateSpecimenPlateSvg,
} from './discovery.js';

// Codon Field Codex & Live Optical Scanner UI.
// Adapts seamlessly to Day / Dusk / Night CSS theme tokens, does zero per-frame work
// while the Codex drawer is closed, and dirty-checks reticle/Sensor+ DOM transforms.

const STYLE_ID = 'codon-discovery-ui-styles';
const RING_RADIUS = 27;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const TOAST_DURATION_MS = 4200;
const SIGHT_PING_DURATION_MS = 2300;

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtDist(d) {
  if (!Number.isFinite(d)) return '—';
  return d < 10 ? `${d.toFixed(1)} µm` : `${Math.round(d)} µm`;
}

function fmtSize(sz) {
  if (sz === null || sz === undefined || sz === '') return '';
  if (typeof sz === 'number') return `${sz} µm`;
  return String(sz);
}

function categoryLabel(cat) {
  if (cat === 'dew') return 'Dew World';
  if (cat === 'phenomenon') return 'Phenomenon';
  return 'Organism';
}

function injectStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = /* css */ `
/* Scoped theme tokens adapting automatically to Day, Dusk, and Night. */
:root {
  --cdx-surface: rgba(248, 246, 240, 0.96);
  --cdx-surface-2: rgba(238, 245, 243, 0.92);
  --cdx-card: rgba(255, 254, 250, 0.92);
  --cdx-card-hover: #ffffff;
  --cdx-backdrop: rgba(34, 48, 56, 0.28);
  --cdx-border: rgba(94, 58, 140, 0.14);
  --cdx-border-strong: rgba(42, 157, 132, 0.45);
  --cdx-ink: var(--ink, #2b2340);
  --cdx-ink-soft: var(--ink-soft, #4f4366);
  --cdx-plum: var(--plum, #5e3a8c);
  --cdx-mint: var(--mint, #2a9d84);
  --cdx-mint-deep: var(--mint-deep, #1d7a66);
  --cdx-mint-soft: rgba(42, 157, 132, 0.13);
  --cdx-plum-soft: rgba(94, 58, 140, 0.11);
  --cdx-shadow: 0 18px 46px rgba(31, 27, 46, 0.16), 0 2px 10px rgba(31, 27, 46, 0.08);
  --cdx-shadow-sm: 0 8px 24px rgba(31, 27, 46, 0.14);
  --cdx-reticle-bg: rgba(248, 246, 240, 0.86);
  --cdx-input-bg: rgba(255, 255, 255, 0.86);
}

html[data-theme="dusk"] {
  --cdx-surface: rgba(247, 238, 226, 0.96);
  --cdx-surface-2: rgba(239, 226, 214, 0.92);
  --cdx-card: rgba(252, 245, 237, 0.92);
  --cdx-card-hover: #fffaf4;
  --cdx-backdrop: rgba(40, 26, 44, 0.36);
  --cdx-border: rgba(114, 65, 118, 0.18);
  --cdx-reticle-bg: rgba(247, 238, 226, 0.88);
  --cdx-input-bg: rgba(255, 250, 244, 0.88);
}

html[data-theme="night"] {
  --cdx-surface: rgba(12, 25, 36, 0.96);
  --cdx-surface-2: rgba(18, 36, 49, 0.94);
  --cdx-card: rgba(21, 41, 56, 0.92);
  --cdx-card-hover: rgba(28, 54, 73, 0.98);
  --cdx-backdrop: rgba(4, 10, 16, 0.54);
  --cdx-border: rgba(120, 216, 206, 0.16);
  --cdx-border-strong: rgba(92, 225, 198, 0.55);
  --cdx-ink: #e8f5f2;
  --cdx-ink-soft: #9dc2c8;
  --cdx-plum: #bfa6f7;
  --cdx-mint: #52dec2;
  --cdx-mint-deep: #74ecd3;
  --cdx-mint-soft: rgba(82, 222, 194, 0.15);
  --cdx-plum-soft: rgba(191, 166, 247, 0.16);
  --cdx-shadow: 0 22px 54px rgba(2, 8, 14, 0.56), 0 2px 12px rgba(2, 8, 14, 0.35);
  --cdx-shadow-sm: 0 10px 28px rgba(2, 8, 14, 0.45);
  --cdx-reticle-bg: rgba(12, 26, 38, 0.86);
  --cdx-input-bg: rgba(16, 33, 46, 0.92);
}

/* ----------------------------------------------------- Overlay Layer (Reticle + Sensor+) */
.cdx-overlay {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 24;
  font-family: var(--font, "Avenir Next", "Helvetica Neue", Inter, sans-serif);
  color: var(--cdx-ink);
}

.cdx-reticle {
  position: fixed;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
  will-change: transform, opacity;
  opacity: 0;
  transition: opacity 0.16s ease-out;
}
.cdx-reticle.vis { opacity: 1; }

.cdx-reticle-core {
  position: absolute;
  left: -34px;
  top: -34px;
  width: 68px;
  height: 68px;
  pointer-events: auto;
  cursor: pointer;
  background: none;
  border: 0;
  padding: 0;
  outline: none;
}
.cdx-reticle-core svg {
  display: block;
  width: 68px;
  height: 68px;
  overflow: visible;
}
.cdx-reticle-brackets {
  stroke: var(--cdx-plum);
  stroke-width: 2;
  fill: none;
  stroke-linecap: round;
  transition: stroke 0.18s;
}
.cdx-reticle.scanning .cdx-reticle-brackets {
  stroke: var(--cdx-mint);
}
.cdx-reticle-track {
  fill: none;
  stroke: var(--cdx-plum-soft);
  stroke-width: 2.5;
}
.cdx-reticle-ring {
  fill: none;
  stroke: var(--cdx-mint);
  stroke-width: 3;
  stroke-linecap: round;
  transform: rotate(-90deg);
  transform-origin: 34px 34px;
}

.cdx-reticle-tag {
  position: absolute;
  left: 0;
  top: 40px;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 3px;
  padding: 6px 10px;
  border-radius: 10px;
  background: var(--cdx-reticle-bg);
  box-shadow: var(--cdx-shadow-sm);
  border: 1px solid var(--cdx-border);
  white-space: nowrap;
  pointer-events: none;
}
.cdx-reticle-title {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--cdx-ink);
  letter-spacing: 0.01em;
}
.cdx-reticle-title.cipher {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--cdx-plum);
  letter-spacing: 0.04em;
}
.cdx-reticle-meta {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 11px;
  color: var(--cdx-ink-soft);
  font-variant-numeric: tabular-nums;
}
.cdx-key-pill {
  display: inline-grid;
  place-items: center;
  min-width: 20px;
  height: 18px;
  padding: 0 6px;
  border-radius: 9px;
  background: var(--cdx-mint);
  color: #ffffff;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
}
html[data-theme="night"] .cdx-key-pill { color: #0b1c26; }

/* ----------------------------------------------------- Chemotactic Sensor+ Indicator */
.cdx-sensor {
  position: fixed;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
  opacity: 0;
  will-change: transform, opacity;
  transition: opacity 0.2s ease;
}
.cdx-sensor.vis { opacity: 1; }

.cdx-sensor-ring {
  position: absolute;
  left: -18px;
  top: -18px;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 2px solid var(--cdx-mint);
  box-shadow: 0 0 12px var(--cdx-mint-soft);
  transform-origin: center;
}
.cdx-sensor-arrow {
  position: absolute;
  left: -12px;
  top: -12px;
  width: 24px;
  height: 24px;
  display: grid;
  place-items: center;
  transform-origin: center;
}
.cdx-sensor-arrow svg {
  width: 22px;
  height: 22px;
  fill: var(--cdx-mint);
}
.cdx-sensor-label {
  position: absolute;
  left: 22px;
  top: -13px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 9px;
  border-radius: 999px;
  background: var(--cdx-reticle-bg);
  border: 1px solid var(--cdx-border-strong);
  font-size: 11px;
  font-weight: 600;
  color: var(--cdx-ink);
  white-space: nowrap;
  box-shadow: var(--cdx-shadow-sm);
  font-variant-numeric: tabular-nums;
}
.cdx-sensor.flip-x .cdx-sensor-label {
  left: auto;
  right: 22px;
}
.cdx-sensor-label .cdx-s-dist {
  color: var(--cdx-mint-deep);
  font-weight: 700;
}

.cdx-sensor-search {
  position: fixed;
  bottom: 60px;
  right: 18px;
  display: none;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--cdx-reticle-bg);
  border: 1px solid var(--cdx-border-strong);
  font-size: 11.5px;
  font-weight: 600;
  color: var(--cdx-ink);
  box-shadow: var(--cdx-shadow-sm);
}
.cdx-sensor-search.vis { display: inline-flex; }
.cdx-pulse-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--cdx-mint);
  animation: cdx-pulse 1.5s ease-in-out infinite;
}
@keyframes cdx-pulse {
  0%, 100% { transform: scale(0.85); opacity: 0.5; }
  50% { transform: scale(1.25); opacity: 1; }
}

/* ----------------------------------------------------- Top-Center Discovery Toast & Ping */
.cdx-toast-host {
  position: fixed;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 32;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  pointer-events: none;
  max-width: min(560px, calc(100vw - 28px));
  font-family: var(--font, "Avenir Next", "Helvetica Neue", Inter, sans-serif);
}

.cdx-toast {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 10px 14px 10px 10px;
  border-radius: 14px;
  background: var(--cdx-surface);
  border: 1px solid var(--cdx-border-strong);
  box-shadow: var(--cdx-shadow);
  color: var(--cdx-ink);
  pointer-events: auto;
  transform: translateY(-18px);
  opacity: 0;
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.26s ease;
}
.cdx-toast.show {
  transform: translateY(0);
  opacity: 1;
}

.cdx-toast-thumb {
  width: 76px;
  height: 54px;
  border-radius: 9px;
  overflow: hidden;
  flex: none;
  background: var(--cdx-surface-2);
  border: 1px solid var(--cdx-border);
}
.cdx-toast-thumb img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cdx-toast-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.cdx-toast-kicker {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--cdx-mint-deep);
}
.cdx-toast-kicker.seq { color: var(--cdx-plum); }
.cdx-toast-name {
  display: flex;
  align-items: baseline;
  gap: 7px;
  flex-wrap: wrap;
}
.cdx-toast-name strong {
  font-size: 15px;
  font-weight: 700;
  color: var(--cdx-ink);
}
.cdx-toast-name em {
  font-size: 12px;
  color: var(--cdx-ink-soft);
  font-style: italic;
}
.cdx-toast-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 2px;
  font-size: 11px;
}
.cdx-dna-pill {
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--cdx-mint);
  color: #fff;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
html[data-theme="night"] .cdx-dna-pill { color: #081822; }
.cdx-prog-pill {
  color: var(--cdx-ink-soft);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.cdx-toast-btn {
  margin-left: 4px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 11px;
  border-radius: 10px;
  border: 1px solid var(--cdx-border);
  background: var(--cdx-surface-2);
  color: var(--cdx-ink);
  font: 600 11.5px/1 var(--font, sans-serif);
  cursor: pointer;
  white-space: nowrap;
  flex: none;
  transition: border-color 0.15s, background 0.15s;
}
.cdx-toast-btn:hover {
  border-color: var(--cdx-border-strong);
  background: var(--cdx-card-hover);
}

.cdx-sight-ping {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--cdx-reticle-bg);
  border: 1px solid var(--cdx-border);
  box-shadow: var(--cdx-shadow-sm);
  color: var(--cdx-ink);
  font-size: 11.5px;
  font-weight: 600;
  opacity: 0;
  transform: translateY(-10px);
  transition: opacity 0.22s ease, transform 0.22s ease;
}
.cdx-sight-ping.show {
  opacity: 1;
  transform: translateY(0);
}
.cdx-sight-ping code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--cdx-plum);
  font-weight: 700;
}

/* ----------------------------------------------------- Corner Trigger Chip */
.cdx-corner-chip {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 26;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  border-radius: 999px;
  border: 1px solid var(--cdx-border);
  background: var(--cdx-reticle-bg);
  color: var(--cdx-ink);
  font: 600 12px/1 var(--font, sans-serif);
  box-shadow: var(--cdx-shadow-sm);
  cursor: pointer;
  pointer-events: auto;
  transition: transform 0.15s, border-color 0.15s, background 0.15s;
}
.cdx-corner-chip:hover {
  border-color: var(--cdx-border-strong);
  background: var(--cdx-surface);
  transform: translateY(-1px);
}
.cdx-corner-chip .cdx-chip-count {
  color: var(--cdx-mint-deep);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.cdx-corner-chip .cdx-chip-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--cdx-mint);
  display: none;
}
.cdx-corner-chip.has-new .cdx-chip-dot { display: inline-block; }

/* ----------------------------------------------------- Shared Badges */
.cdx-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  white-space: nowrap;
}
.cdx-badge.established { background: rgba(42, 157, 132, 0.15); color: #1a7a65; }
.cdx-badge.debated { background: rgba(176, 122, 26, 0.16); color: #8c5c0d; }
.cdx-badge.hypothesis { background: rgba(122, 82, 199, 0.15); color: #5b38a6; }
.cdx-badge.staging { background: rgba(194, 105, 43, 0.16); color: #9c4a15; }
.cdx-badge.invention { background: rgba(176, 58, 91, 0.15); color: #962747; }
.cdx-badge.road { background: rgba(143, 63, 123, 0.15); color: #752b63; }

html[data-theme="night"] .cdx-badge.established { background: rgba(82, 222, 194, 0.18); color: #77ecd6; }
html[data-theme="night"] .cdx-badge.debated { background: rgba(240, 188, 86, 0.2); color: #f6cd76; }
html[data-theme="night"] .cdx-badge.hypothesis { background: rgba(186, 154, 248, 0.2); color: #d1bcff; }
html[data-theme="night"] .cdx-badge.staging { background: rgba(242, 153, 94, 0.2); color: #f8b88a; }
html[data-theme="night"] .cdx-badge.invention { background: rgba(240, 118, 154, 0.2); color: #ff9db9; }
html[data-theme="night"] .cdx-badge.road { background: rgba(216, 136, 200, 0.2); color: #f0b5e5; }

/* ----------------------------------------------------- Field Codex Drawer Modal */
.cdx-drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: 75;
  display: none;
  place-items: center;
  padding: 20px;
  background: var(--cdx-backdrop);
  font-family: var(--font, "Avenir Next", "Helvetica Neue", Inter, sans-serif);
  color: var(--cdx-ink);
}
.cdx-drawer-backdrop.open { display: grid; }

.cdx-drawer {
  width: min(1140px, 100%);
  height: min(760px, calc(100vh - 40px));
  display: flex;
  flex-direction: column;
  border-radius: 18px;
  background: var(--cdx-surface);
  border: 1px solid var(--cdx-border);
  box-shadow: var(--cdx-shadow);
  overflow: hidden;
}

.cdx-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 15px 20px 13px;
  border-bottom: 1px solid var(--cdx-border);
  background: var(--cdx-surface-2);
}
.cdx-header-left {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}
.cdx-title-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.cdx-title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0.01em;
  color: var(--cdx-ink);
}
.cdx-subtitle {
  font-size: 12px;
  color: var(--cdx-ink-soft);
  font-variant-numeric: tabular-nums;
}
.cdx-progress-bar {
  width: 170px;
  height: 7px;
  border-radius: 999px;
  background: var(--cdx-plum-soft);
  overflow: hidden;
  display: flex;
}
.cdx-pb-seq { background: var(--cdx-plum); height: 100%; transition: width 0.25s; }
.cdx-pb-scan { background: var(--cdx-mint); height: 100%; transition: width 0.25s; }
.cdx-pb-sight { background: rgba(94, 58, 140, 0.32); height: 100%; transition: width 0.25s; }

.cdx-header-right {
  display: flex;
  align-items: center;
  gap: 10px;
}
.cdx-active-track-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 10px;
  border-radius: 999px;
  background: var(--cdx-mint-soft);
  border: 1px solid var(--cdx-border-strong);
  font-size: 11.5px;
  font-weight: 600;
  color: var(--cdx-ink);
}
.cdx-active-track-pill button {
  border: 0;
  background: none;
  color: var(--cdx-ink-soft);
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
  padding: 0 2px;
}
.cdx-close-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border-radius: 10px;
  border: 1px solid var(--cdx-border);
  background: var(--cdx-card);
  color: var(--cdx-ink);
  font: 600 12px/1 var(--font, sans-serif);
  cursor: pointer;
}
.cdx-close-btn:hover { border-color: var(--cdx-border-strong); }

/* Tabs & Filter Bar */
.cdx-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  padding: 10px 20px;
  border-bottom: 1px solid var(--cdx-border);
}
.cdx-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.cdx-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--cdx-ink-soft);
  font: 600 12.5px/1 var(--font, sans-serif);
  cursor: pointer;
  transition: background 0.15s, color 0.15s, border-color 0.15s;
}
.cdx-tab:hover {
  color: var(--cdx-ink);
  background: var(--cdx-plum-soft);
}
.cdx-tab.active {
  background: var(--cdx-plum);
  color: #ffffff;
}
html[data-theme="night"] .cdx-tab.active { color: #0e1726; }
.cdx-tab-cnt {
  font-size: 10.5px;
  opacity: 0.85;
  font-variant-numeric: tabular-nums;
}

.cdx-filters {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.cdx-search {
  width: 195px;
  padding: 6px 11px;
  border-radius: 999px;
  border: 1px solid var(--cdx-border);
  background: var(--cdx-input-bg);
  color: var(--cdx-ink);
  font: 500 12px/1.2 var(--font, sans-serif);
  outline: none;
}
.cdx-search:focus { border-color: var(--cdx-border-strong); }
.cdx-filter-pills {
  display: inline-flex;
  gap: 4px;
}
.cdx-fpill {
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid var(--cdx-border);
  background: transparent;
  color: var(--cdx-ink-soft);
  font: 600 11.5px/1 var(--font, sans-serif);
  cursor: pointer;
}
.cdx-fpill.active {
  background: var(--cdx-mint-soft);
  border-color: var(--cdx-border-strong);
  color: var(--cdx-mint-deep);
}

/* Main Split Workspace */
.cdx-main {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(300px, 0.95fr);
}
.cdx-main.full {
  grid-template-columns: 1fr;
}

.cdx-grid-pane {
  overflow-y: auto;
  padding: 16px 18px 22px;
  border-right: 1px solid var(--cdx-border);
}
.cdx-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(156px, 1fr));
  gap: 12px;
}
.cdx-empty {
  padding: 36px 20px;
  text-align: center;
  color: var(--cdx-ink-soft);
  font-size: 13px;
}

.cdx-card {
  position: relative;
  display: flex;
  flex-direction: column;
  text-align: left;
  padding: 0;
  border-radius: 12px;
  border: 1px solid var(--cdx-border);
  background: var(--cdx-card);
  color: var(--cdx-ink);
  overflow: hidden;
  cursor: pointer;
  transition: transform 0.14s, border-color 0.14s, background 0.14s;
}
.cdx-card:hover {
  transform: translateY(-2px);
  border-color: var(--cdx-border-strong);
  background: var(--cdx-card-hover);
}
.cdx-card.selected {
  border-color: var(--cdx-mint);
  box-shadow: 0 0 0 2px var(--cdx-mint-soft);
}
.cdx-card-plate {
  position: relative;
  width: 100%;
  aspect-ratio: 160 / 112;
  background: var(--cdx-surface-2);
  overflow: hidden;
}
.cdx-card-plate img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.cdx-card-stage {
  position: absolute;
  top: 6px;
  left: 6px;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  background: rgba(248, 246, 240, 0.88);
  color: #4f4366;
}
html[data-theme="night"] .cdx-card-stage {
  background: rgba(12, 25, 36, 0.84);
  color: #b7d7dc;
}
.cdx-card-stage.s2 { background: var(--cdx-mint); color: #ffffff; }
.cdx-card-stage.s3 { background: var(--cdx-plum); color: #ffffff; }
html[data-theme="night"] .cdx-card-stage.s2 { color: #081822; }
html[data-theme="night"] .cdx-card-stage.s3 { color: #0e1624; }

.cdx-card-tracked {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--cdx-mint);
  color: #ffffff;
  display: grid;
  place-items: center;
  font-size: 10px;
  font-weight: 800;
}

.cdx-card-info {
  padding: 8px 10px 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.cdx-card-name {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--cdx-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cdx-card-name.cipher {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--cdx-plum);
  font-size: 11.5px;
}
.cdx-card-sub {
  font-size: 11px;
  color: var(--cdx-ink-soft);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-style: italic;
}

/* Detail Inspector Panel */
.cdx-inspector {
  overflow-y: auto;
  padding: 18px 20px 24px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.cdx-plate-hero {
  position: relative;
  width: 100%;
  aspect-ratio: 160 / 112;
  max-height: 215px;
  border-radius: 13px;
  overflow: hidden;
  border: 1px solid var(--cdx-border);
  background: var(--cdx-surface-2);
}
.cdx-plate-hero img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.cdx-plate-caption {
  position: absolute;
  left: 8px;
  bottom: 8px;
  right: 8px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 4px 9px;
  border-radius: 8px;
  background: var(--cdx-reticle-bg);
  font-size: 10.5px;
  font-weight: 600;
  color: var(--cdx-ink-soft);
}

.cdx-insp-head {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.cdx-insp-title-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}
.cdx-insp-name {
  margin: 0;
  font-size: 19px;
  font-weight: 700;
  color: var(--cdx-ink);
}
.cdx-insp-size {
  font-size: 12px;
  font-weight: 700;
  color: var(--cdx-plum);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.cdx-insp-latin {
  font-size: 13px;
  font-style: italic;
  color: var(--cdx-ink-soft);
}
.cdx-codon-strip {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
  flex-wrap: wrap;
}
.cdx-codon-chip {
  padding: 2px 7px;
  border-radius: 6px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  font-weight: 700;
  background: var(--cdx-plum-soft);
  color: var(--cdx-plum);
}
.cdx-codon-chip.locked {
  opacity: 0.45;
}

.cdx-honesty-box {
  padding: 10px 12px;
  border-radius: 11px;
  background: var(--cdx-surface-2);
  border: 1px solid var(--cdx-border);
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.cdx-honesty-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
}
.cdx-date-stamp {
  font-size: 11px;
  font-weight: 600;
  color: var(--cdx-ink-soft);
}
.cdx-honesty-note {
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--cdx-ink-soft);
}

.cdx-stage-track {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}
.cdx-stage-step {
  padding: 7px 8px;
  border-radius: 9px;
  border: 1px solid var(--cdx-border);
  background: var(--cdx-card);
  text-align: center;
  font-size: 11px;
  font-weight: 700;
  color: var(--cdx-ink-soft);
  opacity: 0.55;
}
.cdx-stage-step.done {
  opacity: 1;
  border-color: var(--cdx-border-strong);
  background: var(--cdx-mint-soft);
  color: var(--cdx-mint-deep);
}

.cdx-activity {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.cdx-sec-label {
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--cdx-plum);
}
.cdx-act-row {
  display: grid;
  grid-template-columns: 44px 1fr 34px;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  color: var(--cdx-ink-soft);
  font-variant-numeric: tabular-nums;
}
.cdx-act-bar {
  height: 7px;
  border-radius: 999px;
  background: var(--cdx-plum-soft);
  overflow: hidden;
}
.cdx-act-fill-day {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #e7b547, #2a9d84);
}
.cdx-act-fill-night {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #6a58b8, #38cfc6);
}

.cdx-section {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.cdx-section p {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--cdx-ink);
}
.cdx-locked-note {
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--cdx-plum-soft);
  font-size: 12px;
  line-height: 1.45;
  color: var(--cdx-ink-soft);
}

.cdx-knowledge-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.cdx-node-chip {
  padding: 4px 9px;
  border-radius: 8px;
  border: 1px solid var(--cdx-border);
  background: var(--cdx-card);
  font-size: 11px;
  font-weight: 600;
  color: var(--cdx-ink);
}
.cdx-node-chip.unlocked {
  border-color: var(--cdx-border-strong);
  background: var(--cdx-mint-soft);
  color: var(--cdx-mint-deep);
}

.cdx-actions {
  margin-top: auto;
  padding-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.cdx-track-btn {
  width: 100%;
  padding: 10px 14px;
  border-radius: 11px;
  border: 1px solid var(--cdx-mint);
  background: var(--cdx-mint);
  color: #ffffff;
  font: 700 13px/1 var(--font, sans-serif);
  cursor: pointer;
  transition: opacity 0.15s, background 0.15s;
}
html[data-theme="night"] .cdx-track-btn { color: #081822; }
.cdx-track-btn.tracking {
  background: transparent;
  color: var(--cdx-mint-deep);
}
.cdx-track-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
  background: var(--cdx-surface-2);
  border-color: var(--cdx-border);
  color: var(--cdx-ink-soft);
}
.cdx-track-hint {
  font-size: 11px;
  color: var(--cdx-ink-soft);
  text-align: center;
}

/* ----------------------------------------------------- Where We Cheated Editorial View */
.cdx-cheated-pane {
  overflow-y: auto;
  padding: 20px 24px 28px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.cdx-cheated-intro {
  margin: 0;
  max-width: 780px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--cdx-ink-soft);
}
.cdx-cheated-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(380px, 1fr));
  gap: 14px;
}
.cdx-cheat-card {
  padding: 15px 16px;
  border-radius: 13px;
  background: var(--cdx-card);
  border: 1px solid var(--cdx-border);
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.cdx-cheat-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.cdx-cheat-head h3 {
  margin: 0;
  font-size: 14.5px;
  font-weight: 700;
  color: var(--cdx-ink);
}
.cdx-cheat-where {
  font-size: 11.5px;
  color: var(--cdx-plum);
  font-weight: 600;
}
.cdx-cheat-cols {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.cdx-cheat-box {
  padding: 9px 10px;
  border-radius: 9px;
  background: var(--cdx-surface-2);
  font-size: 12px;
  line-height: 1.48;
  color: var(--cdx-ink);
}
.cdx-cheat-box strong {
  display: block;
  margin-bottom: 3px;
  font-size: 10.5px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--cdx-ink-soft);
}
.cdx-cheat-honest {
  font-size: 12px;
  line-height: 1.48;
  color: var(--cdx-mint-deep);
  background: var(--cdx-mint-soft);
  padding: 8px 10px;
  border-radius: 9px;
}
.cdx-cheat-src {
  font-size: 11px;
  color: var(--cdx-ink-soft);
}

@media (max-width: 960px), (max-height: 620px) {
  .cdx-drawer-backdrop { padding: 10px; }
  .cdx-drawer { height: min(760px, calc(100vh - 20px)); }
  .cdx-header { padding: 10px 14px; gap: 10px; }
  .cdx-nav { padding: 8px 14px; gap: 8px; }
  .cdx-main {
    grid-template-columns: 1fr;
    grid-template-rows: auto auto;
    overflow-y: auto;
  }
  .cdx-grid-pane {
    border-right: 0;
    border-bottom: 1px solid var(--cdx-border);
    min-height: 120px;
    max-height: 210px;
    padding: 12px 14px;
  }
  .cdx-inspector {
    min-height: 0;
    overflow-y: visible;
    padding: 14px 16px 20px;
  }
  .cdx-plate-hero { max-height: 165px; }
  .cdx-cheated-grid { grid-template-columns: 1fr; }
  .cdx-cheat-cols { grid-template-columns: 1fr; }
}
`;
  document.head.appendChild(style);
}

export class DiscoveryUI {
  constructor(discovery, options = {}) {
    this.discovery = discovery;
    this.evolution = options.evolution || discovery?.evolution || null;
    this.audio = options.audio || null;
    this.onBeforeOpen = typeof options.onBeforeOpen === 'function' ? options.onBeforeOpen : null;
    this.onToggleOpen = typeof options.onToggleOpen === 'function' ? options.onToggleOpen : null;
    this.onScanRequest = typeof options.onScanRequest === 'function' ? options.onScanRequest : null;
    this.bindKeys = options.bindKeys !== false;
    this.showCornerChip = options.showCornerChip !== false;

    this._container = options.container || (typeof document !== 'undefined' ? document.body : null);
    this._open = false;
    this._activeTab = 'all'; // 'all' | 'organism' | 'dew' | 'phenomenon' | 'cheated'
    this._statusFilter = 'all'; // 'all' | 'discovered' | 'unscanned' | 'sequenced'
    this._searchQuery = '';
    this._selectedId = null;
    this._unreadCount = 0;

    // Reticle & Sensor+ dirty-check state (zero DOM writes when stationary/hidden)
    this._rVis = false;
    this._rx = -9999;
    this._ry = -9999;
    this._rKey = '';
    this._rDist = '';
    this._rProg = -1;
    this._rScanning = false;

    this._tVis = false;
    this._tx = -9999;
    this._ty = -9999;
    this._tAngle = -9999;
    this._tKey = '';
    this._tDist = '';
    this._tOffscreen = null;
    this._tFlip = false;
    this._tSearchVis = false;
    this._tSearchName = '';
    this._tLastPulse = -1;

    // Toast queue
    this._toastQueue = [];
    this._activeToast = null;
    this._toastTimer = null;
    this._toastExitTimer = null;
    this._sightPingTimer = null;

    this._unsubs = [];
    this._dom = {};

    if (this._container && typeof document !== 'undefined') {
      injectStyles();
      this._buildDom();
      this._bindEvents();
      this._refreshCornerChip();
    }
  }

  _buildDom() {
    // 1. Live world overlay: optical reticle + Sensor+ indicator
    const overlay = document.createElement('div');
    overlay.className = 'cdx-overlay';
    overlay.innerHTML = `
      <div class="cdx-reticle" aria-hidden="true">
        <button type="button" class="cdx-reticle-core" title="Scan specimen (V)">
          <svg viewBox="0 0 68 68">
            <path class="cdx-reticle-brackets" d="M12 22 V12 H22 M46 12 H56 V22 M12 46 V56 H22 M46 56 H56 V46"/>
            <circle class="cdx-reticle-track" cx="34" cy="34" r="${RING_RADIUS}"/>
            <circle class="cdx-reticle-ring" cx="34" cy="34" r="${RING_RADIUS}" stroke-dasharray="${RING_CIRCUMFERENCE.toFixed(2)}" stroke-dashoffset="${RING_CIRCUMFERENCE.toFixed(2)}"/>
          </svg>
        </button>
        <div class="cdx-reticle-tag">
          <div class="cdx-reticle-title"></div>
          <div class="cdx-reticle-meta">
            <span class="cdx-r-dist"></span>
            <span class="cdx-r-prompt"></span>
          </div>
        </div>
      </div>
      <div class="cdx-sensor" aria-hidden="true">
        <div class="cdx-sensor-ring"></div>
        <div class="cdx-sensor-arrow">
          <svg viewBox="0 0 24 24"><path d="M18 12 L7 5 L10 12 L7 19 Z"/></svg>
        </div>
        <div class="cdx-sensor-label">
          <span class="cdx-s-name"></span>
          <span class="cdx-s-dist"></span>
        </div>
      </div>
      <div class="cdx-sensor-search" aria-live="polite">
        <span class="cdx-pulse-dot"></span>
        <span class="cdx-ss-text"></span>
      </div>`;
    this._container.appendChild(overlay);

    // 2. Top-center Discovery Toast Host
    const toastHost = document.createElement('div');
    toastHost.className = 'cdx-toast-host';
    toastHost.setAttribute('aria-live', 'polite');
    toastHost.innerHTML = `<div class="cdx-sight-ping"></div>`;
    this._container.appendChild(toastHost);

    // 3. Corner Field Codex trigger chip
    const cornerChip = document.createElement('button');
    cornerChip.type = 'button';
    cornerChip.className = 'cdx-corner-chip';
    cornerChip.innerHTML = `
      <span class="cdx-chip-dot"></span>
      <span>Field Codex</span>
      <span class="cdx-chip-count">0 / 0</span>
      <span class="cdx-key-pill">J</span>`;
    if (!this.showCornerChip) cornerChip.style.display = 'none';
    this._container.appendChild(cornerChip);

    // 4. Interactive Field Codex Drawer
    const backdrop = document.createElement('div');
    backdrop.className = 'cdx-drawer-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', 'Field Codex');
    backdrop.innerHTML = `
      <div class="cdx-drawer">
        <div class="cdx-header">
          <div class="cdx-header-left">
            <div class="cdx-title-group">
              <h2 class="cdx-title">Field Codex</h2>
              <div class="cdx-subtitle"></div>
            </div>
            <div class="cdx-progress-bar" title="Codex completion">
              <div class="cdx-pb-seq"></div>
              <div class="cdx-pb-scan"></div>
              <div class="cdx-pb-sight"></div>
            </div>
          </div>
          <div class="cdx-header-right">
            <div class="cdx-active-track-pill" style="display:none">
              <span class="cdx-pulse-dot"></span>
              <span class="cdx-at-text"></span>
              <button type="button" class="cdx-at-clear" title="Stop tracking">&times;</button>
            </div>
            <button type="button" class="cdx-close-btn">Close <span class="cdx-key-pill">J</span></button>
          </div>
        </div>
        <div class="cdx-nav">
          <div class="cdx-tabs" role="tablist"></div>
          <div class="cdx-filters">
            <input type="search" class="cdx-search" placeholder="Search name, Latin, codon…" aria-label="Search codex" />
            <div class="cdx-filter-pills">
              <button type="button" class="cdx-fpill active" data-filter="all">All</button>
              <button type="button" class="cdx-fpill" data-filter="discovered">Discovered</button>
              <button type="button" class="cdx-fpill" data-filter="unscanned">Unscanned</button>
              <button type="button" class="cdx-fpill" data-filter="sequenced">Sequenced</button>
            </div>
          </div>
        </div>
        <div class="cdx-main">
          <div class="cdx-grid-pane"><div class="cdx-grid"></div></div>
          <div class="cdx-inspector"></div>
        </div>
        <div class="cdx-cheated-pane" style="display:none"></div>
      </div>`;
    this._container.appendChild(backdrop);

    this._dom = {
      overlay,
      reticle: overlay.querySelector('.cdx-reticle'),
      reticleCore: overlay.querySelector('.cdx-reticle-core'),
      reticleRing: overlay.querySelector('.cdx-reticle-ring'),
      reticleTitle: overlay.querySelector('.cdx-reticle-title'),
      reticleDist: overlay.querySelector('.cdx-r-dist'),
      reticlePrompt: overlay.querySelector('.cdx-r-prompt'),
      sensor: overlay.querySelector('.cdx-sensor'),
      sensorRing: overlay.querySelector('.cdx-sensor-ring'),
      sensorArrow: overlay.querySelector('.cdx-sensor-arrow'),
      sensorName: overlay.querySelector('.cdx-s-name'),
      sensorDist: overlay.querySelector('.cdx-s-dist'),
      sensorSearch: overlay.querySelector('.cdx-sensor-search'),
      sensorSearchText: overlay.querySelector('.cdx-ss-text'),
      toastHost,
      sightPing: toastHost.querySelector('.cdx-sight-ping'),
      cornerChip,
      chipCount: cornerChip.querySelector('.cdx-chip-count'),
      backdrop,
      drawer: backdrop.querySelector('.cdx-drawer'),
      subtitle: backdrop.querySelector('.cdx-subtitle'),
      pbSeq: backdrop.querySelector('.cdx-pb-seq'),
      pbScan: backdrop.querySelector('.cdx-pb-scan'),
      pbSight: backdrop.querySelector('.cdx-pb-sight'),
      activeTrackPill: backdrop.querySelector('.cdx-active-track-pill'),
      activeTrackText: backdrop.querySelector('.cdx-at-text'),
      activeTrackClear: backdrop.querySelector('.cdx-at-clear'),
      closeBtn: backdrop.querySelector('.cdx-close-btn'),
      tabs: backdrop.querySelector('.cdx-tabs'),
      filtersWrap: backdrop.querySelector('.cdx-filters'),
      searchInput: backdrop.querySelector('.cdx-search'),
      filterPills: Array.from(backdrop.querySelectorAll('.cdx-fpill')),
      mainSplit: backdrop.querySelector('.cdx-main'),
      grid: backdrop.querySelector('.cdx-grid'),
      inspector: backdrop.querySelector('.cdx-inspector'),
      cheatedPane: backdrop.querySelector('.cdx-cheated-pane'),
    };
  }

  _bindEvents() {
    // Clicking the in-world optical reticle triggers an optical scan lock without jittering OrbitControls.
    this._onReticlePointerDown = (e) => {
      e.stopPropagation();
    };
    this._onReticleClick = (e) => {
      e.stopPropagation();
      if (this.onScanRequest) this.onScanRequest(this.discovery?._lockedTarget?.catalogId || null);
      this.discovery?.triggerClickScan?.();
    };
    this._dom.reticleCore.addEventListener('pointerdown', this._onReticlePointerDown);
    this._dom.reticleCore.addEventListener('click', this._onReticleClick);

    this._onCornerClick = () => this.toggle();
    this._dom.cornerChip.addEventListener('click', this._onCornerClick);

    this._onCloseClick = () => this.close();
    this._dom.closeBtn.addEventListener('click', this._onCloseClick);

    this._onBackdropClick = (e) => {
      if (e.target === this._dom.backdrop) this.close();
    };
    this._dom.backdrop.addEventListener('click', this._onBackdropClick);

    this._onClearTrack = () => {
      this.discovery?.setTracked?.(null);
      if (this._open) this.renderDrawer();
    };
    this._dom.activeTrackClear.addEventListener('click', this._onClearTrack);

    this._onSearchInput = (e) => {
      this._searchQuery = e.target.value.trim().toLowerCase();
      if (this._open) this._renderGrid();
    };
    this._onSearchKeydown = (e) => {
      if (e.key === 'Escape') {
        if (this._searchQuery) {
          this._searchQuery = '';
          this._dom.searchInput.value = '';
          this._renderGrid();
        } else {
          this.close();
        }
      }
      e.stopPropagation();
    };
    this._dom.searchInput.addEventListener('input', this._onSearchInput);
    this._dom.searchInput.addEventListener('keydown', this._onSearchKeydown);

    this._onFilterClick = (e) => {
      const btn = e.currentTarget;
      this._statusFilter = btn.dataset.filter || 'all';
      for (const p of this._dom.filterPills) {
        p.classList.toggle('active', p === btn);
      }
      if (this._open) this._renderGrid();
    };
    for (const p of this._dom.filterPills) {
      p.addEventListener('click', this._onFilterClick);
    }

    // Keyboard toggle (J / K / Escape)
    this._onKeyDown = (e) => {
      if (!this.bindKeys) return;
      const tag = e.target?.tagName;
      const editing = tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable;
      if (editing) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.code === 'KeyJ' || e.code === 'KeyK') {
        e.preventDefault();
        this.toggle();
      } else if (e.code === 'Escape' && this._open) {
        e.preventDefault();
        e.stopPropagation();
        this.close();
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this._onKeyDown);
    }

    // Subscribe to DiscoverySystem events.
    if (this.discovery?.on) {
      this._unsubs.push(
        this.discovery.on('discover', (payload) => {
          this._unreadCount++;
          this._refreshCornerChip();
          this.audio?.playDiscover?.(Boolean(payload.isSequenced));
          this.showToast(payload);
          if (this._open) this.renderDrawer();
        }),
        this.discovery.on('photo', (payload) => {
          this.audio?.playDiscover?.(false);
          this.showToast(payload);
          if (this._open) this.renderDrawer();
        }),
        this.discovery.on('sight', (payload) => {
          this._refreshCornerChip();
          this._showSightPing(payload);
          if (this._open) this.renderDrawer();
        }),
        this.discovery.on('snapshot', (payload) => {
          // Hot-swap active toast thumbnail if a post-render WebGL capture just landed.
          if (this._activeToast && this._activeToast.catalogId === payload.catalogId && this._activeToast.imgEl) {
            this._activeToast.imgEl.src = payload.thumbnail;
          }
          if (this._open) this.renderDrawer();
        }),
        this.discovery.on('track', () => {
          if (this._open) this.renderDrawer();
        }),
        this.discovery.on('catalog', () => {
          this._refreshCornerChip();
          if (this._open) this.renderDrawer();
        }),
        this.discovery.on('reset', () => {
          this._unreadCount = 0;
          this._refreshCornerChip();
          if (this._open) this.renderDrawer();
        }),
      );
    }
  }

  setCornerChipVisible(visible) {
    this.showCornerChip = Boolean(visible);
    if (this._dom.cornerChip) {
      this._dom.cornerChip.style.display = this.showCornerChip ? '' : 'none';
    }
  }

  isOpen() {
    return this._open;
  }

  open(catalogId = null) {
    if (!this._dom.backdrop) return;
    this.onBeforeOpen?.(catalogId);
    if (catalogId) {
      const entry = this.discovery?.getEntry?.(catalogId);
      if (entry) {
        this._selectedId = catalogId;
        if (this._activeTab === 'cheated') this._activeTab = 'all';
      }
    }
    const wasOpen = this._open;
    this._open = true;
    this._unreadCount = 0;
    this._refreshCornerChip();
    this._dom.backdrop.classList.add('open');
    this.renderDrawer();
    if (!wasOpen) this.onToggleOpen?.(true);
  }

  close() {
    if (!this._open) return;
    this._open = false;
    if (this._dom.backdrop) this._dom.backdrop.classList.remove('open');
    this.onToggleOpen?.(false);
  }

  toggle() {
    if (this._open) this.close();
    else this.open();
  }

  _hideOverlay() {
    if (this._rVis) {
      this._rVis = false;
      this._rScanning = false;
      this._dom.reticle.classList.remove('vis', 'scanning');
    }
    if (this._tVis) {
      this._tVis = false;
      this._dom.sensor.classList.remove('vis');
    }
    if (this._tSearchVis) {
      this._tSearchVis = false;
      this._dom.sensorSearch.classList.remove('vis');
    }
  }

  // Per-frame live overlay updater (reticle + Sensor+ only; ZERO drawer work when closed!).
  update(state, { inspect = false, hidden = false } = {}) {
    if (!this._dom.reticle) return;
    if (hidden) {
      this._hideOverlay();
      return;
    }
    const s = state || this.discovery?._updateResult;
    if (!s) return;

    this._updateReticle(s.lockedTarget, Boolean(s.scanning), inspect);
    this._updateSensor(s.trackerState);
  }

  _updateReticle(lt, scanning, inspect) {
    const show = Boolean(
      !this._open
      && lt
      && lt.active
      && (!inspect || scanning || lt.progress > 0.01)
      && (lt.stage < DISCOVERY_STAGES.SCANNED || scanning || lt.progress > 0.01),
    );

    if (!show) {
      if (this._rVis) {
        this._rVis = false;
        this._dom.reticle.classList.remove('vis', 'scanning');
      }
      return;
    }

    if (!this._rVis) {
      this._rVis = true;
      this._dom.reticle.classList.add('vis');
    }

    if (this._rScanning !== scanning) {
      this._rScanning = scanning;
      this._dom.reticle.classList.toggle('scanning', scanning);
    }

    // Dirty-check position (> 0.5px threshold prevents compositor churn).
    if (Math.abs(lt.screenX - this._rx) > 0.5 || Math.abs(lt.screenY - this._ry) > 0.5) {
      this._rx = lt.screenX;
      this._ry = lt.screenY;
      this._dom.reticle.style.transform = `translate3d(${lt.screenX.toFixed(1)}px, ${lt.screenY.toFixed(1)}px, 0)`;
    }

    // Dirty-check progress ring stroke.
    const prog = lt.progress || 0;
    if (Math.abs(prog - this._rProg) > 0.005) {
      this._rProg = prog;
      const offset = RING_CIRCUMFERENCE * (1 - prog);
      this._dom.reticleRing.style.strokeDashoffset = offset.toFixed(2);
    }

    // Dirty-check label text only when target/stage/scanning changes.
    const key = `${lt.catalogId}|${lt.stage}|${scanning ? 1 : 0}`;
    if (key !== this._rKey) {
      this._rKey = key;
      const scanned = lt.stage >= DISCOVERY_STAGES.SCANNED;
      if (scanned) {
        this._dom.reticleTitle.textContent = lt.entry.name;
        this._dom.reticleTitle.classList.remove('cipher');
        this._dom.reticlePrompt.innerHTML = lt.stage >= DISCOVERY_STAGES.SEQUENCED
          ? `<span style="color:var(--cdx-plum);font-weight:700">Sequenced</span> · <span class="cdx-key-pill">V</span> Photo`
          : `<span style="color:var(--cdx-mint-deep);font-weight:700">Scanned</span> · <span class="cdx-key-pill">V</span> Photo`;
      } else {
        this._dom.reticleTitle.textContent = formatCodonRibbon(lt.catalogId, lt.stage);
        this._dom.reticleTitle.classList.add('cipher');
        this._dom.reticlePrompt.innerHTML = scanning
          ? `<span style="color:var(--cdx-mint-deep);font-weight:700">Scanning…</span>`
          : `<span class="cdx-key-pill">V</span> Scan`;
      }
    }

    const distText = fmtDist(lt.dist);
    if (distText !== this._rDist) {
      this._rDist = distText;
      this._dom.reticleDist.textContent = distText;
    }
  }

  _updateSensor(ts) {
    const active = Boolean(!this._open && ts && ts.active && ts.entry);
    if (!active) {
      if (this._tVis) {
        this._tVis = false;
        this._dom.sensor.classList.remove('vis');
      }
      if (this._tSearchVis) {
        this._tSearchVis = false;
        this._dom.sensorSearch.classList.remove('vis');
      }
      return;
    }

    const stage = this.discovery?._records?.get?.(ts.catalogId)?.stage ?? 0;
    const displayName = stage >= DISCOVERY_STAGES.SCANNED ? ts.entry.name : formatCodonRibbon(ts.catalogId, stage);

    if (!ts.found) {
      if (this._tVis) {
        this._tVis = false;
        this._dom.sensor.classList.remove('vis');
      }
      if (!this._tSearchVis || this._tSearchName !== displayName) {
        this._tSearchVis = true;
        this._tSearchName = displayName;
        this._dom.sensorSearchText.textContent = `Sensor+: Searching for ${displayName}`;
        this._dom.sensorSearch.classList.add('vis');
      }
      return;
    }

    if (this._tSearchVis) {
      this._tSearchVis = false;
      this._dom.sensorSearch.classList.remove('vis');
    }

    if (!this._tVis) {
      this._tVis = true;
      this._dom.sensor.classList.add('vis');
    }

    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
    const clampedX = Math.max(28, Math.min(Math.max(28, vw - 28), ts.screenX));
    const clampedY = Math.max(64, Math.min(Math.max(64, vh - 76), ts.screenY));

    if (Math.abs(clampedX - this._tx) > 0.5 || Math.abs(clampedY - this._ty) > 0.5) {
      this._tx = clampedX;
      this._ty = clampedY;
      this._dom.sensor.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0)`;

      const flip = clampedX > Math.max(210, vw - 270);
      if (flip !== this._tFlip) {
        this._tFlip = flip;
        this._dom.sensor.classList.toggle('flip-x', flip);
      }
    }

    if (this._tOffscreen !== ts.offscreen) {
      this._tOffscreen = ts.offscreen;
      this._dom.sensorArrow.style.display = ts.offscreen ? 'grid' : 'none';
    }

    if (ts.offscreen && Math.abs(ts.offscreenAngle - this._tAngle) > 0.02) {
      this._tAngle = ts.offscreenAngle;
      this._dom.sensorArrow.style.transform = `rotate(${ts.offscreenAngle.toFixed(2)}rad)`;
    }

    // Pulse scale updates smoothly at ~3% quantized steps.
    const pulseQ = Math.round(ts.pulse * 32) / 32;
    if (pulseQ !== this._tLastPulse) {
      this._tLastPulse = pulseQ;
      const sc = (0.78 + pulseQ * 0.44).toFixed(3);
      const op = (0.28 + (1 - pulseQ) * 0.65).toFixed(2);
      this._dom.sensorRing.style.transform = `scale(${sc})`;
      this._dom.sensorRing.style.opacity = op;
    }

    if (displayName !== this._tKey) {
      this._tKey = displayName;
      this._dom.sensorName.textContent = displayName;
    }

    const distStr = fmtDist(ts.dist);
    if (distStr !== this._tDist) {
      this._tDist = distStr;
      this._dom.sensorDist.textContent = distStr;
    }
  }

  _showSightPing(payload) {
    if (!this._dom.sightPing || this._activeToast) return;
    const ribbon = formatCodonRibbon(payload.entry.id, DISCOVERY_STAGES.SIGHTED);
    this._dom.sightPing.innerHTML = `
      <span class="cdx-pulse-dot"></span>
      <span>Sighted <code>${esc(ribbon)}</code> · Hold</span>
      <span class="cdx-key-pill">V</span>
      <span>to scan</span>`;
    this._dom.sightPing.classList.add('show');
    if (this._sightPingTimer) clearTimeout(this._sightPingTimer);
    this._sightPingTimer = setTimeout(() => {
      this._dom.sightPing?.classList.remove('show');
      this._sightPingTimer = null;
    }, SIGHT_PING_DURATION_MS);
  }

  showToast(payload) {
    if (!this._dom.toastHost || !payload?.entry) return;
    this._toastQueue.push(payload);
    if (!this._activeToast) this._drainToastQueue();
  }

  _drainToastQueue() {
    if (!this._dom.toastHost || this._toastQueue.length === 0) {
      this._activeToast = null;
      return;
    }

    const payload = this._toastQueue.shift();
    const { entry, dnaAwarded = 0, stats, type, thumbnail, knowledgeUnlocks = [] } = payload;
    const honesty = HONESTY_META[entry.honesty] || HONESTY_META.Established;

    let kicker = 'SPECIMEN CATALOGUED';
    let kickerCls = '';
    if (type === 'sequenced') {
      kicker = 'GENOME SEQUENCED';
      kickerCls = 'seq';
    } else if (type === 'photo') {
      kicker = 'PLATE UPDATED';
    }

    // Hide whisper sight ping while full banner is showing.
    this._dom.sightPing?.classList.remove('show');

    const el = document.createElement('div');
    el.className = 'cdx-toast';
    const thumbSrc = thumbnail || this.discovery?.getEntry?.(entry.id)?.thumbnail || '';
    const knowledgeText = knowledgeUnlocks.length > 0
      ? `· Unlocks −25% on ${this._nodeLabel(knowledgeUnlocks[0])}`
      : '';

    el.innerHTML = `
      <div class="cdx-toast-thumb"><img alt="${esc(entry.name)}" src="${esc(thumbSrc)}" /></div>
      <div class="cdx-toast-body">
        <div class="cdx-toast-kicker ${kickerCls}">${kicker}</div>
        <div class="cdx-toast-name">
          <strong>${esc(entry.name)}</strong>
          ${entry.latin ? `<em>${esc(entry.latin)}</em>` : ''}
        </div>
        <div class="cdx-toast-meta">
          <span class="cdx-badge ${honesty.tone}">${esc(honesty.short)}</span>
          ${dnaAwarded > 0 ? `<span class="cdx-dna-pill">+${dnaAwarded} DNA</span>` : ''}
          ${stats ? `<span class="cdx-prog-pill">${stats.scanned} / ${stats.total} Catalogued${knowledgeText ? ` ${esc(knowledgeText)}` : ''}</span>` : ''}
        </div>
      </div>
      <button type="button" class="cdx-toast-btn"><span class="cdx-key-pill">J</span> Codex</button>`;

    const imgEl = el.querySelector('img');
    const openBtn = el.querySelector('.cdx-toast-btn');
    openBtn.addEventListener('click', () => this.open(entry.id));

    this._dom.toastHost.insertBefore(el, this._dom.sightPing);
    this._activeToast = { el, imgEl, catalogId: entry.id };

    // Trigger transition on next frame.
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => el.classList.add('show'));
    } else {
      el.classList.add('show');
    }

    const duration = type === 'photo' ? 2400 : TOAST_DURATION_MS;
    this._toastTimer = setTimeout(() => {
      el.classList.remove('show');
      this._toastExitTimer = setTimeout(() => {
        el.remove();
        this._toastExitTimer = null;
        this._drainToastQueue();
      }, 280);
    }, duration);
  }

  _refreshCornerChip() {
    if (!this._dom.cornerChip || !this.discovery) return;
    const stats = this.discovery.getStats();
    this._dom.chipCount.textContent = `${stats.scanned} / ${stats.total}`;
    this._dom.cornerChip.classList.toggle('has-new', this._unreadCount > 0);
  }

  _nodeLabel(nodeId) {
    const evoNode = this.evolution?.getNode?.(nodeId) || this.evolution?.nodes?.get?.(nodeId);
    if (evoNode?.name) return evoNode.name;
    return EVOLUTION_NODE_LABELS[nodeId] || String(nodeId).replace(/_/g, ' ');
  }

  renderDrawer() {
    if (!this._open || !this.discovery) return;
    const stats = this.discovery.getStats();

    // Header progress & Sensor+ active pill
    this._dom.subtitle.textContent = `${stats.discovered} Discovered · ${stats.scanned} / ${stats.total} Scanned · ${stats.sequenced} Sequenced`;
    const total = Math.max(1, stats.total);
    const seqPct = (stats.sequenced / total) * 100;
    const scanOnlyPct = (Math.max(0, stats.scanned - stats.sequenced) / total) * 100;
    const sightOnlyPct = (stats.sighted / total) * 100;
    this._dom.pbSeq.style.width = `${seqPct.toFixed(1)}%`;
    this._dom.pbScan.style.width = `${scanOnlyPct.toFixed(1)}%`;
    this._dom.pbSight.style.width = `${sightOnlyPct.toFixed(1)}%`;

    const tracked = this.discovery.getTracked();
    if (tracked) {
      const tStage = tracked.record?.stage ?? 0;
      const tName = tStage >= DISCOVERY_STAGES.SCANNED ? tracked.entry.name : formatCodonRibbon(tracked.catalogId, tStage);
      this._dom.activeTrackText.textContent = `Sensor+: ${tName}`;
      this._dom.activeTrackPill.style.display = 'inline-flex';
    } else {
      this._dom.activeTrackPill.style.display = 'none';
    }

    // Tabs
    const cheatedCount = this.discovery.getWhereWeCheated().length;
    const tabs = [
      { id: 'all', label: 'All', count: `${stats.scanned}/${stats.total}` },
      { id: 'organism', label: 'Organisms', count: `${stats.byCategory.organism.scanned}/${stats.byCategory.organism.total}` },
      { id: 'dew', label: 'Dew World', count: `${stats.byCategory.dew.scanned}/${stats.byCategory.dew.total}` },
      { id: 'phenomenon', label: 'Phenomena', count: `${stats.byCategory.phenomenon.scanned}/${stats.byCategory.phenomenon.total}` },
      { id: 'cheated', label: 'Where We Cheated', count: `${cheatedCount}` },
    ];

    this._dom.tabs.innerHTML = tabs
      .map(
        (t) => `<button type="button" class="cdx-tab ${this._activeTab === t.id ? 'active' : ''}" data-tab="${t.id}" role="tab" aria-selected="${this._activeTab === t.id}">
          <span>${esc(t.label)}</span>
          <span class="cdx-tab-cnt">${esc(t.count)}</span>
        </button>`,
      )
      .join('');

    for (const btn of this._dom.tabs.querySelectorAll('.cdx-tab')) {
      btn.addEventListener('click', () => {
        this._activeTab = btn.dataset.tab;
        this.renderDrawer();
      });
    }

    const isCheated = this._activeTab === 'cheated';
    this._dom.filtersWrap.style.display = isCheated ? 'none' : 'flex';
    this._dom.mainSplit.style.display = isCheated ? 'none' : 'grid';
    this._dom.cheatedPane.style.display = isCheated ? 'flex' : 'none';

    if (isCheated) {
      this._renderWhereWeCheated();
    } else {
      this._renderGrid();
    }
  }

  _getFilteredEntries() {
    const list = this.discovery.getEntries(this._activeTab === 'all' ? null : this._activeTab);
    return list.filter((entry) => {
      if (this._statusFilter === 'discovered' && entry.stage < DISCOVERY_STAGES.SIGHTED) return false;
      if (this._statusFilter === 'unscanned' && entry.stage >= DISCOVERY_STAGES.SCANNED) return false;
      if (this._statusFilter === 'sequenced' && entry.stage < DISCOVERY_STAGES.SEQUENCED) return false;

      if (this._searchQuery) {
        const q = this._searchQuery;
        const searchable = entry.stage >= DISCOVERY_STAGES.SCANNED
          ? `${entry.name} ${entry.latin} ${entry.role} ${entry.summary} ${entry.ecology} ${entry.codonCipher}`.toLowerCase()
          : `${entry.codonCipher} ${categoryLabel(entry.category)}`.toLowerCase();
        if (!searchable.includes(q)) return false;
      }
      return true;
    });
  }

  _renderGrid() {
    const entries = this._getFilteredEntries();
    if (entries.length === 0) {
      this._dom.grid.innerHTML = `<div class="cdx-empty">No entries match this filter yet. Swim through the drop and hold <strong>V</strong> to scan specimens.</div>`;
      this._renderInspector(null);
      return;
    }

    // Keep current selection if visible, else select first visible entry.
    let selected = entries.find((e) => e.id === this._selectedId) || entries[0];
    this._selectedId = selected.id;

    this._dom.grid.innerHTML = entries
      .map((entry) => {
        const scanned = entry.stage >= DISCOVERY_STAGES.SCANNED;
        const sighted = entry.stage === DISCOVERY_STAGES.SIGHTED;
        const stageText = STAGE_LABELS[entry.stage] || 'Undiscovered';
        const title = scanned ? entry.name : entry.codonCipher;
        const sub = scanned ? (entry.latin || categoryLabel(entry.category)) : sighted ? `${categoryLabel(entry.category)} · Unscanned` : `${categoryLabel(entry.category)} · Unknown`;

        return `<button type="button" class="cdx-card ${entry.id === selected.id ? 'selected' : ''}" data-id="${esc(entry.id)}">
          <div class="cdx-card-plate">
            <img alt="${esc(title)}" src="${esc(entry.thumbnail)}" />
            <span class="cdx-card-stage s${entry.stage}">${esc(stageText)}</span>
            ${entry.tracked ? '<span class="cdx-card-tracked" title="Tracked with Sensor+">◎</span>' : ''}
          </div>
          <div class="cdx-card-info">
            <div class="cdx-card-name ${scanned ? '' : 'cipher'}">${esc(title)}</div>
            <div class="cdx-card-sub">${esc(sub)}</div>
          </div>
        </button>`;
      })
      .join('');

    for (const card of this._dom.grid.querySelectorAll('.cdx-card')) {
      card.addEventListener('click', () => {
        this._selectedId = card.dataset.id;
        for (const c of this._dom.grid.querySelectorAll('.cdx-card')) {
          c.classList.toggle('selected', c === card);
        }
        const picked = this.discovery.getEntry(this._selectedId);
        this._renderInspector(picked);
      });
    }

    this._renderInspector(selected);
  }

  _renderInspector(entry) {
    if (!entry) {
      this._dom.inspector.innerHTML = `<div class="cdx-empty">Select a plate to inspect its field record.</div>`;
      return;
    }

    const stage = entry.stage;
    const scanned = stage >= DISCOVERY_STAGES.SCANNED;
    const sequenced = stage >= DISCOVERY_STAGES.SEQUENCED;
    const sighted = stage >= DISCOVERY_STAGES.SIGHTED;
    const honesty = HONESTY_META[entry.honesty] || HONESTY_META.Established;
    const codons = codonCipherFor(entry.id);

    const captionLeft = entry.hasLivePhoto
      ? 'Live Optical Capture'
      : scanned
        ? 'Microscopy Specimen Plate'
        : sighted
          ? 'Darkfield Silhouette'
          : 'Unresolved Signal';
    const captionRight = entry.record.firstSeenPhase
      ? `First seen: ${entry.record.firstSeenPhase} · ${entry.record.encounters}×`
      : entry.record.encounters > 0
        ? `${entry.record.encounters} encounter${entry.record.encounters === 1 ? '' : 's'}`
        : categoryLabel(entry.category);

    const plateSvgFallback = !entry.hasLivePhoto
      ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(generateSpecimenPlateSvg(entry, stage))}`
      : entry.thumbnail;

    const activityHtml = scanned && (entry.dayActivity !== null || entry.nightActivity !== null)
      ? `<div class="cdx-activity">
          <div class="cdx-sec-label">Diurnal Rhythm</div>
          <div class="cdx-act-row">
            <span>Day</span>
            <div class="cdx-act-bar"><div class="cdx-act-fill-day" style="width:${Math.round((entry.dayActivity ?? 0.5) * 100)}%"></div></div>
            <span>${Math.round((entry.dayActivity ?? 0.5) * 100)}%</span>
          </div>
          <div class="cdx-act-row">
            <span>Night</span>
            <div class="cdx-act-bar"><div class="cdx-act-fill-night" style="width:${Math.round((entry.nightActivity ?? 0.5) * 100)}%"></div></div>
            <span>${Math.round((entry.nightActivity ?? 0.5) * 100)}%</span>
          </div>
        </div>`
      : '';

    const knowledgeHtml = entry.knowledgeUnlocks.length > 0
      ? `<div class="cdx-section">
          <div class="cdx-sec-label">Knowledge Gate Discounts</div>
          <div class="cdx-knowledge-list">
            ${entry.knowledgeUnlocks
              .map((nid) => `<span class="cdx-node-chip ${scanned ? 'unlocked' : ''}">${esc(this._nodeLabel(nid))}${scanned ? ' · −25% DNA' : ''}</span>`)
              .join('')}
          </div>
        </div>`
      : '';

    const nextHint = !sighted
      ? 'Spot this specimen inside the drop to unlock its silhouette and Sensor+ tracking.'
      : !scanned
        ? 'Center it in view and hold V (or click the optical reticle) to capture a live scan and earn DNA.'
        : !sequenced
          ? entry.category === 'organism'
            ? 'Engulf, dissect, or lyse this species to sequence its full ecological & gene-transfer record (+30 DNA).'
            : entry.category === 'dew'
              ? 'Shelter beside, grapple onto, or forage near this structure to sequence its full field notes (+30 DNA).'
              : 'Experience this phenomenon directly in the drop to complete its sequence (+30 DNA).'
          : '';

    const canTrack = sighted && entry.category !== 'phenomenon';
    const trackLabel = entry.tracked ? 'Stop Sensor+ Tracking' : 'Track with Sensor+';
    const trackDisabledReason = entry.category === 'phenomenon'
      ? 'World phenomena occur across the drop rather than at a single pinned object.'
      : !sighted
        ? 'Sight this specimen in the drop to enable Sensor+ tracking.'
        : '';

    this._dom.inspector.innerHTML = `
      <div class="cdx-plate-hero">
        <img alt="${esc(scanned ? entry.name : 'Undiscovered specimen')}" src="${esc(plateSvgFallback)}" />
        <div class="cdx-plate-caption">
          <span>${esc(captionLeft)}</span>
          <span>${esc(captionRight)}</span>
        </div>
      </div>

      <div class="cdx-insp-head">
        <div class="cdx-insp-title-row">
          <h3 class="cdx-insp-name">${esc(scanned ? entry.name : sighted ? 'Sighted Specimen' : 'Undiscovered Entry')}</h3>
          ${fmtSize(entry.sizeUm) && sighted ? `<span class="cdx-insp-size">${esc(fmtSize(entry.sizeUm))}</span>` : ''}
        </div>
        <div class="cdx-insp-latin">${esc(scanned ? (entry.latin || categoryLabel(entry.category)) : `${categoryLabel(entry.category)} · ${STAGE_LABELS[stage]}`)}</div>
        <div class="cdx-codon-strip">
          <span class="cdx-codon-chip">${esc(codons[0])}</span>
          <span class="cdx-codon-chip ${stage >= 1 ? '' : 'locked'}">${stage >= 1 ? esc(codons[1]) : '···'}</span>
          <span class="cdx-codon-chip ${stage >= 2 ? '' : 'locked'}">${stage >= 2 ? esc(codons[2]) : '···'}</span>
          ${scanned && entry.role ? `<span class="cdx-badge established">${esc(entry.role)}</span>` : ''}
          ${scanned && ((typeof entry.threat === 'number' && entry.threat > 0) || (typeof entry.threat === 'string' && entry.threat.trim() && entry.threat.trim().toLowerCase() !== 'none')) ? `<span class="cdx-badge staging">${esc(typeof entry.threat === 'number' ? `Threat ${entry.threat}` : entry.threat)}</span>` : ''}
        </div>
      </div>

      <div class="cdx-stage-track">
        <div class="cdx-stage-step ${stage >= 1 ? 'done' : ''}">1 · Sighted</div>
        <div class="cdx-stage-step ${stage >= 2 ? 'done' : ''}">2 · Scanned</div>
        <div class="cdx-stage-step ${stage >= 3 ? 'done' : ''}">3 · Sequenced</div>
      </div>

      ${scanned ? `
      <div class="cdx-honesty-box">
        <div class="cdx-honesty-top">
          <span class="cdx-badge ${honesty.tone}">${esc(honesty.label)}</span>
          <span class="cdx-date-stamp">${esc(entry.dateStamp)}</span>
        </div>
        <div class="cdx-honesty-note">${esc(honesty.note)}</div>
      </div>` : ''}

      ${activityHtml}

      ${scanned && entry.summary ? `
      <div class="cdx-section">
        <div class="cdx-sec-label">Observation</div>
        <p>${esc(entry.summary)}</p>
      </div>` : ''}

      ${scanned && entry.gameplayTip ? `
      <div class="cdx-section">
        <div class="cdx-sec-label">Field Tip</div>
        <p>${esc(entry.gameplayTip)}</p>
      </div>` : ''}

      ${sequenced && entry.ecology ? `
      <div class="cdx-section">
        <div class="cdx-sec-label">Ecology &amp; Gene Transfer</div>
        <p>${esc(entry.ecology)}</p>
      </div>` : scanned && entry.ecology ? `
      <div class="cdx-locked-note">
        <strong>Ecology &amp; Gene Transfer locked</strong> — ${esc(nextHint)}
      </div>` : ''}

      ${!scanned ? `<div class="cdx-locked-note">${esc(nextHint)}</div>` : ''}

      ${knowledgeHtml}

      <div class="cdx-actions">
        <button type="button" class="cdx-track-btn ${entry.tracked ? 'tracking' : ''}" ${canTrack ? '' : 'disabled'}>
          ${esc(trackLabel)}
        </button>
        ${trackDisabledReason ? `<div class="cdx-track-hint">${esc(trackDisabledReason)}</div>` : ''}
      </div>`;

    const trackBtn = this._dom.inspector.querySelector('.cdx-track-btn');
    if (trackBtn && canTrack) {
      trackBtn.addEventListener('click', () => {
        if (entry.tracked) this.discovery.setTracked(null);
        else this.discovery.setTracked(entry.id);
        this.renderDrawer();
      });
    }
  }

  _renderWhereWeCheated() {
    const items = this.discovery.getWhereWeCheated();
    this._dom.cheatedPane.innerHTML = `
      <p class="cdx-cheated-intro">
        Every organism, structure, and evolution node in Codon carries an Honesty Badge. This ledger gathers every place we compressed time, scaled predators into one microscope frame, or took an evolutionary road not seen in real <em>E. coli</em>.
      </p>
      <div class="cdx-cheated-grid">
        ${items
          .map((item) => {
            const meta = HONESTY_META[item.badge] || HONESTY_META['Codon staging'];
            return `<article class="cdx-cheat-card">
              <div class="cdx-cheat-head">
                <h3>${esc(item.title)}</h3>
                <span class="cdx-badge ${meta.tone}">${esc(meta.short)} · ${esc(item.code)}</span>
              </div>
              <div class="cdx-cheat-where">${esc(item.whereInGame)}</div>
              <div class="cdx-cheat-cols">
                <div class="cdx-cheat-box">
                  <strong>In Codon</strong>
                  ${esc(item.whatWeDid)}
                </div>
                <div class="cdx-cheat-box">
                  <strong>In Real Biology</strong>
                  ${esc(item.realBiology)}
                </div>
              </div>
              ${item.honestAlternative ? `<div class="cdx-cheat-honest">${esc(item.honestAlternative)}</div>` : ''}
              ${item.sourceLabel ? `<div class="cdx-cheat-src">Reference: ${esc(item.sourceLabel)}</div>` : ''}
            </article>`;
          })
          .join('')}
      </div>`;
  }

  dispose() {
    if (this._toastTimer) clearTimeout(this._toastTimer);
    if (this._toastExitTimer) clearTimeout(this._toastExitTimer);
    if (this._sightPingTimer) clearTimeout(this._sightPingTimer);
    for (const unsub of this._unsubs) {
      try { unsub(); } catch {}
    }
    this._unsubs.length = 0;

    if (typeof window !== 'undefined' && this._onKeyDown) {
      window.removeEventListener('keydown', this._onKeyDown);
    }
    this._dom.reticleCore?.removeEventListener('pointerdown', this._onReticlePointerDown);
    this._dom.reticleCore?.removeEventListener('click', this._onReticleClick);
    this._dom.cornerChip?.removeEventListener('click', this._onCornerClick);
    this._dom.closeBtn?.removeEventListener('click', this._onCloseClick);
    this._dom.backdrop?.removeEventListener('click', this._onBackdropClick);
    this._dom.activeTrackClear?.removeEventListener('click', this._onClearTrack);
    this._dom.searchInput?.removeEventListener('input', this._onSearchInput);
    this._dom.searchInput?.removeEventListener('keydown', this._onSearchKeydown);
    if (this._dom.filterPills) {
      for (const p of this._dom.filterPills) p.removeEventListener('click', this._onFilterClick);
    }

    this._dom.overlay?.remove();
    this._dom.toastHost?.remove();
    this._dom.cornerChip?.remove();
    this._dom.backdrop?.remove();
    this._dom = {};
  }
}

export default DiscoveryUI;
