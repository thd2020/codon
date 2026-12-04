// Diegetic microscopy-inspired interactive UI for Codon's Evolution Trees & Genome Wheel.
// Pure DOM + crisp inline SVG (zero external libraries, zero heavy blur filters, zero per-frame work when closed).
// Adapts automatically to :root and [data-theme="day"|"dusk"|"night"] CSS variables.

import {
  SUBDOMAINS,
  SUBDOMAIN_MAP,
  EVOLUTION_NODES,
  EVOLUTION_NODE_MAP,
  FORMS,
  HONESTY_BADGES,
} from './evolution.js';

const STYLE_ID = 'codon-evo-styles';

// Coordinates on a 900x520 SVG canvas for the 4-tier x 3-col Subdomain Tree layout.
const TREE_W = 900;
const TREE_H = 520;
const COL_PCT = [17.5, 50, 82.5];
const TIER_PCT = [13.5, 38, 62.5, 86.5];
const CARD_HALF_H_SVG = 44;

// Coordinates on a 640x580 SVG canvas for the radial Codon Wheel overview.
const WHEEL_W = 640;
const WHEEL_H = 580;
const WHEEL_CX = 320;
const WHEEL_CY = 292;
const WHEEL_RADII = [118, 166, 214, 256];

function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function pct(val) {
  return `${Math.round(val * 100)}%`;
}

function mulLabel(val) {
  return `${val.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')}×`;
}

function subdomainGlyph(id) {
  switch (id) {
    case 'movement':
      return '<path d="M3 10c2-3 4 3 6 0s4 3 6 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="15.5" cy="10" r="2.2" fill="currentColor"/>';
    case 'membrane':
      return '<ellipse cx="10" cy="10" rx="6.5" ry="4.5" fill="none" stroke="currentColor" stroke-width="1.8"/><ellipse cx="10" cy="10" rx="3.4" ry="2.2" fill="none" stroke="currentColor" stroke-width="1.1" opacity="0.6"/>';
    case 'organelles':
      return '<circle cx="10" cy="10" r="5.5" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="10" cy="10" r="2" fill="currentColor"/><path d="M10 2.5v2.2M10 15.3v2.2M2.5 10h2.2M15.3 10h2.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>';
    case 'weapons':
      return '<path d="M4 15.5L15.5 4M11 4h4.5v4.5M6.5 10.5l3 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';
    case 'senses':
      return '<circle cx="10" cy="10" r="2.1" fill="currentColor"/><path d="M6.2 6.8a5.2 5.2 0 0 0 0 6.4M13.8 6.8a5.2 5.2 0 0 1 0 6.4M3.5 4.5a8.6 8.6 0 0 0 0 11M16.5 4.5a8.6 8.6 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>';
    case 'defence':
      return '<path d="M10 3l5.5 2.4v4.4c0 3.6-2.3 6.2-5.5 7.4-3.2-1.2-5.5-3.8-5.5-7.4V5.4L10 3z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="10" cy="9.8" r="2" fill="currentColor"/>';
    default:
      return '<circle cx="10" cy="10" r="5.5" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="10" cy="10" r="2" fill="currentColor"/>';
  }
}

function formGlyph(formId) {
  switch (formId) {
    case 'sphere':
      return '<circle cx="10" cy="10" r="6" fill="currentColor" opacity="0.22" stroke="currentColor" stroke-width="1.7"/>';
    case 'sheet':
      return '<path d="M3 11.5c2.2-5 5.6-6.2 8.2-4.8 2.6 1.4 5.5 1 6 3.5.4 2.4-2.8 4.8-7.4 4.8-3.8 0-7.7-1.1-6.8-3.5z" fill="currentColor" opacity="0.22" stroke="currentColor" stroke-width="1.6"/>';
    case 'tendril':
      return '<path d="M3 13c3-6 5 1 8-4s4.5-3 6-1.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>';
    case 'rod':
    default:
      return '<rect x="3" y="6.8" width="14" height="6.4" rx="3.2" fill="currentColor" opacity="0.22" stroke="currentColor" stroke-width="1.7"/>';
  }
}

function injectStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.evo-overlay {
  --evo-bg: rgba(248, 246, 240, 0.96);
  --evo-surface: rgba(255, 254, 250, 0.92);
  --evo-surface-2: rgba(239, 235, 226, 0.82);
  --evo-backdrop: rgba(34, 46, 52, 0.36);
  --evo-border: rgba(43, 35, 64, 0.13);
  --evo-border-strong: rgba(43, 35, 64, 0.24);
  --evo-ink: var(--ink, #2b2340);
  --evo-ink-soft: var(--ink-soft, #4f4366);
  --evo-plum: var(--plum, #5e3a8c);
  --evo-mint: var(--mint, #2a9d84);
  --evo-mint-deep: var(--mint-deep, #1d7a66);
  --evo-gold: #c98612;
  --evo-gold-bg: rgba(240, 165, 30, 0.14);
  --evo-warn: #b35216;
  --evo-warn-bg: rgba(217, 108, 30, 0.12);
  --evo-rose: #b83360;
  --evo-rose-bg: rgba(217, 50, 95, 0.11);
  --evo-shadow: 0 22px 60px rgba(24, 34, 42, 0.18), 0 2px 10px rgba(24, 34, 42, 0.08);
  position: fixed;
  inset: 0;
  z-index: 70;
  display: none;
  align-items: center;
  justify-content: center;
  padding: 16px;
  box-sizing: border-box;
  background: var(--evo-backdrop);
  color: var(--evo-ink);
  font-family: var(--font, "Avenir Next", "Helvetica Neue", Inter, sans-serif);
  user-select: none;
}

:root[data-theme="dusk"] .evo-overlay {
  --evo-bg: rgba(243, 234, 226, 0.96);
  --evo-surface: rgba(250, 243, 236, 0.92);
  --evo-surface-2: rgba(229, 214, 204, 0.78);
  --evo-backdrop: rgba(34, 24, 36, 0.48);
  --evo-border: rgba(64, 42, 68, 0.16);
}

:root[data-theme="night"] .evo-overlay {
  --evo-bg: rgba(13, 25, 34, 0.96);
  --evo-surface: rgba(20, 36, 48, 0.94);
  --evo-surface-2: rgba(28, 49, 64, 0.85);
  --evo-backdrop: rgba(4, 10, 16, 0.64);
  --evo-border: rgba(176, 226, 220, 0.15);
  --evo-border-strong: rgba(176, 226, 220, 0.30);
  --evo-ink: #eaf6f3;
  --evo-ink-soft: #9bbcb8;
  --evo-plum: #c39df2;
  --evo-mint: #43cca9;
  --evo-mint-deep: #7de4c9;
  --evo-gold: #f5be4f;
  --evo-gold-bg: rgba(245, 190, 79, 0.16);
  --evo-warn: #f09554;
  --evo-warn-bg: rgba(240, 149, 84, 0.16);
  --evo-rose: #f27aa0;
  --evo-rose-bg: rgba(242, 122, 160, 0.16);
  --evo-shadow: 0 26px 70px rgba(0, 0, 0, 0.55);
}

.evo-overlay.is-open { display: flex; }

.evo-shell {
  width: min(1240px, 100%);
  height: min(780px, 100%);
  display: flex;
  flex-direction: column;
  background: var(--evo-bg);
  border: 1px solid var(--evo-border);
  border-radius: 18px;
  box-shadow: var(--evo-shadow);
  overflow: hidden;
}

/* --- Top Header Bar --- */
.evo-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 18px;
  border-bottom: 1px solid var(--evo-border);
  background: var(--evo-surface);
  flex: none;
}

.evo-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.evo-emblem {
  width: 28px;
  height: 28px;
  flex: none;
  color: var(--evo-mint);
}

.evo-title-wrap {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
}

.evo-title {
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.01em;
  color: var(--evo-ink);
}

.evo-subtitle {
  font-size: 11px;
  color: var(--evo-ink-soft);
}

.evo-meters {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}

.evo-pill-stat {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 11px;
  border-radius: 999px;
  background: var(--evo-surface-2);
  border: 1px solid var(--evo-border);
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
}

.evo-dna-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--evo-gold);
}

.evo-pill-stat strong {
  font-weight: 700;
  color: var(--evo-ink);
}

.evo-pill-stat span {
  color: var(--evo-ink-soft);
  font-size: 11px;
}

.evo-proteome {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 11px;
  border-radius: 999px;
  background: var(--evo-surface-2);
  border: 1px solid var(--evo-border);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}

.evo-proteome.is-over {
  background: var(--evo-warn-bg);
  border-color: var(--evo-warn);
  color: var(--evo-warn);
}

.evo-bar-track {
  width: 68px;
  height: 6px;
  border-radius: 999px;
  background: rgba(128, 128, 148, 0.22);
  overflow: hidden;
}

.evo-bar-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--evo-plum);
  transition: width 0.22s ease;
}

.evo-proteome.is-over .evo-bar-fill {
  background: var(--evo-warn);
}

.evo-divide-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 13px;
  border-radius: 999px;
  border: 1px solid var(--evo-border-strong);
  background: var(--evo-surface-2);
  color: var(--evo-ink-soft);
  font: 600 12px/1 var(--font, sans-serif);
  cursor: default;
  overflow: hidden;
  transition: transform 0.15s ease, background 0.2s ease, color 0.2s ease;
}

.evo-divide-btn .evo-divide-fill {
  position: absolute;
  inset: 0 auto 0 0;
  background: rgba(42, 157, 132, 0.18);
  pointer-events: none;
  transition: width 0.2s ease;
}

.evo-divide-btn span {
  position: relative;
  z-index: 1;
}

.evo-divide-btn.is-ready {
  background: var(--evo-mint);
  border-color: var(--evo-mint);
  color: #ffffff;
  cursor: pointer;
  animation: evoPulse 1.8s ease-in-out infinite;
}

.evo-divide-btn.is-ready .evo-divide-fill {
  display: none;
}

.evo-divide-btn.is-ready:hover {
  transform: translateY(-1px);
}

@keyframes evoPulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(42, 157, 132, 0.45); }
  50% { box-shadow: 0 0 0 7px rgba(42, 157, 132, 0); }
}

.evo-close-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 10px;
  border: 1px solid var(--evo-border);
  background: transparent;
  color: var(--evo-ink);
  font: 600 12px/1 var(--font, sans-serif);
  cursor: pointer;
}

.evo-close-btn:hover {
  background: var(--evo-surface-2);
}

.evo-kbd {
  display: inline-block;
  padding: 2px 5px;
  border-radius: 5px;
  background: var(--evo-surface-2);
  border: 1px solid var(--evo-border);
  font-size: 10.5px;
  font-weight: 700;
  color: var(--evo-ink-soft);
}

/* --- Control Strip: Forms, Weapons, Wall --- */
.evo-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 18px;
  border-bottom: 1px solid var(--evo-border);
  background: var(--evo-bg);
  flex-wrap: wrap;
  flex: none;
}

.evo-ctrl-group {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.evo-ctrl-label {
  font-size: 10.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--evo-ink-soft);
  margin-right: 4px;
}

.evo-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--evo-border);
  background: var(--evo-surface);
  color: var(--evo-ink);
  font: 600 11.5px/1.1 var(--font, sans-serif);
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.evo-chip svg {
  width: 14px;
  height: 14px;
  flex: none;
}

.evo-chip:hover:not(:disabled) {
  border-color: var(--evo-mint);
}

.evo-chip.is-active {
  background: var(--evo-mint);
  border-color: var(--evo-mint);
  color: #ffffff;
}

.evo-chip.is-wall-on {
  background: var(--evo-plum);
  border-color: var(--evo-plum);
  color: #ffffff;
}

.evo-chip:disabled {
  opacity: 0.48;
  cursor: not-allowed;
}

.evo-chip-hint {
  font-size: 11.5px;
  color: var(--evo-ink-soft);
  padding: 3px 2px;
}

/* --- Subdomain Tabs --- */
.evo-tabs {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 8px 18px 0;
  border-bottom: 1px solid var(--evo-border);
  background: var(--evo-surface);
  overflow-x: auto;
  flex: none;
}

.evo-tab {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 8px 13px 10px;
  border: none;
  border-bottom: 2.5px solid transparent;
  background: transparent;
  color: var(--evo-ink-soft);
  font: 600 12.5px/1 var(--font, sans-serif);
  cursor: pointer;
  white-space: nowrap;
  transition: color 0.15s ease, border-color 0.15s ease;
}

.evo-tab:hover {
  color: var(--evo-ink);
}

.evo-tab.is-active {
  color: var(--evo-ink);
  border-bottom-color: var(--tab-c, var(--evo-mint));
}

.evo-tab-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--tab-c, var(--evo-mint));
}

.evo-tab-count {
  font-size: 11px;
  font-weight: 600;
  color: var(--evo-ink-soft);
  font-variant-numeric: tabular-nums;
}

/* --- Main Split Workspace --- */
.evo-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 338px;
  flex: 1 1 auto;
  min-height: 0;
}

.evo-stage {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  padding: 14px 18px 16px;
  background: radial-gradient(circle at 48% 44%, rgba(92, 201, 181, 0.08), transparent 68%);
  overflow: hidden;
}

.evo-stage-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
  flex: none;
}

.evo-stage-title {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--evo-ink);
}

.evo-stage-desc {
  font-size: 11.5px;
  color: var(--evo-ink-soft);
}

.evo-canvas-wrap {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  width: 100%;
}

/* --- Tree View (4x3 grid + crisp SVG connectors) --- */
.evo-tree-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.evo-edge {
  fill: none;
  stroke: var(--evo-border-strong);
  stroke-width: 2;
  stroke-dasharray: 4 4;
  vector-effect: non-scaling-stroke;
}

.evo-edge.is-met {
  stroke: var(--evo-mint);
  stroke-dasharray: none;
  opacity: 0.7;
}

.evo-edge.is-both {
  stroke: var(--sub-c, var(--evo-mint));
  stroke-width: 2.5;
  stroke-dasharray: none;
  opacity: 0.95;
}

.evo-node-card {
  position: absolute;
  width: 29.5%;
  max-width: 238px;
  min-width: 164px;
  transform: translate(-50%, -50%);
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 9px 11px;
  border-radius: 13px;
  border: 1.5px solid var(--evo-border);
  background: var(--evo-surface);
  color: var(--evo-ink);
  text-align: left;
  cursor: pointer;
  transition: transform 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
}

.evo-node-card:hover {
  transform: translate(-50%, -52%);
  border-color: var(--sub-c, var(--evo-mint));
}

.evo-node-card.is-selected {
  border-color: var(--sub-c, var(--evo-plum));
  box-shadow: 0 0 0 3px rgba(94, 58, 140, 0.22);
}

.evo-node-card.is-unlocked {
  border-color: var(--sub-c, var(--evo-mint));
  background: linear-gradient(155deg, var(--evo-surface), rgba(42, 157, 132, 0.10));
}

.evo-node-card.is-ready {
  border-color: var(--evo-mint);
  box-shadow: 0 4px 16px rgba(42, 157, 132, 0.16);
}

.evo-node-card.is-locked {
  opacity: 0.64;
}

.evo-node-card.is-observed:not(.is-unlocked) {
  border-color: var(--evo-gold);
}

.evo-node-top {
  display: flex;
  align-items: center;
  gap: 7px;
}

.evo-node-icon {
  width: 22px;
  height: 22px;
  border-radius: 7px;
  display: grid;
  place-items: center;
  flex: none;
  background: var(--evo-surface-2);
  color: var(--sub-c, var(--evo-mint));
}

.evo-node-card.is-unlocked .evo-node-icon {
  background: var(--sub-c, var(--evo-mint));
  color: #ffffff;
}

.evo-node-icon svg {
  width: 14px;
  height: 14px;
}

.evo-node-name {
  font-size: 12px;
  font-weight: 700;
  line-height: 1.2;
  color: var(--evo-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.evo-node-mid {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

.evo-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  border-radius: 999px;
  font-size: 9.8px;
  font-weight: 700;
  letter-spacing: 0.02em;
  white-space: nowrap;
}

.evo-badge--established { background: rgba(42, 157, 132, 0.14); color: var(--evo-mint-deep); }
.evo-badge--debated     { background: var(--evo-warn-bg); color: var(--evo-warn); }
.evo-badge--hypothesis  { background: rgba(34, 184, 214, 0.14); color: #1989a3; }
.evo-badge--staging     { background: rgba(94, 58, 140, 0.14); color: var(--evo-plum); }
.evo-badge--invention   { background: var(--evo-rose-bg); color: var(--evo-rose); }
.evo-badge--observed    { background: var(--evo-gold-bg); color: var(--evo-gold); }

.evo-node-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 10.8px;
  font-variant-numeric: tabular-nums;
  color: var(--evo-ink-soft);
}

.evo-cost-ready { color: var(--evo-mint-deep); font-weight: 700; }
.evo-cost-gold  { color: var(--evo-gold); font-weight: 700; }
.evo-cost-strike { text-decoration: line-through; opacity: 0.6; margin-right: 3px; }
.evo-installed-tag { color: var(--sub-c, var(--evo-mint-deep)); font-weight: 700; }

/* --- Radial Codon Wheel View --- */
.evo-wheel-wrap {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.evo-wheel-svg {
  width: 100%;
  height: 100%;
  max-width: 650px;
  max-height: 560px;
}

.evo-wheel-sector-label {
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  letter-spacing: 0.03em;
}

.evo-wheel-sector-label:hover {
  text-decoration: underline;
}

.evo-wheel-star {
  cursor: pointer;
  transition: transform 0.14s ease;
}

.evo-wheel-legend {
  position: absolute;
  left: 4px;
  bottom: 2px;
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 11px;
  color: var(--evo-ink-soft);
}

.evo-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.evo-legend-swatch {
  width: 9px;
  height: 9px;
  border-radius: 50%;
}

/* --- Right-Hand Inspector Pane --- */
.evo-inspector {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 18px;
  border-left: 1px solid var(--evo-border);
  background: var(--evo-surface);
  overflow-y: auto;
  min-height: 0;
}

.evo-insp-main {
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.evo-insp-sub {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.09em;
}

.evo-insp-name {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.22;
  color: var(--evo-ink);
}

.evo-insp-badges {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.evo-datestamp {
  font-size: 11px;
  color: var(--evo-ink-soft);
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--evo-surface-2);
}

.evo-honesty-sub {
  font-size: 11.5px;
  color: var(--evo-ink-soft);
  margin: -4px 0 0;
  font-style: italic;
}

.evo-insp-summary {
  margin: 0;
  font-size: 12.8px;
  line-height: 1.5;
  color: var(--evo-ink);
}

.evo-callout {
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--evo-surface-2);
  border-left: 3px solid var(--evo-mint);
  font-size: 12px;
  line-height: 1.42;
}

.evo-callout--tradeoff {
  border-left-color: var(--evo-warn);
}

.evo-callout-k {
  display: block;
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.09em;
  color: var(--evo-ink-soft);
  margin-bottom: 2px;
}

.evo-meta-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.evo-meta-box {
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--evo-surface-2);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}

.evo-meta-box span {
  display: block;
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--evo-ink-soft);
}

.evo-meta-box strong {
  font-size: 13.5px;
  color: var(--evo-ink);
}

.evo-prereqs {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.evo-prereq-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.evo-prereq-pill {
  padding: 4px 9px;
  border-radius: 999px;
  border: 1px solid var(--evo-border);
  background: var(--evo-surface-2);
  color: var(--evo-ink);
  font: 600 11px/1.1 var(--font, sans-serif);
  cursor: pointer;
}

.evo-prereq-pill.is-met {
  border-color: var(--evo-mint);
  color: var(--evo-mint-deep);
}

.evo-action-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.evo-primary-btn {
  width: 100%;
  padding: 11px 14px;
  border-radius: 12px;
  border: none;
  background: var(--evo-mint);
  color: #ffffff;
  font: 700 13px/1.1 var(--font, sans-serif);
  cursor: pointer;
  transition: transform 0.12s ease, opacity 0.15s ease;
}

.evo-primary-btn:hover:not(:disabled) {
  transform: translateY(-1px);
}

.evo-primary-btn:disabled {
  background: var(--evo-surface-2);
  color: var(--evo-ink-soft);
  border: 1px solid var(--evo-border);
  cursor: not-allowed;
}

.evo-secondary-btn {
  width: 100%;
  padding: 9px 12px;
  border-radius: 11px;
  border: 1.5px solid var(--evo-plum);
  background: transparent;
  color: var(--evo-plum);
  font: 700 12.5px/1.1 var(--font, sans-serif);
  cursor: pointer;
}

.evo-secondary-btn.is-active {
  background: var(--evo-plum);
  color: #ffffff;
}

.evo-stats-footer {
  padding-top: 10px;
  border-top: 1px solid var(--evo-border);
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.evo-stat-cell span {
  display: block;
  font-size: 9.8px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--evo-ink-soft);
}

.evo-stat-cell strong {
  font-size: 12.5px;
  color: var(--evo-ink);
}

@media (max-width: 960px), (max-height: 620px) {
  .evo-overlay {
    padding: 10px;
  }
  .evo-topbar {
    padding: 8px 12px;
    gap: 8px;
    flex-wrap: wrap;
  }
  .evo-controls {
    flex-wrap: nowrap;
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: thin;
    padding: 6px 12px;
    gap: 10px;
  }
  .evo-ctrl-group {
    flex-wrap: nowrap;
    flex: none;
  }
  .evo-chip {
    white-space: nowrap;
    flex: none;
  }
  .evo-tabs {
    padding: 4px 12px 0;
    scrollbar-width: thin;
  }
  .evo-tab {
    padding: 6px 10px 8px;
  }
  .evo-body {
    grid-template-columns: 1fr;
    grid-template-rows: auto auto;
    overflow-y: auto;
  }
  .evo-stage {
    min-height: 240px;
    padding: 10px 12px 12px;
    overflow: visible;
  }
  .evo-canvas-wrap {
    min-height: 210px;
  }
  .evo-canvas-wrap--tree {
    min-height: 320px;
  }
  .evo-wheel-svg {
    max-height: 270px;
  }
  .evo-wheel-legend {
    position: static;
    justify-content: center;
    flex-wrap: wrap;
    margin-top: 6px;
  }
  .evo-node-card {
    padding: 6px 8px;
    gap: 3px;
    min-width: 136px;
  }
  .evo-inspector {
    border-left: none;
    border-top: 1px solid var(--evo-border);
    max-height: none;
    overflow-y: visible;
    padding: 12px 14px 16px;
  }
}
`;
  document.head.appendChild(style);
}

export class EvolutionUI {
  constructor(evolution, { container = null, onToggle = null, onAction = null, audio = null, bindKeys = true, bindEsc = true } = {}) {
    this.evolution = evolution;
    this.onToggle = onToggle;
    this.onAction = onAction;
    this.audio = audio;
    this.bindEsc = bindKeys !== false && bindEsc !== false;

    this.visible = false;
    this.activeTab = 'wheel'; // 'wheel' | subdomain id
    this.selectedNodeId = 'motor_array';
    this._unsubs = [];
    this._disposed = false;

    if (typeof document === 'undefined') {
      this.root = null;
      return;
    }

    injectStyles();

    this.root = document.createElement('div');
    this.root.className = 'evo-overlay';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', 'Codon Genome and Evolution Trees');

    this._onBackdropClick = (e) => {
      if (e.target === this.root) this.close();
    };
    this._onRootClick = (e) => this._handleClick(e);
    this._onKeyDown = (e) => {
      if (!this.bindEsc || !this.visible) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.close();
      }
    };

    this.root.addEventListener('click', this._onBackdropClick);
    this.root.addEventListener('click', this._onRootClick);
    if (this.bindEsc) {
      window.addEventListener('keydown', this._onKeyDown);
    }

    const mount = container || document.body;
    mount.appendChild(this.root);

    // Subscribe to EvolutionSystem discrete updates; zero work while closed!
    const refreshIfOpen = () => {
      if (this.visible) this.render();
    };
    for (const ev of ['unlock', 'dna', 'biomass', 'divide', 'form', 'wall', 'weapon', 'knowledge', 'symbiont', 'crispr']) {
      this._unsubs.push(this.evolution.on(ev, refreshIfOpen));
    }
  }

  isOpen() {
    return this.visible;
  }

  open(tab = null) {
    if (this._disposed || !this.root) return;
    if (tab && (tab === 'wheel' || SUBDOMAIN_MAP[tab])) {
      this.activeTab = tab;
      if (tab !== 'wheel') {
        const cur = EVOLUTION_NODE_MAP[this.selectedNodeId];
        if (!cur || cur.subdomain !== tab) {
          this._selectBestNodeInSubdomain(tab);
        }
      }
    }
    const changed = !this.visible;
    this.visible = true;
    this.root.classList.add('is-open');
    this.render();
    if (changed && typeof this.onToggle === 'function') {
      this.onToggle(true);
    }
  }

  close() {
    if (this._disposed || !this.root || !this.visible) return;
    this.visible = false;
    this.root.classList.remove('is-open');
    if (typeof this.onToggle === 'function') {
      this.onToggle(false);
    }
  }

  toggle() {
    if (this.visible) this.close();
    else this.open();
    return this.visible;
  }

  selectTab(tabId) {
    if (tabId !== 'wheel' && !SUBDOMAIN_MAP[tabId]) return;
    this.activeTab = tabId;
    if (tabId !== 'wheel') {
      const cur = EVOLUTION_NODE_MAP[this.selectedNodeId];
      if (!cur || cur.subdomain !== tabId) {
        this._selectBestNodeInSubdomain(tabId);
      }
    }
    if (this.visible) this.render();
  }

  selectNode(nodeId) {
    const node = EVOLUTION_NODE_MAP[nodeId];
    if (!node) return;
    this.selectedNodeId = nodeId;
    if (this.activeTab !== 'wheel' && this.activeTab !== node.subdomain) {
      this.activeTab = node.subdomain;
    }
    if (this.visible) this.render();
  }

  _selectBestNodeInSubdomain(subdomainId) {
    const nodes = this.evolution.getNodesBySubdomain(subdomainId);
    // Prefer first ready node, then first unlocked-prereq node, then first node.
    const ready = nodes.find((n) => this.evolution.canUnlock(n.id));
    if (ready) {
      this.selectedNodeId = ready.id;
      return;
    }
    const available = nodes.find((n) => !this.evolution.isUnlocked(n.id) && this.evolution.hasPrerequisites(n.id));
    if (available) {
      this.selectedNodeId = available.id;
      return;
    }
    if (nodes[0]) this.selectedNodeId = nodes[0].id;
  }

  _handleClick(e) {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const action = target.dataset.action;

    if (action === 'close') {
      this.close();
      return;
    }
    if (action === 'tab') {
      this.selectTab(target.dataset.tab);
      return;
    }
    if (action === 'select-node') {
      this.selectedNodeId = target.dataset.node;
      this.render();
      return;
    }
    if (action === 'jump-node') {
      this.selectNode(target.dataset.node);
      return;
    }
    if (action === 'unlock-node') {
      const id = target.dataset.node;
      if (this.evolution.unlock(id)) {
        this.audio?.playEvolve?.();
        this.onAction?.('unlock', { nodeId: id });
      }
      return;
    }
    if (action === 'set-form') {
      const formId = target.dataset.form;
      if (this.evolution.setForm(formId)) {
        this.audio?.playFormShift?.();
        this.onAction?.('form', { form: formId });
      }
      return;
    }
    if (action === 'toggle-wall') {
      const next = this.evolution.toggleWall();
      this.audio?.playFormShift?.();
      this.onAction?.('wall', { wallActive: next });
      return;
    }
    if (action === 'equip-weapon') {
      const wid = target.dataset.weapon;
      if (this.evolution.equipWeapon(wid)) {
        this.onAction?.('weapon', { weaponId: wid });
      }
      return;
    }
    if (action === 'divide') {
      const res = this.evolution.divide();
      if (res) {
        this.audio?.playDivide?.();
        this.onAction?.('divide', res);
      }
    }
  }

  render() {
    if (!this.root || !this.visible) return;
    const evo = this.evolution;
    const st = evo.state;
    const stats = evo.stats;

    const proteomePct = Math.min(100, Math.round((st.proteomeUsed / st.proteomeCap) * 100));
    const overTaxPct = Math.round(stats.proteomePenalty * 100);
    const bioPct = Math.round(st.biomass);
    const unlockedWeapons = evo.getUnlockedWeapons();
    const hasWallNode = evo.isUnlocked('rebuild_wall');

    this.root.innerHTML = `
      <div class="evo-shell">
        <header class="evo-topbar">
          <div class="evo-brand">
            <svg class="evo-emblem" viewBox="0 0 28 28" aria-hidden="true">
              <circle cx="14" cy="14" r="11" fill="none" stroke="currentColor" stroke-width="2" opacity="0.35"/>
              <path d="M14 3a11 11 0 0 1 10.2 6.8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
              <circle cx="14" cy="14" r="5" fill="none" stroke="var(--evo-plum)" stroke-width="1.8"/>
              <circle cx="14" cy="14" r="2" fill="var(--evo-gold)"/>
            </svg>
            <div class="evo-title-wrap">
              <span class="evo-title">Genome &amp; Evolution Trees</span>
              <span class="evo-subtitle">Gen ${st.generation} · ${st.unlockedCount}/${st.totalNodes} genes expressed${st.endosymbionts.length ? ` · ${st.endosymbionts.length} endosymbiont${st.endosymbionts.length > 1 ? 's' : ''}` : ''}</span>
            </div>
          </div>

          <div class="evo-meters">
            <div class="evo-pill-stat" title="Available genetic material for expressing genes">
              <i class="evo-dna-dot"></i>
              <strong>${st.dna}</strong>
              <span>DNA</span>
            </div>

            <div class="evo-proteome ${st.overcharmed ? 'is-over' : ''}" title="Ribosome proteome budget. Exceeding cap is allowed with a mild growth and speed tax.">
              <span>Proteome <strong>${st.proteomeUsed}/${st.proteomeCap}</strong></span>
              <div class="evo-bar-track"><div class="evo-bar-fill" style="width:${proteomePct}%"></div></div>
              ${st.overcharmed ? `<span>−${overTaxPct}%</span>` : ''}
            </div>

            <button type="button" class="evo-divide-btn ${st.canDivide ? 'is-ready' : ''}" data-action="divide" ${st.canDivide ? '' : 'disabled'} title="${st.canDivide ? 'Split into a cooperative sister clone (+30 DNA)' : 'Reach 100% biomass to divide'}">
              <i class="evo-divide-fill" style="width:${bioPct}%"></i>
              <span>${st.canDivide ? 'Divide · +30 DNA & Sister' : `Biomass ${bioPct}%`}</span>
            </button>

            <button type="button" class="evo-close-btn" data-action="close">
              Close <span class="evo-kbd">T</span>
            </button>
          </div>
        </header>

        <div class="evo-controls">
          <div class="evo-ctrl-group">
            <span class="evo-ctrl-label">Form</span>
            ${FORMS.map((f) => {
              const allowed = evo.canUseForm(f.id);
              const active = st.form === f.id;
              const reason = !allowed
                ? (st.wallActive ? 'Shed Wall to change form' : 'Requires Morphological Forms')
                : `${f.name}: ${f.gain}`;
              return `<button type="button" class="evo-chip ${active ? 'is-active' : ''}" data-action="set-form" data-form="${f.id}" ${allowed ? '' : 'disabled'} title="${esc(reason)}">
                <svg viewBox="0 0 20 20" aria-hidden="true">${formGlyph(f.id)}</svg>
                <span>${f.key} ${f.name}</span>
              </button>`;
            }).join('')}
            ${hasWallNode ? `<button type="button" class="evo-chip ${st.wallActive ? 'is-wall-on' : ''}" data-action="toggle-wall" title="Toggle peptidoglycan cell wall">
              <span>Wall: ${st.wallActive ? 'On' : 'Off'}</span>
            </button>` : ''}
          </div>

          <div class="evo-ctrl-group">
            <span class="evo-ctrl-label">Weapon (X)</span>
            ${unlockedWeapons.length === 0
              ? '<span class="evo-chip-hint">Express a weapon in Weapons</span>'
              : unlockedWeapons.map((w) => {
                  const active = st.equippedWeapon === w.id;
                  return `<button type="button" class="evo-chip ${active ? 'is-active' : ''}" data-action="equip-weapon" data-weapon="${w.id}" title="${esc(w.effectText)}">
                    <span>${esc(w.shortName)}</span>
                  </button>`;
                }).join('')}
          </div>
        </div>

        <nav class="evo-tabs" role="tablist">
          <button type="button" role="tab" class="evo-tab ${this.activeTab === 'wheel' ? 'is-active' : ''}" style="--tab-c:var(--evo-plum)" data-action="tab" data-tab="wheel">
            <i class="evo-tab-dot"></i>
            <span>All Wheel</span>
            <span class="evo-tab-count">${st.unlockedCount}/${st.totalNodes}</span>
          </button>
          ${SUBDOMAINS.map((sub) => {
            const prog = evo.getSubdomainProgress(sub.id);
            const active = this.activeTab === sub.id;
            return `<button type="button" role="tab" class="evo-tab ${active ? 'is-active' : ''}" style="--tab-c:${sub.color}" data-action="tab" data-tab="${sub.id}">
              <i class="evo-tab-dot"></i>
              <span>${esc(sub.shortName)}</span>
              <span class="evo-tab-count">${prog.unlocked}/${prog.total}</span>
            </button>`;
          }).join('')}
        </nav>

        <div class="evo-body">
          <section class="evo-stage">
            ${this.activeTab === 'wheel' ? this._renderWheelView() : this._renderTreeView(this.activeTab)}
          </section>
          <aside class="evo-inspector">
            ${this._renderInspector()}
          </aside>
        </div>
      </div>
    `;
  }

  _renderWheelView() {
    const evo = this.evolution;
    const st = evo.state;

    // Precompute polar coordinates for all 48 nodes across 6 60° sectors.
    const posMap = new Map();
    const sectorDeg = 60;
    const colOffsets = [-17, 0, 17];

    for (let i = 0; i < EVOLUTION_NODES.length; i++) {
      const node = EVOLUTION_NODES[i];
      const sub = SUBDOMAIN_MAP[node.subdomain];
      const baseAngleDeg = -90 + sub.sectorIndex * sectorDeg;
      const angleRad = ((baseAngleDeg + colOffsets[node.col]) * Math.PI) / 180;
      const r = WHEEL_RADII[node.tier];
      posMap.set(node.id, {
        x: WHEEL_CX + Math.cos(angleRad) * r,
        y: WHEEL_CY + Math.sin(angleRad) * r,
        angleRad,
        r,
      });
    }

    // Build sector dividers & clickable labels
    let sectorMarkup = '';
    for (let i = 0; i < SUBDOMAINS.length; i++) {
      const sub = SUBDOMAINS[i];
      const divAngle = ((-90 + i * sectorDeg - sectorDeg / 2) * Math.PI) / 180;
      const dx1 = WHEEL_CX + Math.cos(divAngle) * 84;
      const dy1 = WHEEL_CY + Math.sin(divAngle) * 84;
      const dx2 = WHEEL_CX + Math.cos(divAngle) * 274;
      const dy2 = WHEEL_CY + Math.sin(divAngle) * 274;
      sectorMarkup += `<line x1="${dx1.toFixed(1)}" y1="${dy1.toFixed(1)}" x2="${dx2.toFixed(1)}" y2="${dy2.toFixed(1)}" stroke="var(--evo-border)" stroke-width="1"/>`;

      const midAngle = ((-90 + i * sectorDeg) * Math.PI) / 180;
      const lx = WHEEL_CX + Math.cos(midAngle) * 282;
      const ly = WHEEL_CY + Math.sin(midAngle) * 276;
      const prog = evo.getSubdomainProgress(sub.id);
      const anchor = Math.cos(midAngle) > 0.25 ? 'start' : Math.cos(midAngle) < -0.25 ? 'end' : 'middle';
      sectorMarkup += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${anchor}" dominant-baseline="middle" fill="${sub.color}" class="evo-wheel-sector-label" data-action="tab" data-tab="${sub.id}">${esc(sub.shortName)} (${prog.unlocked}/${prog.total})</text>`;
    }

    // Concentric guide rings
    const ringsMarkup = WHEEL_RADII.map((r) =>
      `<circle cx="${WHEEL_CX}" cy="${WHEEL_CY}" r="${r}" fill="none" stroke="var(--evo-border)" stroke-width="1" stroke-dasharray="3 5"/>`,
    ).join('');

    // Prerequisite edges
    let edgesMarkup = '';
    for (let i = 0; i < EVOLUTION_NODES.length; i++) {
      const node = EVOLUTION_NODES[i];
      const to = posMap.get(node.id);
      const sub = SUBDOMAIN_MAP[node.subdomain];
      const toUnlocked = evo.isUnlocked(node.id);
      for (let j = 0; j < node.requires.length; j++) {
        const reqId = node.requires[j];
        const from = posMap.get(reqId);
        if (!from || !to) continue;
        const fromUnlocked = evo.isUnlocked(reqId);
        const stroke = fromUnlocked && toUnlocked ? sub.color : fromUnlocked ? 'var(--evo-mint)' : 'var(--evo-border-strong)';
        const opacity = fromUnlocked && toUnlocked ? '0.92' : fromUnlocked ? '0.6' : '0.45';
        const dash = fromUnlocked ? '' : 'stroke-dasharray="3 3"';
        edgesMarkup += `<line x1="${from.x.toFixed(1)}" y1="${from.y.toFixed(1)}" x2="${to.x.toFixed(1)}" y2="${to.y.toFixed(1)}" stroke="${stroke}" stroke-width="${fromUnlocked && toUnlocked ? 2.2 : 1.3}" opacity="${opacity}" ${dash}/>`;
      }
    }

    // All 48 star-nodes
    let starsMarkup = '';
    for (let i = 0; i < EVOLUTION_NODES.length; i++) {
      const node = EVOLUTION_NODES[i];
      const p = posMap.get(node.id);
      const sub = SUBDOMAIN_MAP[node.subdomain];
      const info = evo.getUnlockStatus(node.id);
      const selected = node.id === this.selectedNodeId;
      const r = node.keystone ? 10 : info.status === 'unlocked' ? 8.2 : info.status === 'ready' ? 8.5 : 6.6;

      let fill = 'var(--evo-surface)';
      let stroke = 'var(--evo-border-strong)';
      let strokeWidth = 1.6;
      if (info.status === 'unlocked') {
        fill = sub.color;
        stroke = 'var(--evo-bg)';
        strokeWidth = 1.8;
      } else if (info.status === 'ready') {
        fill = 'var(--evo-surface)';
        stroke = 'var(--evo-mint)';
        strokeWidth = 2.6;
      } else if (info.status === 'insufficient_dna') {
        fill = 'var(--evo-surface)';
        stroke = sub.color;
        strokeWidth = 1.8;
      }

      starsMarkup += `<g class="evo-wheel-star" data-action="select-node" data-node="${node.id}">
        <title>${esc(node.name)} (${info.status === 'unlocked' ? 'Installed' : `${info.cost} DNA`})</title>
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="15" fill="transparent"/>
        ${info.observed && info.status !== 'unlocked' ? `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${(r + 4.2).toFixed(1)}" fill="none" stroke="var(--evo-gold)" stroke-width="1.5" stroke-dasharray="2 2"/>` : ''}
        ${selected ? `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${(r + 6.2).toFixed(1)}" fill="none" stroke="var(--evo-plum)" stroke-width="2"/>` : ''}
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r.toFixed(1)}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"/>
        ${info.status === 'ready' ? `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2.7" fill="var(--evo-mint)"/>` : ''}
      </g>`;
    }

    // Center circular chromosome ring showing proteome load
    const chromR = 64;
    const chromC = 2 * Math.PI * chromR;
    const loadFrac = Math.min(1, st.proteomeUsed / st.proteomeCap);
    const loadDash = `${(chromC * loadFrac).toFixed(1)} ${chromC.toFixed(1)}`;
    const symOrbs = st.endosymbionts.map((_, idx) => {
      const a = ((-40 + idx * 40) * Math.PI) / 180;
      const ox = WHEEL_CX + Math.cos(a) * 38;
      const oy = WHEEL_CY + Math.sin(a) * 38;
      return `<circle cx="${ox.toFixed(1)}" cy="${oy.toFixed(1)}" r="5" fill="#32c987" stroke="var(--evo-bg)" stroke-width="1.5"/>`;
    }).join('');

    return `
      <div class="evo-stage-head">
        <span class="evo-stage-title">Codon Wheel · All 6 Subdomains</span>
        <span class="evo-stage-desc">Click any gene star to inspect, or click a sector name to open its full tree.</span>
      </div>
      <div class="evo-canvas-wrap">
        <div class="evo-wheel-wrap">
          <svg class="evo-wheel-svg" viewBox="0 0 ${WHEEL_W} ${WHEEL_H}" role="img" aria-label="Radial Codon Genome Wheel">
            ${ringsMarkup}
            ${sectorMarkup}
            ${edgesMarkup}

            <circle cx="${WHEEL_CX}" cy="${WHEEL_CY}" r="${chromR}" fill="var(--evo-surface)" stroke="var(--evo-border)" stroke-width="6"/>
            <circle cx="${WHEEL_CX}" cy="${WHEEL_CY}" r="${chromR}" fill="none" stroke="${st.overcharmed ? 'var(--evo-warn)' : 'var(--evo-plum)'}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${loadDash}" transform="rotate(-90 ${WHEEL_CX} ${WHEEL_CY})"/>
            ${symOrbs}
            <text x="${WHEEL_CX}" y="${WHEEL_CY - 8}" text-anchor="middle" fill="var(--evo-ink)" font-size="13" font-weight="700">${esc(st.form.toUpperCase())}</text>
            <text x="${WHEEL_CX}" y="${WHEEL_CY + 10}" text-anchor="middle" fill="var(--evo-ink-soft)" font-size="11">${st.unlockedCount}/${st.totalNodes} genes</text>
            <text x="${WHEEL_CX}" y="${WHEEL_CY + 26}" text-anchor="middle" fill="${st.overcharmed ? 'var(--evo-warn)' : 'var(--evo-mint-deep)'}" font-size="10.5" font-weight="700">${st.proteomeUsed}/${st.proteomeCap}P</text>

            ${starsMarkup}
          </svg>
        </div>
        <div class="evo-wheel-legend">
          <span class="evo-legend-item"><i class="evo-legend-swatch" style="background:var(--evo-mint)"></i>Installed</span>
          <span class="evo-legend-item"><i class="evo-legend-swatch" style="border:2px solid var(--evo-mint)"></i>Ready</span>
          <span class="evo-legend-item"><i class="evo-legend-swatch" style="border:2px dashed var(--evo-gold)"></i>Observed −25%</span>
          <span class="evo-legend-item"><i class="evo-legend-swatch" style="border:1.5px solid var(--evo-border-strong)"></i>Locked</span>
        </div>
      </div>
    `;
  }

  _renderTreeView(subdomainId) {
    const evo = this.evolution;
    const sub = SUBDOMAIN_MAP[subdomainId];
    const nodes = evo.getNodesBySubdomain(subdomainId);

    // Build smooth cubic Bézier prerequisite connectors in 900x520 SVG space.
    let paths = '';
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const x2 = (COL_PCT[node.col] / 100) * TREE_W;
      const y2 = (TIER_PCT[node.tier] / 100) * TREE_H - CARD_HALF_H_SVG;
      const toUnlocked = evo.isUnlocked(node.id);

      for (let j = 0; j < node.requires.length; j++) {
        const req = EVOLUTION_NODE_MAP[node.requires[j]];
        if (!req || req.subdomain !== subdomainId) continue;
        const x1 = (COL_PCT[req.col] / 100) * TREE_W;
        const y1 = (TIER_PCT[req.tier] / 100) * TREE_H + CARD_HALF_H_SVG;
        const fromUnlocked = evo.isUnlocked(req.id);
        const midY = (y1 + y2) * 0.5;
        const cls = fromUnlocked && toUnlocked
          ? 'evo-edge is-both'
          : fromUnlocked
            ? 'evo-edge is-met'
            : 'evo-edge';
        paths += `<path class="${cls}" style="--sub-c:${sub.color}" d="M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${x1.toFixed(1)} ${midY.toFixed(1)}, ${x2.toFixed(1)} ${midY.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}"/>`;
      }
    }

    const cards = nodes.map((node) => {
      const info = evo.getUnlockStatus(node.id);
      const badge = HONESTY_BADGES[node.honesty] || HONESTY_BADGES.Established;
      const selected = node.id === this.selectedNodeId;
      const cls = [
        'evo-node-card',
        selected ? 'is-selected' : '',
        info.status === 'unlocked' ? 'is-unlocked' : '',
        info.status === 'ready' ? 'is-ready' : '',
        info.status === 'locked' ? 'is-locked' : '',
        info.observed ? 'is-observed' : '',
      ].filter(Boolean).join(' ');

      let costHtml = '';
      if (info.status === 'unlocked') {
        if (node.id === 'rebuild_wall') {
          costHtml = `<span class="evo-installed-tag">${evo.state.wallActive ? 'Wall Active' : 'Installed · Off'}</span>`;
        } else if (node.weaponId && evo.state.equippedWeapon === node.weaponId) {
          costHtml = '<span class="evo-installed-tag">Equipped (X)</span>';
        } else {
          costHtml = '<span class="evo-installed-tag">Installed</span>';
        }
      } else if (info.observed && info.baseCost > info.cost) {
        costHtml = `<span class="evo-cost-gold"><span class="evo-cost-strike">${info.baseCost}</span>${info.cost} DNA</span>`;
      } else if (info.status === 'ready') {
        costHtml = `<span class="evo-cost-ready">${info.cost} DNA</span>`;
      } else {
        costHtml = `<span>${info.cost} DNA</span>`;
      }

      const proteomeLabel = node.id === 'ribosome_fleet' ? '+35 Cap' : `${node.proteome}P`;

      return `<button type="button" class="${cls}" style="left:${COL_PCT[node.col]}%;top:${TIER_PCT[node.tier]}%;--sub-c:${sub.color}" data-action="select-node" data-node="${node.id}">
        <div class="evo-node-top">
          <span class="evo-node-icon"><svg viewBox="0 0 20 20" aria-hidden="true">${subdomainGlyph(sub.id)}</svg></span>
          <span class="evo-node-name">${esc(node.shortName)}</span>
        </div>
        <div class="evo-node-mid">
          <span class="evo-badge evo-badge--${badge.tone}">${esc(badge.label)}</span>
          ${info.observed && info.status !== 'unlocked' ? '<span class="evo-badge evo-badge--observed">−25%</span>' : ''}
          ${node.keystone ? '<span class="evo-badge evo-badge--staging">Keystone</span>' : ''}
        </div>
        <div class="evo-node-foot">
          ${costHtml}
          <span>${proteomeLabel}</span>
        </div>
      </button>`;
    }).join('');

    return `
      <div class="evo-stage-head">
        <span class="evo-stage-title" style="color:${sub.color}">${esc(sub.name)}</span>
        <span class="evo-stage-desc">${esc(sub.summary)}</span>
      </div>
      <div class="evo-canvas-wrap evo-canvas-wrap--tree">
        <svg class="evo-tree-svg" viewBox="0 0 ${TREE_W} ${TREE_H}" preserveAspectRatio="none" aria-hidden="true">
          ${paths}
        </svg>
        ${cards}
      </div>
    `;
  }

  _renderInspector() {
    const evo = this.evolution;
    const st = evo.state;
    const stats = evo.stats;
    const node = EVOLUTION_NODE_MAP[this.selectedNodeId] || EVOLUTION_NODES[0];
    const sub = SUBDOMAIN_MAP[node.subdomain];
    const info = evo.getUnlockStatus(node.id);
    const badge = HONESTY_BADGES[node.honesty] || HONESTY_BADGES.Established;

    // Preview overcharm impact if not yet installed
    let proteomeHint = node.id === 'ribosome_fleet' ? '+35 capacity' : `${node.proteome} proteome`;
    if (info.status !== 'unlocked' && node.proteome > 0) {
      const projected = st.proteomeUsed + node.proteome;
      if (projected > st.proteomeCap) {
        const excess = projected - st.proteomeCap;
        const projTax = Math.round(Math.min(0.28, (excess / st.proteomeCap) * 0.22) * 100);
        proteomeHint = `${node.proteome}P (overcharm −${projTax}%)`;
      }
    }

    // Primary & secondary actions
    let actionsHtml = '';
    if (info.status === 'unlocked') {
      if (node.toggleable && node.id === 'rebuild_wall') {
        actionsHtml += `<button type="button" class="evo-secondary-btn ${st.wallActive ? 'is-active' : ''}" data-action="toggle-wall">
          ${st.wallActive ? 'Shed Wall · Unlock Forms & Engulf' : 'Rebuild Wall · +Armour, Lock Rod'}
        </button>`;
      } else if (node.weaponId) {
        const equipped = st.equippedWeapon === node.weaponId;
        actionsHtml += `<button type="button" class="evo-primary-btn" data-action="equip-weapon" data-weapon="${node.weaponId}" ${equipped ? 'disabled' : ''}>
          ${equipped ? 'Equipped on X' : 'Equip Weapon (X)'}
        </button>`;
      } else if (node.id === 'shape_program') {
        actionsHtml += `<button type="button" class="evo-primary-btn" disabled>Installed · Use keys 1–4</button>`;
      } else {
        actionsHtml += '<button type="button" class="evo-primary-btn" disabled>Gene Expressed</button>';
      }
    } else if (info.status === 'ready') {
      actionsHtml += `<button type="button" class="evo-primary-btn" data-action="unlock-node" data-node="${node.id}">
        Express Gene · ${info.cost} DNA
      </button>`;
    } else if (info.status === 'insufficient_dna') {
      const deficit = info.cost - st.dna;
      actionsHtml += `<button type="button" class="evo-primary-btn" disabled>
        Need ${deficit} more DNA (${info.cost} DNA)
      </button>`;
    } else {
      const firstMissing = EVOLUTION_NODE_MAP[info.missingRequires[0]];
      actionsHtml += `<button type="button" class="evo-primary-btn" disabled>
        Requires ${esc(firstMissing ? firstMissing.shortName : info.missingRequires[0])}
      </button>`;
    }

    if (this.activeTab === 'wheel') {
      actionsHtml += `<button type="button" class="evo-secondary-btn" data-action="tab" data-tab="${sub.id}">
        Open ${esc(sub.shortName)} Tree
      </button>`;
    }

    const prereqHtml = node.requires.length === 0
      ? ''
      : `<div class="evo-prereqs">
          <span class="evo-callout-k">Requires</span>
          <div class="evo-prereq-list">
            ${node.requires.map((reqId) => {
              const req = EVOLUTION_NODE_MAP[reqId];
              const met = evo.isUnlocked(reqId);
              return `<button type="button" class="evo-prereq-pill ${met ? 'is-met' : ''}" data-action="jump-node" data-node="${reqId}">
                ${met ? '✓ ' : ''}${esc(req ? req.shortName : reqId)}
              </button>`;
            }).join('')}
          </div>
        </div>`;

    return `
      <div class="evo-insp-main">
        <div class="evo-insp-sub" style="color:${sub.color}">
          <span>${esc(sub.shortName)} · Tier ${node.tier}</span>
          ${node.keystone ? '<span>Keystone</span>' : ''}
        </div>

        <h2 class="evo-insp-name">${esc(node.name)}</h2>

        <div class="evo-insp-badges">
          <span class="evo-badge evo-badge--${badge.tone}" title="${esc(badge.meaning)}">${esc(badge.label)}</span>
          <span class="evo-datestamp">${esc(node.dateStamp)}</span>
          ${info.observed ? '<span class="evo-badge evo-badge--observed">Observed in Nature · −25%</span>' : ''}
        </div>

        ${node.honestySub ? `<p class="evo-honesty-sub">${esc(node.honestySub)}</p>` : ''}

        <p class="evo-insp-summary">${esc(node.summary)}</p>

        <div class="evo-callout">
          <span class="evo-callout-k">Gain</span>
          ${esc(node.effectText)}
        </div>

        <div class="evo-callout evo-callout--tradeoff">
          <span class="evo-callout-k">Trade-off</span>
          ${esc(node.tradeoff)}
        </div>

        <div class="evo-meta-grid">
          <div class="evo-meta-box">
            <span>DNA Cost</span>
            <strong>${info.status === 'unlocked' ? 'Installed' : info.observed && info.baseCost > info.cost ? `<span class="evo-cost-strike">${info.baseCost}</span>${info.cost} DNA` : `${info.cost} DNA`}</strong>
          </div>
          <div class="evo-meta-box">
            <span>Proteome</span>
            <strong>${esc(proteomeHint)}</strong>
          </div>
        </div>

        ${prereqHtml}

        <div class="evo-action-stack">
          ${actionsHtml}
        </div>
      </div>

      <div class="evo-stats-footer" title="Live organism metrics including active form and proteome load">
        <div class="evo-stat-cell"><span>Speed</span><strong>${mulLabel(stats.speedMul)}</strong></div>
        <div class="evo-stat-cell"><span>Armour</span><strong>${pct(stats.armour)}</strong></div>
        <div class="evo-stat-cell"><span>Reach</span><strong>${mulLabel(stats.reachMul)}</strong></div>
        <div class="evo-stat-cell"><span>Uptake</span><strong>${mulLabel(stats.uptakeMul)}</strong></div>
      </div>
    `;
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.visible = false;
    for (let i = 0; i < this._unsubs.length; i++) {
      this._unsubs[i]();
    }
    this._unsubs.length = 0;
    if (this.root) {
      this.root.removeEventListener('click', this._onBackdropClick);
      this.root.removeEventListener('click', this._onRootClick);
      this.root.remove();
      this.root = null;
    }
    if (typeof window !== 'undefined' && this._onKeyDown && this.bindEsc) {
      window.removeEventListener('keydown', this._onKeyDown);
    }
  }
}
