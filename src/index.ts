import 'dotenv/config'
import './lib/tracing/sentry-instrument.js'
import './lib/tracing/enable-tracing.js'
import './lib/docs/docs-registry.js'
import { bodyParser } from '@koa/bodyparser'
import { EntityManager } from '@mikro-orm/mysql'
import { secondsToMilliseconds } from 'date-fns'
import { createServer } from 'http'
import Koa from 'koa'
import compress from 'koa-compress'
import { configureAdminAPIRoutes } from './config/admin-api-routes.js'
import { configureAPIRoutes } from './config/api-routes.js'
import { configureProtectedRoutes } from './config/protected-routes.js'
import { initProviders } from './config/providers.js'
import { configurePublicRoutes } from './config/public-routes.js'
import { trustedProxyHops } from './lib/proxy/trustedProxyHops.js'
import { frameworkMiddleware } from './middleware/framework-middleware.js'
import { limiterMiddleware } from './middleware/limiter-middleware.js'
import Socket from './socket/index.js'
import { setSocketInstance } from './socket/socketRegistry.js'

const isTest = process.env.NODE_ENV === 'test'

export default async function init() {
  const app = new Koa()
  app.proxy = process.env.NO_PROXY !== '1'
  app.maxIpsCount = trustedProxyHops()

  await initProviders(app, isTest)

  app.use(frameworkMiddleware({ isTest }))
  app.use(bodyParser({ parsedMethods: ['POST', 'PUT', 'PATCH', 'DELETE'] }))
  app.use(limiterMiddleware)
  app.use(compress())

  configurePublicRoutes(app)
  configureProtectedRoutes(app)
  configureAPIRoutes(app)
  configureAdminAPIRoutes(app)

  const server = createServer(
    {
      connectionsCheckingInterval: secondsToMilliseconds(5),
      headersTimeout: secondsToMilliseconds(10),
      requestTimeout: secondsToMilliseconds(20),
      keepAliveTimeout: secondsToMilliseconds(30),
    },
    app.callback(),
  )

  const socket = new Socket(server, (app.context.em as EntityManager).fork())
  app.context.wss = socket
  setSocketInstance(socket)

  if (!isTest) {
    server.listen(80, () => console.info('Listening on port 80'))
  }

  return app
}

if (!isTest) {
  void init()
}
