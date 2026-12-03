import { isValid, parseISO } from 'date-fns';
import { getDb } from './database';
import type { Cycle, NewCycle } from './types';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(s: string) {
  return DATE_RE.test(s) && isValid(parseISO(s));
}

function validate(c: NewCycle) {
  if (!isValidDate(c.startDate)) {
    throw new Error('Date de début invalide');
  }
  if (c.endDate !== null) {
    if (!isValidDate(c.endDate)) throw new Error('Date de fin invalide');
    // Le format YYYY-MM-DD se compare correctement comme du texte
    if (c.endDate < c.startDate) {
      throw new Error('La fin ne peut pas précéder le début');
    }
  }
}

type RawRow = Omit<Cycle, 'painTypes'> & { painTypes: string | null };

function mapRow(row: RawRow): Cycle {
  let painTypes: string[] | null = null;
  if (row.painTypes) {
    try { painTypes = JSON.parse(row.painTypes); } catch { painTypes = null; }
  }
  return { ...row, painTypes };
}

const SELECT = `
  SELECT id, start_date AS startDate, end_date AS endDate, notes, predicted_cycle_time AS predictedCycleTime, is_predicted AS isPredicted, flow, pain_types AS painTypes
  FROM cycles
`;

// Triés du plus ancien au plus récent (pratique pour les calculs)
export async function getAllCyclesInDb(): Promise<Cycle[]> {
  const db = await getDb();
  if (!db) {
    throw new Error('Database not available');
  }

  console.log('Fetching all cycles from the database');
  const rows = await db.getAllAsync<RawRow>(`${SELECT} ORDER BY start_date ASC`);
  return rows.map(mapRow);
}

export async function getCycleByIdInDb(id: number): Promise<Cycle | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<RawRow>(`${SELECT} WHERE id = ?`, [id]);
  return row ? mapRow(row) : null;
}

export async function isCycleByIdInDb(id: number): Promise<boolean | null> {
  const db = await getDb();
  const cycle = await db.getFirstAsync<RawRow>(`${SELECT} WHERE id = ?`, [id]);
  return cycle ? true : false;
}

export async function addCycleInDb(c: NewCycle): Promise<number> {
  validate(c);
  const db = await getDb();
  const result = await db.runAsync(
    'INSERT INTO cycles (start_date, end_date, notes, predicted_cycle_time, is_predicted, flow, pain_types) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [c.startDate, c.endDate, c.notes, c.predictedCycleTime, c.isPredicted ? 1 : 0, c.flow ?? null, c.painTypes?.length ? JSON.stringify(c.painTypes) : null]
  );
  return result.lastInsertRowId;
}

export async function updateCycleInDb(cycle: Cycle): Promise<void> {
  validate(cycle);
  const db = await getDb();
  await db.runAsync(
    'UPDATE cycles SET start_date = ?, end_date = ?, notes = ?, predicted_cycle_time = ?, is_predicted = ?, flow = ?, pain_types = ? WHERE id = ?',
    [cycle.startDate, cycle.endDate, cycle.notes, cycle.predictedCycleTime, cycle.isPredicted ? 1 : 0, cycle.flow ?? null, cycle.painTypes?.length ? JSON.stringify(cycle.painTypes) : null, cycle.id]
  );
}

export async function deleteCycleInDb(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM cycles WHERE id = ?', [id]);
}

export async function resetCyclesInDb(): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM cycles');
}