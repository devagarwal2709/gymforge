import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { cacheFoods, fetchLongTail } from '../foods/fdc.js'

const router = Router()
const querySchema = z.object({ q: z.string().trim().min(2).max(80), online: z.literal('1').optional() })
const include = { nutrients: { include: { nutrient: true }, orderBy: { code: 'asc' } }, portions: { orderBy: { label: 'asc' } } }
const recent = new Map()
const pending = new Map()

async function longTail(query, key) {
  const cached = recent.get(query)
  if (cached && cached.until > Date.now()) return cached.ids
  if (pending.has(query)) return pending.get(query)
  if (pending.size >= 4) throw new Error('Search busy')
  const work = fetchLongTail(query, key).then(foods => cacheFoods(prisma, foods))
  pending.set(query, work)
  try {
    const ids = await work
    if (recent.size >= 128) recent.delete(recent.keys().next().value)
    recent.set(query, { ids, until: Date.now() + 3600000 })
    return ids
  } finally { pending.delete(query) }
}

router.get('/', async (req, res, next) => {
  try {
    const { q, online } = querySchema.parse(req.query)
    // Escape LIKE wildcards so searches always match literal text.
    const literal = q.replace(/[\\%_]/g, char => '\\' + char)
    const pattern = '%' + literal + '%'
    const local = await prisma.$queryRaw`SELECT id FROM foods WHERE name ILIKE ${pattern}
      ORDER BY (lower(name)=lower(${q})) DESC,
      (lower(${q}) = ANY(regexp_split_to_array(lower(name), '[^[:alnum:]]+'))) DESC,
      (source='GymForge India') DESC,
      (name ILIKE ${literal + '%'}) DESC, length(name), name, id LIMIT 20`
    const ids = local.map(f => f.id)
    let live = 'unused'
    if (online || !ids.length) {
      live = 'disabled'
      if (process.env.FDC_API_KEY) {
        try {
          const extra = await longTail(q.toLowerCase(), process.env.FDC_API_KEY)
          ids.push(...extra.filter(id => !ids.includes(id)))
          live = 'available'
        } catch { live = 'unavailable' }
      }
    }
    const rows = await prisma.food.findMany({ where: { id: { in: ids } }, include })
    const byId = new Map(rows.map(food => [food.id, food]))
    res.json({ foods: ids.map(id => byId.get(id)).filter(Boolean), live })
  } catch (err) { next(err) }
})

export default router
