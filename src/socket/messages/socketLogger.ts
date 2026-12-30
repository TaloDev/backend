import { setTraceAttributes } from '@hyperdx/node-opentelemetry'
import { IncomingMessage } from 'http'
import SocketConnection from '../socketConnection.js'
import { heartbeatMessage, SocketMessageResponse } from './socketMessage.js'

function canLog(): boolean {
  return process.env.NODE_ENV !== 'test'
}

function getSize(message: string): string {
  return Buffer.byteLength(message).toString()
}

const statsIntervalMs = 30_000

let requests = 0
let responses = 0

export function flushSocketStats() {
  if (requests === 0 && responses === 0) {
    return
  }

  console.info(`Processed socket requests: ${requests}`)
  console.info(`Processed socket responses: ${responses}`)

  requests = 0
  responses = 0
}

/* v8 ignore start -- only runs outside tests @preserve */
if (canLog()) {
  const timer = setInterval(flushSocketStats, statsIntervalMs)
  timer.unref()
  process.on('exit', flushSocketStats)
}
/* v8 ignore stop -- @preserve */

export function logRequest(conn: SocketConnection, message: string) {
  if (!canLog() || message === heartbeatMessage) {
    return
  }

  let req = ''
  try {
    const jsonStr =
      conn.verifyRequests && message.includes('\n')
        ? message.slice(message.indexOf('\n') + 1)
        : message
    req = JSON.parse(jsonStr).req ?? 'unknown'
  } catch {
    req = 'unknown'
  } finally {
    setTraceAttributes({
      'socket.ip': conn.getRemoteAddress(),
      'socket.message.req': req,
      'socket.message.size': getSize(message),
    })

    requests++
  }
}

export function logResponse(conn: SocketConnection, res: SocketMessageResponse, message: string) {
  if (!canLog()) {
    return
  }

  setTraceAttributes({
    'socket.ip': conn.getRemoteAddress(),
    'socket.message.res': res,
    'socket.message.size': getSize(message),
  })

  responses++
}

export function getClientAddress(req: IncomingMessage) {
  const forwarded = String(req.headers['x-forwarded-for'] ?? '')
    .split(',')[0]
    .trim()
  return forwarded || req.socket.remoteAddress || ''
}

export function traceConnection(req: IncomingMessage) {
  if (!canLog()) {
    return
  }

  setTraceAttributes({
    'socket.ip': getClientAddress(req),
  })
}
