import { init as initSentry } from '@sentry/node'
import { setAsyncLocalStorageAsyncContextStrategy } from '@sentry/node-core/light'
import { scrubEvent } from './scrubEvent.js'

// needed for scope isolation
export function enableSentryScopeIsolation() {
  setAsyncLocalStorageAsyncContextStrategy()
}

if (process.env.NODE_ENV !== 'test') {
  initSentry({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.SENTRY_ENV,
    release: process.env.SENTRY_RELEASE,
    maxValueLength: 4096,
    skipOpenTelemetrySetup: true,
    beforeSend: scrubEvent,
  })

  enableSentryScopeIsolation()
}
