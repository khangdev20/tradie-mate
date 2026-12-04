import { AsyncLocalStorage } from 'node:async_hooks'

const tenant = new AsyncLocalStorage<{ orgId?: string }>()
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const setLocal = "select set_config('app.current_org_id', $1, true)"

export function requestTenantScope<T>(run: () => T): T {
  return tenant.run({}, run)
}

export function withTenant<T>(orgId: string, run: () => T): T {
  if (!uuid.test(orgId)) throw new Error('Invalid organisation context')
  return tenant.run({ orgId }, run)
}

export function bindTenant(orgId: string): void {
  if (!uuid.test(orgId)) throw new Error('Invalid organisation context')
  const scope = tenant.getStore()
  if (!scope) return
  if (scope.orgId && scope.orgId !== orgId) throw new Error('Organisation context changed during a request')
  scope.orgId = orgId
}

/**
 * Drizzle uses postgres.js unsafe()/values() for statements and begin() for
 * explicit transactions. Pin individual scoped statements as well, so callers
 * can release the connection before performing HTTP, storage or queue work.
 */
export function tenantSql<Client extends { unsafe: Function; begin: Function }>(pool: Client): Client {
  return new Proxy(pool, {
    get(target, property, receiver) {
      if (property === 'unsafe') {
        return (query: string, parameters?: unknown[], options?: unknown) => {
          const orgId = tenant.getStore()?.orgId
          if (!orgId) return target.unsafe(query, parameters, options)
          const run = (values: boolean) => target.begin(async (connection: Client) => {
            await connection.unsafe(setLocal, [orgId])
            const pending = connection.unsafe(query, parameters, options)
            return values ? pending.values() : pending
          })
          return {
            then: (resolve: (data: unknown) => unknown, reject: (error: unknown) => unknown) => run(false).then(resolve, reject),
            values: () => run(true),
          }
        }
      }
      if (property === 'begin') {
        return (first: string | ((connection: Client) => unknown), second?: (connection: Client) => unknown) => {
          const orgId = tenant.getStore()?.orgId
          const callback = typeof first === 'function' ? first : second!
          const run = async (connection: Client) => {
            if (orgId) await connection.unsafe(setLocal, [orgId])
            return callback(connection)
          }
          return typeof first === 'string' ? target.begin(first, run) : target.begin(run)
        }
      }
      return Reflect.get(target, property, receiver)
    },
  })
}
