import { describe, expect, it, vi } from 'vitest'
import { fetchLongTail, normalizeFood } from './fdc.js'

const data = {
  fdcId: 123, description: 'Plain yogurt', servingSize: 125, servingSizeUnit: 'g',
  foodNutrients: [
    { nutrient: { id: 1003, name: 'Protein', unitName: 'g' }, amount: 4 },
    { nutrient: { id: 1004, name: 'Fat', unitName: 'g' }, amount: 0 },
    { nutrient: { id: 1005, name: 'Carbohydrate', unitName: 'g' }, amount: -1 },
  ],
}

describe('FoodData Central', () => {
  it('preserves measured zero and omits unsupported or invalid measurements', () => {
    const food = normalizeFood(data)
    expect(food.values.map(n => n.amount)).toEqual([4, 0])
    expect(food.portions[0].grams).toBe(125)
    expect(normalizeFood({ ...data, servingSizeUnit: 'ml' }).portions).toEqual([])
    expect(normalizeFood({ ...data, foodNutrients: [] })).toBeNull()
  })
  it('retrieves full records and skips a detail request for empty searches', async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(Response.json({ foods: [{ fdcId: 123 }] }))
      .mockResolvedValueOnce(Response.json([data]))
      .mockResolvedValueOnce(Response.json({ foods: [] }))
    expect((await fetchLongTail('yogurt', 'test', request))[0].values).toHaveLength(2)
    expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({ fdcIds: [123], format: 'full' })
    expect(await fetchLongTail('unknown', 'test', request)).toEqual([])
    expect(request).toHaveBeenCalledTimes(3)
  })
})
