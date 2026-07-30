// Minimal ambient types for node:sqlite — @types/node in this project (^20)
// predates its inclusion (added in @types/node 22+), so declare just the
// surface this project actually uses.
declare module 'node:sqlite' {
  export class DatabaseSync {
    constructor(location: string, options?: Record<string, unknown>)
    exec(sql: string): void
    prepare(sql: string): StatementSync
    close(): void
  }
  export class StatementSync {
    run(...params: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint }
    get(...params: unknown[]): Record<string, unknown> | undefined
    all(...params: unknown[]): Record<string, unknown>[]
  }
}
