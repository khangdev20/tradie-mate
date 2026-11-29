import { FastifyInstance } from 'fastify'
import { requireAuth } from '../../middleware/auth.middleware'
import { db } from '../../config/db'
import { customers } from '../../db/schema/customers'
import { jobs } from '../../db/schema/jobs'
import { eq, and, ilike, or, desc, ne, sql } from 'drizzle-orm'
import { z } from 'zod'
import { AppError } from '../../utils/errors'

const listQuery = z.object({
  search: z.string().trim().optional(),
  filter: z.enum(['all', 'on_app', 'not_invited']).default('all'),
})

const customerInput = z.object({
  name: z.string().trim().min(1, 'Name is required.'),
  phone: z.string().trim().min(1, 'Phone is required.').max(20),
  email: z.string().trim().max(255).nullish(),
  address: z.string().trim().nullish(),
  suburb: z.string().trim().nullish(),
  state: z.string().trim().max(3).nullish(),
  postcode: z.string().trim().max(4).nullish(),
  notes: z.string().nullish(),
})
const customerPatch = customerInput.partial()
const customerId = z.string().uuid()

export async function customerRoutes(fastify: FastifyInstance) {
  fastify.get('/', { preHandler: [requireAuth] }, async (request) => {
    const query = listQuery.safeParse(request.query)
    if (!query.success) {
      throw new AppError(query.error.issues[0].message, 400, 'VALIDATION_ERROR')
    }

    const { search, filter } = query.data
    const conditions = [eq(customers.tradieId, request.tradie.id)]

    if (search) {
      const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`
      conditions.push(or(
        ilike(customers.name, pattern),
        ilike(customers.phone, pattern),
        ilike(customers.suburb, pattern),
      )!)
    }

    // Placeholder until customers have a real invite or app-link flag.
    if (filter === 'not_invited') conditions.push(eq(customers.source, 'MANUAL'))
    if (filter === 'on_app') conditions.push(ne(customers.source, 'MANUAL'))

    const customerList = await db
      .select({
        id: customers.id,
        name: customers.name,
        phone: customers.phone,
        email: customers.email,
        suburb: customers.suburb,
        state: customers.state,
        totalJobs: customers.totalJobs,
        totalSpentCents: customers.totalSpentCents,
        lastJobAt: customers.lastJobAt,
        source: customers.source,
      })
      .from(customers)
      .where(and(...conditions))
      .orderBy(sql`${desc(customers.lastJobAt)} nulls last`, customers.name)

    return { success: true, data: { customers: customerList } }
  })

  fastify.get<{ Params: { id: string } }>('/:id', { preHandler: [requireAuth] }, async (request) => {
    const { id } = request.params
    const tradieId = request.tradie.id
    if (!customerId.safeParse(id).success) {
      throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND')
    }

    const [customer] = await db
      .select()
      .from(customers)
      .where(and(eq(customers.id, id), eq(customers.tradieId, tradieId)))
      .limit(1)

    if (!customer) {
      throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND')
    }

    const customerJobs = await db
      .select()
      .from(jobs)
      .where(and(eq(jobs.customerId, id), eq(jobs.tradieId, tradieId)))
      .orderBy(desc(jobs.createdAt))

    return { success: true, data: { ...customer, jobs: customerJobs } }
  })

  fastify.patch<{ Params: { id: string } }>('/:id', { preHandler: [requireAuth] }, async (request) => {
    const { id } = request.params
    if (!customerId.safeParse(id).success) {
      throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND')
    }

    const body = customerPatch.safeParse(request.body)
    if (!body.success) {
      throw new AppError(body.error.issues[0].message, 400, 'VALIDATION_ERROR')
    }

    const [customer] = await db
      .update(customers)
      .set({ ...body.data, updatedAt: new Date() })
      .where(and(eq(customers.id, id), eq(customers.tradieId, request.tradie.id)))
      .returning()

    if (!customer) {
      throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND')
    }

    return { success: true, data: customer }
  })

  fastify.post('/', { preHandler: [requireAuth] }, async (request, reply) => {
    const body = customerInput.safeParse(request.body)
    if (!body.success) {
      throw new AppError(body.error.issues[0].message, 400, 'VALIDATION_ERROR')
    }

    const [customer] = await db
      .insert(customers)
      .values({ ...body.data, tradieId: request.tradie.id })
      .returning()

    return reply.status(201).send({ success: true, data: customer })
  })
}
