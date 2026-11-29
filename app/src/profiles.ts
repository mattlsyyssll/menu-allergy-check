// Saved lists for more than one child. Stored only in this browser (localStorage), never uploaded.
// The first time, the single list saved by older builds ("allergy-list-v1") becomes the first child.

import { migrateList, type AllergyList } from './core/core';

export interface Profile { id: string; name: string; allergens: AllergyList['allergens']; custom: string[]; }
export interface ProfileStore { active: string; profiles: Profile[]; }

export const PROFILES_KEY = 'profiles-v1';
export const OLD_LIST_KEY = 'allergy-list-v1';
export const MAX_PROFILES = 8;
export const DEFAULT_NAME = 'My child';

interface Storage { getItem(k: string): string | null; setItem(k: string, v: string): void; }

function newId(existing: Profile[]): string {
  let n = existing.length + 1;
  while (existing.some((p) => p.id === `c${n}`)) n++;
  return `c${n}`;
}

function cleanName(name: string, fallback: string): string {
  const n = name.replace(/\s+/g, ' ').trim().slice(0, 30);
  return n || fallback;
}

export function toList(p: Profile): AllergyList { return { allergens: [...p.allergens], custom: [...p.custom] }; }

export function loadStore(storage: Storage): ProfileStore {
  try {
    const raw = JSON.parse(storage.getItem(PROFILES_KEY) || 'null') as { active?: unknown; profiles?: unknown } | null;
    if (raw && Array.isArray(raw.profiles)) {
      const profiles: Profile[] = [];
      for (const p of raw.profiles as Record<string, unknown>[]) {
        const l = migrateList(p);
        if (!l || typeof p.id !== 'string' || profiles.some((x) => x.id === p.id)) continue;
        profiles.push({ id: p.id, name: cleanName(String(p.name ?? ''), DEFAULT_NAME), allergens: l.allergens, custom: l.custom });
      }
      if (profiles.length) {
        const active = profiles.some((p) => p.id === raw.active) ? String(raw.active) : profiles[0].id;
        return { active, profiles: profiles.slice(0, MAX_PROFILES) };
      }
    }
  } catch { /* fall through to the old list */ }
  let old: AllergyList | null = null;
  try { old = migrateList(JSON.parse(storage.getItem(OLD_LIST_KEY) || 'null')); } catch { /* ignore */ }
  return { active: 'c1', profiles: [{ id: 'c1', name: DEFAULT_NAME, allergens: old?.allergens ?? [], custom: old?.custom ?? [] }] };
}

export function saveStore(storage: Storage, s: ProfileStore): void {
  storage.setItem(PROFILES_KEY, JSON.stringify(s));
}

export function activeProfile(s: ProfileStore): Profile {
  return s.profiles.find((p) => p.id === s.active) ?? s.profiles[0];
}

/** Adds an empty child and makes it the active one. Returns the same store when the limit is reached. */
export function addProfile(s: ProfileStore, name: string): ProfileStore {
  if (s.profiles.length >= MAX_PROFILES) return s;
  const id = newId(s.profiles);
  const p: Profile = { id, name: cleanName(name, `Child ${s.profiles.length + 1}`), allergens: [], custom: [] };
  return { active: id, profiles: [...s.profiles, p] };
}

export function setActive(s: ProfileStore, id: string): ProfileStore {
  return s.profiles.some((p) => p.id === id) ? { ...s, active: id } : s;
}

export function renameActive(s: ProfileStore, name: string): ProfileStore {
  return { ...s, profiles: s.profiles.map((p) => (p.id === s.active ? { ...p, name: cleanName(name, p.name) } : p)) };
}

export function updateActiveList(s: ProfileStore, list: AllergyList): ProfileStore {
  return { ...s, profiles: s.profiles.map((p) => (p.id === s.active ? { ...p, allergens: [...list.allergens], custom: [...list.custom] } : p)) };
}

/** Removes the active child. The last child cannot be removed (it is cleared instead). */
export function removeActive(s: ProfileStore): ProfileStore {
  if (s.profiles.length <= 1) return { ...s, profiles: s.profiles.map((p) => ({ ...p, allergens: [], custom: [] })) };
  const profiles = s.profiles.filter((p) => p.id !== s.active);
  return { active: profiles[0].id, profiles };
}
