import { setsLabel } from './plural';

// Simple mode wording, applied when the text is shown (the engine's own reasons and the plan stay unchanged).

/** Drops "(100%)" style figures: "Hit the target (100%), so the rep target goes to 9." -> "Hit the target, so the rep target goes to 9." */
export function plainReason(reason: string): string {
  return reason.replace(/\s*\(\d+(?:\.\d+)?\s*%\)/g, '');
}

/** "4 × 9" when today's single rep target is known, else "4 sets". */
export function simpleDose(sets: number, todaysReps: number | null | undefined): string {
  return todaysReps && todaysReps > 0 ? `${sets} × ${todaysReps}` : setsLabel(sets);
}
