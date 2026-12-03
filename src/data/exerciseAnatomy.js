// The catalogue's broad muscle filters are separate from these illustrated regions.
export const regions = {
  chest: ['Pectoralis major', 'front', 'chest'],
  deltoids: ['Front deltoids', 'front', 'shoulders'],
  biceps: ['Biceps', 'front', 'biceps'],
  abs: ['Rectus abdominis', 'front', 'abdominals'],
  obliques: ['Obliques', 'front', 'abdominals'],
  quads: ['Quadriceps', 'front', 'quadriceps'],
  triceps: ['Triceps', 'back', 'triceps'],
  traps: ['Trapezius', 'back', 'traps'],
  lats: ['Latissimus dorsi', 'back', 'lats'],
  erectors: ['Spinal erectors', 'back', 'lower back'],
  glutes: ['Gluteus maximus', 'back', 'glutes'],
  hamstrings: ['Hamstrings', 'back', 'hamstrings'],
}

export const exerciseAnatomy = {
  'Barbell_Bench_Press_-_Medium_Grip': [['chest'], ['deltoids', 'triceps']],
  Barbell_Squat: [['quads', 'glutes'], ['hamstrings', 'erectors']],
  Barbell_Deadlift: [['glutes', 'quads'], ['hamstrings', 'erectors']],
  Pullups: [['lats'], ['biceps', 'traps']],
  Plank: [['abs'], ['obliques']],
}
