// The demo workout and its guides keep their short route IDs. Saved data uses library slugs.
export const WORKOUT_SLUGS = {
  warmup: 'Walking_Treadmill',
  squat: 'Barbell_Squat',
  bench: 'Barbell_Bench_Press_-_Medium_Grip',
  row: 'Bent_Over_Barbell_Row',
  ohp: 'Standing_Military_Press',
  rdl: 'Romanian_Deadlift',
}

export const librarySlug = id => Object.hasOwn(WORKOUT_SLUGS, id) ? WORKOUT_SLUGS[id] : id
