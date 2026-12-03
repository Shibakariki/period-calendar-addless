import { getDb } from './database';

export type Profile = { name: string | null; avatarUri: string | null };

async function get(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM profile WHERE key = ?', [key]);
  return row?.value ?? null;
}

async function set(key: string, value: string | null): Promise<void> {
  const db = await getDb();
  if (value === null) {
    await db.runAsync('DELETE FROM profile WHERE key = ?', [key]);
  } else {
    await db.runAsync('INSERT OR REPLACE INTO profile (key, value) VALUES (?, ?)', [key, value]);
  }
}

export async function getProfile(): Promise<Profile> {
  const [name, avatarUri] = await Promise.all([get('name'), get('avatarUri')]);
  return { name, avatarUri };
}

export async function setProfileName(name: string | null): Promise<void> {
  await set('name', name);
}

export async function setProfileAvatar(uri: string | null): Promise<void> {
  await set('avatarUri', uri);
}
