declare module 'hono' {
  interface ContextVariableMap {
    ownerId: string
    /** How the caller signed in: a user session (JWT), an agent's API key, or the dev key. */
    authKind: 'session' | 'apiKey' | 'dev'
  }
}

export {}
