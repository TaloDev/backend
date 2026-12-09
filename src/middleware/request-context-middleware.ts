import { RequestContext } from '@mikro-orm/mysql'
import { Context, Next } from 'koa'
import { retryOnDeadlock } from '../lib/database/retryOnDeadlock.js'

export async function requestContextMiddleware(ctx: Context, next: Next): Promise<void> {
  await retryOnDeadlock(() => RequestContext.create(ctx.em, next))
}
