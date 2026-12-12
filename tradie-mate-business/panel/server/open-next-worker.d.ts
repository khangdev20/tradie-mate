declare module '*.open-next/next-adapter.js' {
  const next: { fetch(request: Request, env: object, ctx: import('@cloudflare/workers-types').ExecutionContext): Promise<Response> }
  export default next
}
