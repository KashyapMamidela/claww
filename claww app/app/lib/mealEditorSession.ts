// Plan 6 task 3: what the meal editor opens with. Set by the path that found the meal (scan, search, describe, planned,
// a logged meal) just before it navigates to /meal-editor; cleared when the editor closes.

import type { MealLogRow } from './data';
import type { MealDraft } from './mealDraft';

export interface EditorSession {
  draft: MealDraft;
  /** The logged meal being changed: saving updates it instead of adding a new one. */
  editing?: MealLogRow;
  /** A photo not yet uploaded (scan). */
  photo?: { base64: string; mimeType: string };
  /** Scan answers kept with the meal. */
  context?: { place: string; oil: string; portion: string };
  /** Runs once the meal is saved (the scanner's opt-in correction record). */
  afterSave?: (info: { photoPath: string | null; draft: MealDraft }) => void;
}

let session: EditorSession | null = null;
export const getEditorSession = () => session;
export const setEditorSession = (s: EditorSession | null) => {
  session = s;
};
