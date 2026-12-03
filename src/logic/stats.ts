import type { Cycle } from '../db/types';
import { diffDays } from './dates';
import { periodDays } from './cycles';

const PAIN_LABELS: Record<string, string> = {
  'cramps':            'Cramps',
  'headache':          'Headache',
  'back-pain':         'Back pain',
  'bloating':          'Bloating',
  'fatigue':           'Fatigue',
  'breast-tenderness': 'Breast tenderness',
  'nausea':            'Nausea',
  'mood-swings':       'Mood swings',
};

export type CycleStats = {
  total: number;
  trackingSince: string | null;
  avgCycleLength: number | null;
  avgPeriodLength: number | null;
  shortestCycle: number | null;
  longestCycle: number | null;
  regularityPct: number | null;
  avgFlow: number | null;
  painFrequency: { id: string; label: string; count: number; pct: number }[];
};

const avg = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

export function computeStats(cycles: Cycle[]): CycleStats {
  const sorted = [...cycles].sort((a, b) => a.startDate.localeCompare(b.startDate));
  const total = sorted.length;

  if (total === 0) {
    return {
      total: 0, trackingSince: null, avgCycleLength: null, avgPeriodLength: null,
      shortestCycle: null, longestCycle: null, regularityPct: null, avgFlow: null,
      painFrequency: [],
    };
  }

  const trackingSince = sorted[0].startDate;

  // Cycle lengths: gap between consecutive starts
  const cycleLengths = sorted
    .slice(1)
    .map((c, i) => diffDays(c.startDate, sorted[i].startDate))
    .filter(n => n >= 15 && n <= 60);

  const avgCycleLength = cycleLengths.length ? Math.round(avg(cycleLengths)) : null;
  const shortestCycle = cycleLengths.length ? Math.min(...cycleLengths) : null;
  const longestCycle  = cycleLengths.length ? Math.max(...cycleLengths) : null;

  // Regularity: % of cycle lengths within ±3 days of average
  const regularityPct =
    avgCycleLength !== null && cycleLengths.length >= 2
      ? Math.round((cycleLengths.filter(n => Math.abs(n - avgCycleLength) <= 3).length / cycleLengths.length) * 100)
      : null;

  // Period lengths
  const pLengths = sorted.map(c => periodDays(c)).filter((n): n is number => n !== null);
  const avgPeriodLength = pLengths.length ? Math.round(avg(pLengths)) : null;

  // Flow average (ignore 0 / null)
  const flows = sorted.map(c => c.flow).filter((f): f is number => f !== null && f > 0);
  const avgFlow = flows.length ? Math.round(avg(flows) * 10) / 10 : null;

  // Pain frequency
  const counts: Record<string, number> = {};
  for (const c of sorted) {
    for (const id of c.painTypes ?? []) {
      counts[id] = (counts[id] ?? 0) + 1;
    }
  }
  const painFrequency = Object.entries(counts)
    .map(([id, count]) => ({ id, label: PAIN_LABELS[id] ?? id, count, pct: Math.round((count / total) * 100) }))
    .sort((a, b) => b.count - a.count);

  return { total, trackingSince, avgCycleLength, avgPeriodLength, shortestCycle, longestCycle, regularityPct, avgFlow, painFrequency };
}
