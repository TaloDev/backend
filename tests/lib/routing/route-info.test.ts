import { isHealthCheckRoute } from '../../../src/lib/routing/route-info.js'

const cases: Array<[string, string | undefined, string | undefined, boolean]> = [
  ['public health', 'GET', '/public/health', true],
  ['public health with query', 'GET', '/public/health?body=1', true],
  ['api health', 'GET', '/v1/health-check', true],
  ['api health with query', 'GET', '/v1/health-check?body=1', true],
  ['non-GET public health', 'POST', '/public/health', false],
  ['unrelated public path', 'GET', '/public/health-check', false],
  ['unrelated api path', 'GET', '/v1/health-check/extra', false],
  ['missing method', undefined, '/public/health', false],
  ['missing path', 'GET', undefined, false],
]

describe('isHealthCheckRoute', () => {
  it.each(cases)('should return %s for %s %s', (_name, method, path, expected) => {
    expect(isHealthCheckRoute(method, path)).toBe(expected)
  })
})
