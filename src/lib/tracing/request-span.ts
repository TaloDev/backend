import type { Span } from '@opentelemetry/api'
import type { IncomingMessage } from 'node:http'

const requestSpans = new WeakMap<IncomingMessage, Span>()

export function setRequestSpan(request: IncomingMessage, span: Span) {
  requestSpans.set(request, span)
}

export function getRequestSpan(request: IncomingMessage): Span | undefined {
  return requestSpans.get(request)
}
