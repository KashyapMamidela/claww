// Plan 5: the shapes of the exercise library v2 and food v2 rows (types only, nothing runs here).

export type Level = 'beginner' | 'intermediate' | 'advanced';
export type DoseType = 'reps' | 'seconds' | 'distance';
export type LoadLevel = 'low' | 'moderate' | 'high';
export type JointLoad = Partial<Record<'knee' | 'shoulder' | 'spine' | 'hip' | 'wrist' | 'ankle' | 'elbow' | 'neck', LoadLevel>>;
export type EquipmentTag = 'none' | 'dumbbells' | 'bands' | 'pull_up_bar' | 'kettlebell' | 'bench' | 'barbell' | 'machine' | 'cable' | 'mat';
export type ExerciseMode = 'gym' | 'home' | 'calisthenics' | 'yoga' | 'mobility';

export interface LibraryExercise {
  slug: string;
  name: string;
  aliases: string[];
  modes: ExerciseMode[];
  level: Level;
  equipment_list: EquipmentTag[];
  primary_muscle: string;
  secondary_muscles: string[];
  movement_pattern: string;
  role: 'main' | 'accessory';
  stimulus_type: string;
  loadable: boolean;
  dose_type: DoseType;
  default_dose: { sets: number; reps?: string; seconds?: number; distance_m?: number };
  joint_load: JointLoad;
  inversion: boolean;
  min_age_ok: number | null;
  easier: string | null;
  harder: string | null;
  alternatives: string[];
  contraindications: string[];
  form_steps: string[];
  common_mistake: string;
  met_value: number | null;
  source: string;
  source_ref: string | null;
}

export type FoodState = 'raw' | 'cooked' | 'packaged';
export type FoodConfidence = 'high' | 'medium' | 'low' | 'estimated';

export interface FoodRecipe {
  dish_id: number;
  steps: string[] | null;
  minutes: number | null;
  servings: number;
  cooked_yield_g: number;
}

export interface FoodReport {
  id: string;
  user_id: string;
  food_id: number | null;
  note: string | null;
  created_at: string;
}
