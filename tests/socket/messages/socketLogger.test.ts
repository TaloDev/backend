import * as otel from '@hyperdx/node-opentelemetry/build/src/otel.js'
import { createServer, IncomingMessage } from 'http'
import { Socket } from 'net'
import { WebSocket } from 'ws'
import TaloSocket from '../../../src/socket/index.js'
import {
  flushSocketStats,
  logRequest,
  logResponse,
  traceConnection,
} from '../../../src/socket/messages/socketLogger.js'
import SocketConnection from '../../../src/socket/socketConnection.js'
import SocketTicket from '../../../src/socket/socketTicket.js'
import createAPIKeyAndToken from '../../utils/createAPIKeyAndToken.js'

describe('Socket logger', () => {
  // hyperdx re-exports otel's function
  const setTraceAttributesMock = vi.spyOn(otel, 'setTraceAttributes')
  const consoleMock = vi.spyOn(console, 'info').mockImplementation(() => undefined)

  beforeAll(() => {
    vi.stubEnv('NODE_ENV', 'production')
  })

  beforeEach(() => {
    flushSocketStats()
    consoleMock.mockReset()
    setTraceAttributesMock.mockReset()
  })

  afterAll(() => {
    vi.unstubAllEnvs()
    setTraceAttributesMock.mockRestore()
    consoleMock.mockRestore()
  })

  async function createSocketConnection(): Promise<[SocketConnection, () => void]> {
    const [apiKey] = await createAPIKeyAndToken([])
    await em.persist(apiKey).flush()

    const ticket = new SocketTicket('')
    ticket.apiKey = apiKey
    ticket.devBuild = false

    const server = createServer()
    server.listen(0)

    const wss = new TaloSocket(server, em)
    // @ts-expect-error null also works
    const ws = new WebSocket(null, [], {})
    const conn = new SocketConnection(wss, ws, ticket, '0.0.0.0')

    return [conn, () => server.close()]
  }

  it('should trace a request', async () => {
    const [conn, cleanup] = await createSocketConnection()
    const message = JSON.stringify({ req: 'v1.fake', data: {} })

    logRequest(conn, message)

    expect(setTraceAttributesMock).toHaveBeenLastCalledWith({
      'socket.ip': '0.0.0.0',
      'socket.message.req': 'v1.fake',
      'socket.message.size': String(message.length),
    })

    cleanup()
  })

  it('should trace a request without valid json', async () => {
    const [conn, cleanup] = await createSocketConnection()
    const message = 'v1.fake'

    logRequest(conn, message)

    expect(setTraceAttributesMock).toHaveBeenLastCalledWith({
      'socket.ip': '0.0.0.0',
      'socket.message.req': 'unknown',
      'socket.message.size': String(message.length),
    })

    cleanup()
  })

  it('should trace a request without a req', async () => {
    const [conn, cleanup] = await createSocketConnection()
    const message = JSON.stringify({ wrong: 'v1.fake' })

    logRequest(conn, message)

    expect(setTraceAttributesMock).toHaveBeenLastCalledWith({
      'socket.ip': '0.0.0.0',
      'socket.message.req': 'unknown',
      'socket.message.size': String(message.length),
    })

    cleanup()
  })

  it('should trace a response', async () => {
    const [conn, cleanup] = await createSocketConnection()
    const message = JSON.stringify({ res: 'v1.players.identify.success', data: {} })

    logResponse(conn, 'v1.players.identify.success', message)

    expect(setTraceAttributesMock).toHaveBeenLastCalledWith({
      'socket.ip': '0.0.0.0',
      'socket.message.res': 'v1.players.identify.success',
      'socket.message.size': String(message.length),
    })

    cleanup()
  })

  it('should trace connections', () => {
    const req = new IncomingMessage(new Socket())
    Object.defineProperty(req.socket, 'remoteAddress', { value: '1.1.1.1' })

    traceConnection(req)

    expect(setTraceAttributesMock).toHaveBeenLastCalledWith({ 'socket.ip': '1.1.1.1' })
  })

  it('should trace the first forwarded address', () => {
    const req = new IncomingMessage(new Socket())
    Object.defineProperty(req.socket, 'remoteAddress', { value: '1.1.1.1' })
    req.headers['x-forwarded-for'] = ' 2.2.2.2 , 3.3.3.3'

    traceConnection(req)

    expect(setTraceAttributesMock).toHaveBeenLastCalledWith({ 'socket.ip': '2.2.2.2' })
  })

  it('should trace an empty address when the request has none', () => {
    const req = new IncomingMessage(new Socket())

    traceConnection(req)

    expect(setTraceAttributesMock).toHaveBeenLastCalledWith({ 'socket.ip': '' })
  })

  it('should report how many requests and responses were handled', async () => {
    const [conn, cleanup] = await createSocketConnection()

    logRequest(conn, JSON.stringify({ req: 'v1.fake', data: {} }))
    logResponse(
      conn,
      'v1.players.identify.success',
      JSON.stringify({ res: 'v1.players.identify.success', data: {} }),
    )

    expect(consoleMock).not.toHaveBeenCalled()

    flushSocketStats()

    expect(consoleMock).toHaveBeenCalledWith('Processed socket requests: 1')
    expect(consoleMock).toHaveBeenCalledWith('Processed socket responses: 1')

    cleanup()
  })

  it('should not report when nothing was handled', async () => {
    flushSocketStats()

    expect(consoleMock).not.toHaveBeenCalled()
  })

  it('should not count heartbeats', async () => {
    const [conn, cleanup] = await createSocketConnection()

    logRequest(conn, 'v1.heartbeat')
    flushSocketStats()

    expect(consoleMock).not.toHaveBeenCalled()

    cleanup()
  })
})
