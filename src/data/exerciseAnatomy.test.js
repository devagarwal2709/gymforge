import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { exerciseAnatomy, regions } from './exerciseAnatomy.js'

it('maps five real exercise slugs to separate target roles and supported diagram regions', () => {
  const catalogue = JSON.parse(readFileSync(new URL('./exercises.json', import.meta.url), 'utf8'))
  const svg = readFileSync(new URL('../../public/muscle-map.svg', import.meta.url), 'utf8')
  const muscles = new Set(catalogue.flatMap(exercise => exercise.primary))
  expect(Object.keys(exerciseAnatomy)).toHaveLength(5)
  for (const [slug, [primary, assisting]] of Object.entries(exerciseAnatomy)) {
    expect(catalogue.some(exercise => exercise.slug === slug)).toBe(true)
    expect(primary.length).toBeGreaterThan(0)
    const targets = [...primary, ...assisting]
    expect(new Set(targets).size).toBe(targets.length)
    for (const id of targets) {
      const [name, side, filter] = regions[id]
      expect(name.length).toBeGreaterThan(0)
      expect(['front', 'back']).toContain(side)
      expect(muscles.has(filter)).toBe(true)
      expect(svg).toContain('id="' + id + '"')
    }
  }
})
