import { Next } from 'koa'
import { GlobalContext } from '../lib/routing/context.js'

export async function decodeParamsMiddleware(ctx: GlobalContext, next: Next) {
  for (const param in ctx.params) {
    try {
      ctx.params[param] = decodeURIComponent(ctx.params[param])
    } catch (err) {
      if (err instanceof URIError) {
        return ctx.throw(400, 'Invalid URL encoding')
      }
      throw err
    }
  }
  await next()
}
