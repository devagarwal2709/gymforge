const allowedUnits = new Set('G MG UG KCAL KJ IU MCG_RE MG_ATE PH MG_GAE UMOL_TE SP_GR'.split(' '))

export function normalizeFood(item) {
  if (!Number.isSafeInteger(item.fdcId) || !item.description?.trim()) return null
  const values = new Map()
  for (const { nutrient, amount } of item.foodNutrients ?? []) {
    const unit = nutrient?.unitName?.toUpperCase()
    if (!Number.isInteger(nutrient?.id) || !nutrient.name || !allowedUnits.has(unit)) continue
    if (!Number.isFinite(amount) || amount < 0) continue
    const code = String(nutrient.id)
    if (values.has(code)) throw new Error('Duplicate FDC nutrient')
    values.set(code, { code, name: nutrient.name, unit, amount })
  }
  if (!values.size) return null
  const grams = item.servingSize
  const portions = item.servingSizeUnit?.toLowerCase() === 'g' && Number.isFinite(grams) && grams > 0
    ? [{ label: item.householdServingFullText?.trim() || '1 serving', grams }] : []
  return { source: 'USDA', sourceId: String(item.fdcId), name: item.description,
    category: item.brandedFoodCategory ?? item.foodCategory?.description ?? item.dataType,
    brand: item.brandOwner ?? null, portions, values: [...values.values()] }
}

export async function fetchLongTail(query, key, request = fetch) {
  async function post(path, body) {
    const response = await request('https://api.nal.usda.gov/fdc/v1/' + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': key },
      body: JSON.stringify(body), signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) throw new Error('FoodData Central unavailable')
    return response.json()
  }
  const search = await post('foods/search', { query, dataType: ['Branded', 'Survey (FNDDS)'], pageSize: 5 })
  const fdcIds = search.foods.map(food => food.fdcId)
  if (!fdcIds.length) return []
  return (await post('foods', { fdcIds, format: 'full' })).map(normalizeFood).filter(Boolean)
}

// Only fill missing records. Bulk releases own their existing values.
export async function cacheFoods(db, foods) {
  return db.$transaction(async tx => {
    const ids = []
    for (const { portions, values, ...food } of foods) {
      const { count } = await tx.food.createMany({ data: [food], skipDuplicates: true })
      const { id } = await tx.food.findUniqueOrThrow({
        where: { source_sourceId: { source: food.source, sourceId: food.sourceId } }, select: { id: true },
      })
      ids.push(id)
      if (!count) continue
      await tx.nutrient.createMany({ data: values.map(({ code, name, unit }) => ({ code, name, unit })), skipDuplicates: true })
      const definitions = await tx.nutrient.findMany({ where: { code: { in: values.map(v => v.code) } } })
      const units = new Map(definitions.map(n => [n.code, n.unit]))
      await tx.foodNutrient.createMany({ data: values.filter(v => units.get(v.code) === v.unit)
        .map(v => ({ foodId: id, code: v.code, amount: v.amount, source: 'FDC ' + food.sourceId })) })
      if (portions.length) await tx.foodPortion.createMany({ data: portions.map(p => ({ ...p, foodId: id })) })
    }
    return ids
  }, { timeout: 20000 })
}
