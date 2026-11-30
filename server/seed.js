// Loads the exercise dataset (src/data/exercises.json) into the database.
// Safe to re-run: update or insert by slug to preserve IDs, then remove only obsolete rows.
//   npm run db:seed
import { readFile } from 'node:fs/promises'
import { prisma } from './db.js'
import { alternativeReason, plannedExercises } from '../src/lib/workoutPlan.js'

const raw = JSON.parse(await readFile(new URL('../src/data/exercises.json', import.meta.url), 'utf8'))

const additions = JSON.parse(await readFile(new URL('../src/data/additionalExercises.json', import.meta.url), 'utf8'))
const data = [...raw, ...additions].map(e => ({
  slug: e.slug,
  name: e.name,
  level: e.level,
  force: e.force,
  mechanic: e.mechanic,
  category: e.category,
  equipment: e.equipment,
  primaryMuscles: e.primary,
  secondaryMuscles: e.secondary,
  instructions: e.instructions,
  images: e.images,
}))

try {
  if (process.argv.includes('--if-empty') && await prisma.exercise.count({ where: { slug: { notIn: additions.map(ex => ex.slug) } } })) {
    console.log('Exercise library is already populated')
  } else {
    await seedExercises()
  }
  await seedAlternatives()
} finally {
  await prisma.$disconnect()
}

async function seedExercises() {
  if (!data.length) throw new Error('Exercise seed file is empty')
  await prisma.$transaction([
    ...data.map(({ slug, ...fields }) => prisma.exercise.upsert({
      where: { slug }, create: { slug, ...fields }, update: fields,
    })),
    prisma.exercise.deleteMany({ where: { slug: { notIn: data.map(e => e.slug) } } }),
  ])
  console.log(`Seeded ${await prisma.exercise.count()} exercises`)
}

async function seedAlternatives() {
  const rows = await prisma.exercise.findMany({
    where: { slug: { in: [...plannedExercises.keys()] } }, select: { id: true, slug: true },
  })
  const pairs = rows.flatMap(from => rows.flatMap(to => {
    const reason = alternativeReason(plannedExercises.get(from.slug), plannedExercises.get(to.slug))
    return reason ? [{ exerciseId: from.id, alternativeId: to.id, reason }] : []
  }))
  await prisma.exerciseAlternative.createMany({ data: pairs, skipDuplicates: true })
}
