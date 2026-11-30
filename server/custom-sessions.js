import { customSessions } from '../src/lib/customSessions.js'

export async function readCustomSessions(db,userId,date = {}) {
  const rows=await db.customWorkoutEntry.findMany({where:{userId,date,kind:{in:['set','credit']}},select:{id:true,date:true,kind:true,payload:true}})
  return customSessions(rows)
}
