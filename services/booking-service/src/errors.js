/** Lỗi có mã HTTP. 4xx = lỗi nghiệp vụ/dữ liệu, 502/503/504 = lỗi hạ tầng. */
export class HttpError extends Error {
  constructor(statusCode, message, code = undefined) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

const REASONS = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  410: 'Gone',
  422: 'Unprocessable Entity',
  500: 'Internal Server Error',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
};

export function errorBody(statusCode, message, path, code) {
  return {
    statusCode,
    error: REASONS[statusCode] ?? 'Error',
    message,
    ...(code ? { code } : {}),
    path,
    timestamp: new Date().toISOString(),
  };
}

// Express nhận middleware xử lý lỗi nhờ đủ 4 tham số.
// eslint-disable-next-line no-unused-vars
export function errorHandler(error, req, res, _next) {
  if (error instanceof HttpError) {
    res.status(error.statusCode).json(errorBody(error.statusCode, error.message, req.originalUrl, error.code));
    return;
  }
  if (error?.type === 'entity.parse.failed') {
    res.status(400).json(errorBody(400, 'Body JSON không hợp lệ', req.originalUrl));
    return;
  }
  console.error(JSON.stringify({ level: 'error', requestId: req.id, message: error?.message, stack: error?.stack }));
  res.status(500).json(errorBody(500, 'Lỗi không mong muốn', req.originalUrl));
}
