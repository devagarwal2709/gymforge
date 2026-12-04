import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { planGuides } from './planGuides.js'
import { exerciseAnatomy, regions } from './exerciseAnatomy.js'

it('maps real exercise slugs to separate target roles and supported diagram regions', () => {
  const catalogue = JSON.parse(readFileSync(new URL('./exercises.json', import.meta.url), 'utf8'))
  const svg = readFileSync(new URL('../../public/muscle-map.svg', import.meta.url), 'utf8')
  const muscles = new Set(catalogue.flatMap(exercise => exercise.primary))
  for (const [slug, url] of Object.entries(planGuides)) {
    expect(exerciseAnatomy[slug]?.[0].length).toBeGreaterThan(0)
    expect(new URL(url).protocol).toBe('https:')
    expect(catalogue.find(e => e.slug === slug)?.instructions.length).toBeGreaterThan(0)
  }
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

it('ships a distinct illustrated sequence and valid alternative links for the pilot guides', () => {
  const catalogue = JSON.parse(readFileSync(new URL('./exercises.json', import.meta.url), 'utf8'))
  const demoRoot = new URL('../../public/exercise-demos/', import.meta.url)
  const guides = JSON.parse(readFileSync(new URL('guides.json', demoRoot), 'utf8'))
  expect(Object.keys(guides)).toHaveLength(5)
  for (const slug of Object.keys(guides)) expect(exerciseAnatomy[slug]).toBeDefined()
  for (const [slug, guide] of Object.entries(guides)) {
    const svg = readFileSync(new URL(guide.diagram + '.svg', demoRoot), 'utf8')
    expect(guide.stages).toHaveLength(slug === 'Plank' ? 2 : 3)
    guide.stages.forEach(([title, cue], index) => {
      expect(title).toBeTruthy()
      expect(cue).toBeTruthy()
      expect(svg).toContain('id="stage-' + (index + 1) + '"')
    })
    if (guide.alternative) expect(catalogue.find(exercise => exercise.slug === guide.alternative.slug)?.name)
      .toEqual(guide.alternative.name)
  }
  expect(guides.Plank.stages[1][0]).toBe('Hold and breathe')
})
