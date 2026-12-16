import request from 'supertest'
import { APIKeyScope } from '../../src/entities/api-key.js'
import { GlobalContext } from '../../src/lib/routing/context.js'
import { decodeParamsMiddleware } from '../../src/middleware/decode-params-middleware.js'
import createAPIKeyAndToken from '../utils/createAPIKeyAndToken.js'

describe('Decode params middleware', () => {
  it('should return a 400 for malformed percent-encoding', async () => {
    const [, token] = await createAPIKeyAndToken([APIKeyScope.READ_LEADERBOARDS])

    const res = await request(app)
      .get('/v1/leaderboards/%BD%C5/entries')
      .auth(token, { type: 'bearer' })
      .expect(400)

    expect(res.body).toStrictEqual({ message: 'Invalid URL encoding' })
  })

  it('should rethrow errors that are not URIError', async () => {
    const ctx = {
      params: Object.defineProperty({}, 'id', {
        enumerable: true,
        get() {
          throw new Error('boom')
        },
      }),
    } as unknown as GlobalContext

    await expect(decodeParamsMiddleware(ctx, async () => {})).rejects.toThrow('boom')
  })
})
