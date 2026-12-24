// Plan 5, task 3: can THIS user do THIS exercise? One function the plan builder (fillBlueprint) and the Swap sheet both
// call, so a home beginner with no equipment never gets a barbell, machine, cable or pistol squat (R40, R70), and a
// 61-year-old beginner with a bad knee never gets an inversion or deep knee flexion (R59). Dependency-free.
// A row with none of the library v2 fields (an older catalog, before the v2 seed is applied) passes through unchanged.

import type { Injury, InjuryPart } from './injuryRules.ts';

export type Level = 'beginner' | 'intermediate' | 'advanced';
const RANK: Record<Level, number> = { beginner: 0, intermediate: 1, advanced: 2 };

export interface LibraryExercise {
  name: string;
  modes?: string[];
  level?: Level;
  equipment_list?: string[];
  joint_load?: Record<string, string>;
  inversion?: boolean;
  min_age_ok?: number | null;
}

export interface EligibilityUser {
  /** gym, home, calisthenics, yoga or mobility. */
  mode: string;
  level: Level;
  /** Equipment tags the user has (none and mat are always allowed). */
  equipment: string[];
  age: number | null;
  /** Injuries that count today (the caller drops expired ones). */
  injuries: Injury[];
}

/** Which joint's load an injured body part rules out. */
export const INJURY_JOINT: Record<InjuryPart, string> = {
  knee: 'knee', lower_back: 'spine', shoulder: 'shoulder', wrist: 'wrist', ankle: 'ankle', hip: 'hip', elbow: 'elbow', neck: 'neck', foot: 'ankle', hamstring: 'hip', chest: 'shoulder', upper_back: 'spine', groin: 'hip',
};

/** Task 9: the five answers to "How do you train?". Stored as personalization_profile.workoutDefaults.mode. */
export type TrainMode = 'gym' | 'home' | 'calisthenics' | 'yoga' | 'mixed';
export const TRAIN_MODES: TrainMode[] = ['gym', 'home', 'calisthenics', 'yoga', 'mixed'];
const NO_MACHINES = ['machine', 'cable', 'barbell'];

/** What profiles.equipment gets written as, so older readers keep working. */
export function equipmentForMode(mode: TrainMode): 'gym' | 'home' | 'none' {
  return mode === 'gym' ? 'gym' : mode === 'home' || mode === 'mixed' ? 'home' : 'none';
}

/** The stored mode, or for an old profile with none: gym, home, and "no equipment" becomes calisthenics (no profile at all is gym). */
export function resolveTrainMode(equipment: string | null | undefined, mode: unknown): TrainMode {
  if (TRAIN_MODES.includes(mode as TrainMode)) return mode as TrainMode;
  return equipment === 'home' ? 'home' : equipment === 'none' ? 'calisthenics' : 'gym';
}

export function eligible(ex: LibraryExercise, u: EligibilityUser): boolean {
  // The yoga mode draws from the yoga and the mobility rows.
  const wanted = u.mode === 'yoga' ? ['yoga', 'mobility'] : [u.mode];
  if (ex.modes && ex.modes.length > 0 && !ex.modes.some((m) => wanted.includes(m))) return false;
  if (u.mode === 'calisthenics' && ex.equipment_list?.some((q) => NO_MACHINES.includes(q))) return false;
  if (ex.equipment_list) {
    const has = new Set([...u.equipment, 'none', 'mat']);
    if (!ex.equipment_list.every((q) => has.has(q))) return false;
  }
  if (ex.level && RANK[ex.level] > RANK[u.level]) return false;
  const older = u.age !== null && u.age >= 60;
  if (ex.inversion && (u.level === 'beginner' || older)) return false;
  if (ex.min_age_ok != null && u.age !== null && u.age < ex.min_age_ok) return false;
  const load = ex.joint_load;
  if (load) {
    for (const inj of u.injuries) if (load[INJURY_JOINT[inj.part]] === 'high') return false;
    if (older && u.level === 'beginner' && (load.knee === 'high' || load.spine === 'high')) return false;
  }
  return true;
}

export const ALL_EQUIPMENT = ['none', 'mat', 'dumbbells', 'bands', 'pull_up_bar', 'kettlebell', 'bench', 'barbell', 'machine', 'cable'];
const LEGACY_HOME = ['none', 'dumbbells', 'bands', 'kettlebell', 'bench', 'pull_up_bar'];

/** profiles.equipment (gym, home, none) -> the mode the library uses. With a task 9 mode it is that mode (mixed trains with the home kit). */
export function modeForPlace(place: string | null | undefined, mode?: TrainMode | null): string {
  if (mode === 'calisthenics' || mode === 'yoga') return mode;
  if (mode === 'mixed') return 'home';
  if (mode === 'gym' || mode === 'home') return mode;
  return place === 'gym' ? 'gym' : 'home';
}

/** The equipment tags a user has: a gym has everything; at home, what they ticked (before they answer, the old "home" kit). */
export function userEquipmentFor(place: string | null | undefined, list: string[] | null | undefined, mode?: TrainMode | null): string[] {
  // Calisthenics is the body plus a pull-up bar when they own one; yoga and mobility add what they own (bands, a bar) to the mat.
  if (mode === 'calisthenics') return ['none', 'mat', ...(list?.includes('pull_up_bar') ? ['pull_up_bar'] : [])];
  if (mode === 'yoga') return Array.from(new Set(['none', 'mat', ...(list ?? []).filter((q) => ['bands', 'pull_up_bar'].includes(q))]));
  if (place === 'gym') return ALL_EQUIPMENT;
  if (place === 'none' || !place) return ['none'];
  if (!list) return LEGACY_HOME;
  return Array.from(new Set(['none', ...list.filter((q) => ALL_EQUIPMENT.includes(q))]));
}

/** Under a year of training is a beginner, under three years intermediate. */
export function levelForMonths(months: number | null | undefined): Level {
  return months == null || months < 12 ? 'beginner' : months < 36 ? 'intermediate' : 'advanced';
}

export function eligibilityFor(p: { equipment: string | null; ownedEquipment?: string[] | null; trainingMonths: number | null; age: number | null; injuries: Injury[]; mode?: TrainMode | null }): EligibilityUser {
  return { mode: modeForPlace(p.equipment, p.mode), level: levelForMonths(p.trainingMonths), equipment: userEquipmentFor(p.equipment, p.ownedEquipment, p.mode), age: p.age, injuries: p.injuries };
}
