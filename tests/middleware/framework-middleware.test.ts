import Koa from 'koa'
import request from 'supertest'
import { frameworkMiddleware } from '../../src/middleware/framework-middleware.js'

function buildApp(isTest = false) {
  const app = new Koa()
  app.context.em = em
  app.use(frameworkMiddleware({ isTest }))
  return app
}

describe('frameworkMiddleware', () => {
  it('registers the whole chain as a single Koa layer', () => {
    const app = buildApp()
    expect(app.middleware).toHaveLength(1)
  })

  it('returns the error status from a downstream throw', async () => {
    const app = buildApp()
    app.use((ctx) => ctx.throw(418, 'teapot'))

    const res = await request(app.callback()).get('/').expect(418)
    expect(res.body.message).toBe('teapot')
  })

  it('logs the request and the response', async () => {
    const spy = vi.spyOn(console, 'info').mockImplementation(() => {})
    const app = buildApp()
    app.use((ctx) => {
      ctx.status = 200
    })

    await request(app.callback()).get('/health').expect(200)

    expect(spy).toHaveBeenCalledWith('--> GET /health')
    await vi.waitFor(() => {
      expect(spy.mock.calls.map(([line]) => line)).toContain('<-- GET /health 200')
    })
    spy.mockRestore()
  })

  it('does not log when isTest is true', async () => {
    const spy = vi.spyOn(console, 'info').mockImplementation(() => {})
    const app = buildApp(true)
    app.use((ctx) => {
      ctx.status = 200
    })

    await request(app.callback()).get('/health').expect(200)

    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })
})
