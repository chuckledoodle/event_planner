// Discover Date mode: the user's own dating_profiles row (opt-in state +
// filters). Owner-only RLS; see 20261001120000_dating_profiles.sql.
//
// One row per user. Toggle off = enabled:false (paused, row kept so
// re-enabling is instant). "Remove dating profile" = delete.
//
// The row is held in a small module-level store so the tab bar (shows the
// Date tab when enabled), Settings (the toggle) and the Date screen all see
// one value and update together without prop drilling.

import { useEffect, useState } from 'react';

import { supabase } from './supabase';

export type Gender = 'woman' | 'man' | 'non_binary';

// `label` for the user's own gender, `plural` for who they want to match.
export const GENDER_OPTIONS: { value: Gender; label: string; plural: string }[] = [
  { value: 'woman', label: 'Woman', plural: 'Women' },
  { value: 'man', label: 'Man', plural: 'Men' },
  { value: 'non_binary', label: 'Non-binary', plural: 'Non-binary' },
];

export const MIN_AGE = 18;
export const MAX_AGE = 99;

export type DatingProfile = {
  enabled: boolean;
  birth_year: number;
  gender: Gender;
  seeking: Gender[];
  age_min: number;
  age_max: number;
  include_fof: boolean;
};

export type DatingProfileInput = Omit<DatingProfile, 'enabled'>;

export type DatingOpResult = { ok: true } | { ok: false; msg: string };

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";

// ---------------------------------------------------------------------
// Store. `undefined` = not loaded yet, `null` = no row.
// ---------------------------------------------------------------------

type Snapshot = DatingProfile | null | undefined;

let current: Snapshot = undefined;
let loadedFor: string | null = null;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function publish(next: Snapshot) {
  current = next;
  listeners.forEach((l) => l());
}

/** Drop cached state (sign-out). */
export function resetDatingProfileStore() {
  loadedFor = null;
  inflight = null;
  publish(undefined);
}

export async function loadDatingProfile(userId: string): Promise<void> {
  if (loadedFor === userId && current !== undefined) return;
  if (inflight && loadedFor === userId) return inflight;
  loadedFor = userId;
  inflight = (async () => {
    const { data, error } = await supabase
      .from('dating_profiles')
      .select('enabled, birth_year, gender, seeking, age_min, age_max, include_fof')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) {
      console.warn('[dating-profile] load failed:', error.message);
      publish(null);
    } else {
      publish((data as DatingProfile | null) ?? null);
    }
    inflight = null;
  })();
  return inflight;
}

/**
 * Create or replace the profile (opt-in sheet). Always enables: finishing
 * the sheet is what turns the toggle on.
 */
export async function saveDatingProfile(userId: string, input: DatingProfileInput): Promise<DatingOpResult> {
  const row = { user_id: userId, enabled: true, ...input };
  const { error } = await supabase.from('dating_profiles').upsert(row, { onConflict: 'user_id' });
  if (error) {
    console.warn('[dating-profile] save failed:', error.message);
    return { ok: false, msg: SAVE_FAILED };
  }
  publish({ enabled: true, ...input });
  return { ok: true };
}

/** Pause / resume. Optimistic; reverts on error. */
export async function setDatingEnabled(userId: string, enabled: boolean): Promise<DatingOpResult> {
  const prev = current;
  if (!prev) return { ok: false, msg: 'No dating profile yet' };
  publish({ ...prev, enabled });
  const { error } = await supabase
    .from('dating_profiles')
    .update({ enabled })
    .eq('user_id', userId);
  if (error) {
    console.warn('[dating-profile] toggle failed:', error.message);
    publish(prev);
    return { ok: false, msg: SAVE_FAILED };
  }
  return { ok: true };
}

/** "Remove dating profile": delete the row. Filters are gone. */
export async function deleteDatingProfile(userId: string): Promise<DatingOpResult> {
  const prev = current;
  publish(null);
  const { error } = await supabase.from('dating_profiles').delete().eq('user_id', userId);
  if (error) {
    console.warn('[dating-profile] delete failed:', error.message);
    publish(prev);
    return { ok: false, msg: "Couldn't remove. Check your connection and try again." };
  }
  return { ok: true };
}

/**
 * The user's dating profile. `undefined` while loading, `null` when none.
 * Loads once per user id; every subscriber shares the result.
 */
export function useDatingProfile(userId: string | undefined): Snapshot {
  const [snap, setSnap] = useState<Snapshot>(current);
  useEffect(() => {
    const onChange = () => setSnap(current);
    listeners.add(onChange);
    if (userId) void loadDatingProfile(userId);
    else resetDatingProfileStore();
    onChange();
    return () => { listeners.delete(onChange); };
  }, [userId]);
  return snap;
}

/** True when the Date tab should be in the nav. */
export function useDatingModeEnabled(userId: string | undefined): boolean {
  return useDatingProfile(userId)?.enabled === true;
}
