export type Muscle = 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'quads' | 'hamstrings' | 'glutes' | 'calves' | 'core';
export const MUSCLES: Muscle[] = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'core'];

/** Our 10 catalog muscles, each drawn as the Open Muscle Map muscles that make it up. */
export const MUSCLE_IDS: Record<Muscle, string[]> = {
  chest: ['pectoralis_major'],
  back: ['latissimus_dorsi', 'trapezius', 'erector_spinae'],
  shoulders: ['anterior_deltoid', 'lateral_deltoid', 'posterior_deltoid', 'posterior_rotator_cuff'],
  biceps: ['biceps_brachii', 'brachialis'],
  triceps: ['triceps_brachii'],
  quads: ['rectus_femoris', 'vastus_lateralis', 'vastus_medialis'],
  hamstrings: ['biceps_femoris', 'medial_hamstrings'],
  glutes: ['gluteus_maximus', 'gluteus_medius'],
  calves: ['gastrocnemius', 'soleus'],
  core: ['rectus_abdominis', 'external_oblique'],
};

