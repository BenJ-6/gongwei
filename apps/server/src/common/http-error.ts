/** 带 HTTP 状态码和业务错误码的异常，由全局 onError 统一转成响应体。 */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = "HttpError"
  }
}
