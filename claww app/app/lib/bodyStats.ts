// v2 plan 1 (R53, C7): limits for body stats typed in setup, so 720 kg or 1780 cm can never reach a target.
// The trainer may change the numbers here only; database/schema.sql mirrors them as CHECK constraints.

export const BODY_LIMITS = {
  heightCm: [120, 230],
  weightKg: [30, 250],
  age: [18, 80],
} as const;

export type BodyField = keyof typeof BODY_LIMITS;

/** Reads "70,5" or " 70.5 " as 70.5; null for empty or non-numeric text. */
export function parseBodyNumber(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

const EMPTY: Record<BodyField, string> = { heightCm: 'Enter your height', weightKg: 'Enter your weight', age: 'Enter your age' };

/** null when the value is inside its limits, else the message to show under the input. */
export function checkBodyStat(field: BodyField, value: number | null): string | null {
  if (value === null) return EMPTY[field];
  const [min, max] = BODY_LIMITS[field];
  if (value >= min && value <= max) return null;
  if (field === 'age') return value < min ? 'CLAWW is for 18 and over' : `Age must be between ${min} and ${max}`;
  return field === 'heightCm' ? `Height must be between ${min} and ${max} cm` : `Weight must be between ${min} and ${max} kg`;
}
