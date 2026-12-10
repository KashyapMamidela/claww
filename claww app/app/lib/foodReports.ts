// "This looks wrong": a note on a food's value, kept for the nutritionist. Best-effort like food requests: a missing table or no
// connection is ignored. Only the food and the person's own words are sent.
import { supabase } from './supabase';

export async function reportFood(userId: string | null, foodId: number, note?: string): Promise<boolean> {
  if (!userId) return false;
  try {
    const { error } = await supabase.from('food_reports').insert({ user_id: userId, food_id: foodId, note: note ? note.trim().slice(0, 500) : null });
    return !error;
  } catch {
    return false;
  }
}
