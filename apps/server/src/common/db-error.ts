/**
 * 从数据库错误中取 PostgreSQL 错误码。
 *
 * Drizzle 1.0 会把 pg 抛出的错误包成 DrizzleQueryError，原始错误码在 cause 上，
 * 所以既要看 error.code，也要看 error.cause.code。
 */
export function getDbErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined

  const direct = (error as { code?: unknown }).code
  if (typeof direct === "string") return direct

  const cause = (error as { cause?: unknown }).cause
  if (typeof cause === "object" && cause !== null) {
    const causeCode = (cause as { code?: unknown }).code
    if (typeof causeCode === "string") return causeCode
  }
  return undefined
}
