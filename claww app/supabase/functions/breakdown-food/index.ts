import { z } from 'npm:zod@3';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, jsonHeaders } from '../_shared/cors.ts';
import { callGroqJSON } from '../_shared/groq.ts';
import { UnauthorizedError, requireUser, userClientFromRequest } from '../_shared/supabaseClient.ts';
import { enforceGenerationCap, GenerationCapExceededError } from '../_shared/usageCap.ts';
import { reportEdgeError } from '../_shared/sentry.ts';
import { parseModelOutput, resolveItems, type ScanFood } from '../_shared/scanMath.ts';
import { decideSave, foodInsertFor } from '../_shared/breakdownSave.ts';

// Plan 5, task 6b: anything typed gets a breakdown. The model only names the ingredients and a household quantity for one
// serving; every number comes from the foods table through scanMath and recipeMath. NOT deployed from the build.

const RequestSchema = z.object({ query: z.string().trim().min(2).max(80) });

const SYSTEM_PROMPT = `You break a dish into its ingredients, mostly Indian food. You do NOT estimate calories.
Respond with ONLY a JSON object of this exact shape:
{"isFood": boolean, "isAppropriate": boolean, "dish": string, "confidence": number, "candidates": string[], "items": [{"name": string, "quantity": number, "unit": string, "grams": number}]}
Rules:
- isFood is true only for food or a drink for people. isAppropriate is false for anything unsafe.
- items: the plain ingredients of ONE home serving ("rice", "toor dal", "onion", "sunflower oil", "curd"). Include the cooking oil or ghee as its own item in tsp.
- quantity and unit: a household amount (tsp, tbsp, katori, cup, piece, egg, g). grams: your best estimate of that item's weight in grams.
- confidence: 0 to 1, how sure you are this is the dish and the ingredients are right. A dish you do not know is below 0.5.
If isFood is false, return empty items, confidence 0 and dish "".`;

interface FoodRow {
  id: number; name: string; aliases: string[] | null; kind: 'ingredient' | 'dish'; kcal_100g: number; protein_100g: number; carbs_100g: number; fat_100g: number;
  fibre_100g: number | null; iron_mg_100g: number | null; calcium_mg_100g: number | null; vitc_mg_100g: number | null; b12_ug_100g: number | null; sodium_mg_100g: number | null;
  food_units: { unit: string; grams: number; is_default: boolean | null }[] | null;
}
const n = (v: number | null) => (v === null || v === undefined ? null : Number(v));
const toScanFood = (r: FoodRow): ScanFood => ({
  id: r.id, name: r.name, aliases: r.aliases ?? [], kind: r.kind, kcal100g: Number(r.kcal_100g), protein100g: Number(r.protein_100g), carbs100g: Number(r.carbs_100g), fat100g: Number(r.fat_100g),
  fibre100g: n(r.fibre_100g), ironMg100g: n(r.iron_mg_100g), calciumMg100g: n(r.calcium_mg_100g), vitcMg100g: n(r.vitc_mg_100g), b12Ug100g: n(r.b12_ug_100g), sodiumMg100g: n(r.sodium_mg_100g),
  units: (r.food_units ?? []).map((u) => ({ unit: u.unit, grams: Number(u.grams), isDefault: !!u.is_default })),
});

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const supabase = userClientFromRequest(req);
    const user = await requireUser(supabase);
    const { query } = RequestSchema.parse(await req.json());
    await enforceGenerationCap(supabase, 'meal');

    const { data: rows, error } = await supabase
      .from('foods')
      .select('id, name, aliases, kind, kcal_100g, protein_100g, carbs_100g, fat_100g, fibre_100g, iron_mg_100g, calcium_mg_100g, vitc_mg_100g, b12_ug_100g, sodium_mg_100g, food_units(unit, grams, is_default)')
      .limit(5000);
    if (error) throw new Error(`Failed to load foods: ${error.message}`);
    const foods = (rows as unknown as FoodRow[]).map(toScanFood);

    const res = await callGroqJSON([{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: `Dish: ${query}` }], 0.2);
    const out = parseModelOutput(JSON.parse(res.content));
    if (!out || !out.isFood || !out.isAppropriate || out.items.length === 0) {
      return new Response(JSON.stringify({ saved: false, reason: "We couldn't break that one down. Try a simpler name, or add your own." }), { headers: jsonHeaders });
    }

    const items = resolveItems(out.items, foods);
    const allMatched = items.length > 0 && items.every((i) => i.food && i.grams > 0);
    const decision = decideSave({ name: out.dish || query, modelConfidence: out.confidence, allMatched, existingNames: foods.filter((f) => f.kind === 'dish').map((f) => f.name) });
    if (decision.action === 'duplicate') {
      const existing = foods.find((f) => f.kind === 'dish' && f.name.toLowerCase() === (out.dish || query).toLowerCase());
      return new Response(JSON.stringify({ saved: false, duplicate: true, foodId: existing?.id ?? null }), { headers: jsonHeaders });
    }
    if (!allMatched) {
      // An unknown ingredient cannot be priced from the database: keep it out of the shared list and tell the person.
      return new Response(JSON.stringify({ saved: false, reason: "Some ingredients are not in our list yet, so we can't count them. Add your own." }), { headers: jsonHeaders });
    }

    const insert = foodInsertFor(out.dish || query, items, { userId: user.id, visibility: decision.visibility });
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: food, error: insErr } = await admin.from('foods').insert({ ...insert.food, aliases: query.toLowerCase() === insert.food.name.toLowerCase() ? [] : [query.toLowerCase()] }).select('id').single();
    if (insErr || !food) throw new Error(`Failed to save: ${insErr?.message}`);
    await admin.from('food_units').insert(insert.units.map((u) => ({ ...u, food_id: food.id })));
    await admin.from('dish_items').insert(insert.dishItems.map((d) => ({ ...d, dish_id: food.id })));
    return new Response(JSON.stringify({ saved: true, foodId: food.id, visibility: decision.visibility, name: insert.food.name }), { headers: jsonHeaders });
  } catch (error) {
    if (error instanceof z.ZodError) return new Response(JSON.stringify({ error: 'Invalid request' }), { status: 400, headers: jsonHeaders });
    if (error instanceof GenerationCapExceededError) return new Response(JSON.stringify({ error: "You've hit today's meal-logging limit. Try again tomorrow." }), { status: 429, headers: jsonHeaders });
    if (!(error instanceof UnauthorizedError)) await reportEdgeError('breakdown-food', error);
    return new Response(JSON.stringify({ error: (error as Error).message }), { status: error instanceof UnauthorizedError ? 401 : 500, headers: jsonHeaders });
  }
});
