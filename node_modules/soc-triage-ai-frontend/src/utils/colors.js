/**
 * Centralized, Tailwind-compatible color maps used across all pages.
 *
 * - `*_BADGE` : full className strings for pill/badge elements.
 * - `*_DOT`   : background className for small status dots.
 * - `*_TEXT`  : text color className.
 * - `*_HEX`   : raw hex values for non-Tailwind consumers (e.g. Recharts).
 */

// ----- Severity -----
export const SEVERITY_BADGE = {
  Critical: 'bg-red-500/15 text-red-400 ring-1 ring-inset ring-red-500/30',
  High: 'bg-orange-500/15 text-orange-400 ring-1 ring-inset ring-orange-500/30',
  Medium: 'bg-yellow-500/15 text-yellow-400 ring-1 ring-inset ring-yellow-500/30',
  Low: 'bg-green-500/15 text-green-400 ring-1 ring-inset ring-green-500/30',
};

export const SEVERITY_TEXT = {
  Critical: 'text-red-400',
  High: 'text-orange-400',
  Medium: 'text-yellow-400',
  Low: 'text-green-400',
};

export const SEVERITY_DOT = {
  Critical: 'bg-red-400',
  High: 'bg-orange-400',
  Medium: 'bg-yellow-400',
  Low: 'bg-green-400',
};

export const SEVERITY_HEX = {
  Critical: '#ef4444',
  High: '#f97316',
  Medium: '#eab308',
  Low: '#22c55e',
};

export const SEVERITY_ORDER = ['Critical', 'High', 'Medium', 'Low'];

// ----- Classification -----
export const CLASSIFICATION_BADGE = {
  'True Positive': 'border border-red-500/40 text-red-400 bg-red-500/5',
  'False Positive': 'border border-green-500/40 text-green-400 bg-green-500/5',
  'Needs Investigation': 'border border-yellow-500/40 text-yellow-400 bg-yellow-500/5',
};

export const CLASSIFICATION_HEX = {
  'True Positive': '#ef4444',
  'False Positive': '#22c55e',
  'Needs Investigation': '#eab308',
};

// ----- Status -----
export const STATUS_DOT = {
  Open: 'bg-sky-400',
  'In Progress': 'bg-yellow-400',
  Closed: 'bg-green-400',
  'False Positive': 'bg-slate-500',
};

export const STATUS_BORDER = {
  Open: 'border-l-sky-400',
  'In Progress': 'border-l-yellow-400',
  Closed: 'border-l-green-400',
  'False Positive': 'border-l-slate-500',
};

export const STATUS_HEX = {
  Open: '#38bdf8',
  'In Progress': '#eab308',
  Closed: '#22c55e',
  'False Positive': '#64748b',
};

export const STATUSES = ['Open', 'In Progress', 'Closed', 'False Positive'];

// ----- Shared fallbacks / theme -----
export const ACCENT_HEX = '#4FC3F7';
export const GRID_HEX = '#1e2a45';
export const AXIS_HEX = '#64748b';
export const NEUTRAL_HEX = '#64748b';

/** Helpers with a safe fallback to the Low/neutral value. */
export const severityBadge = (s) => SEVERITY_BADGE[s] || SEVERITY_BADGE.Low;
export const classificationBadge = (c) =>
  CLASSIFICATION_BADGE[c] || 'border border-slate-600 text-slate-400';
export const statusDot = (s) => STATUS_DOT[s] || 'bg-slate-500';
