import type Koa from 'koa'
import { corsMiddleware } from './cors-middleware.js'
import { devDataMiddleware } from './dev-data-middleware.js'
import { errorMiddleware } from './error-middleware.js'
import { helmetMiddleware } from './helmet-middleware.js'
import { httpTracingMiddleware } from './http-tracing-middleware.js'
import { loggerMiddleware } from './logger-middleware.js'
import { requestContextMiddleware } from './request-context-middleware.js'
import { trailingSlashMiddleware } from './trailing-slash-middleware.js'

// composed into one layer so the chain is one span, not one per middleware
export function frameworkMiddleware({ isTest }: { isTest: boolean }): Koa.Middleware {
  const middleware = [
    trailingSlashMiddleware,
    ...(isTest ? [] : [loggerMiddleware]),
    errorMiddleware,
    ...(isTest ? [] : [httpTracingMiddleware]),
    helmetMiddleware,
    corsMiddleware,
    devDataMiddleware,
    requestContextMiddleware,
  ]

  return function frameworkMiddleware(ctx, next) {
    return middleware.reduceRight(
      (downstream: Koa.Next, layer) => () => layer(ctx, downstream),
      next,
    )()
  }
}
