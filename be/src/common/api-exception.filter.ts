import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();
    const status = exception instanceof HttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;
    const exceptionResponse = exception instanceof HttpException ? exception.getResponse() : null;
    const rawMessage = typeof exceptionResponse === 'object' && exceptionResponse !== null && 'message' in exceptionResponse
      ? exceptionResponse.message
      : typeof exceptionResponse === 'string'
        ? exceptionResponse
        : status === HttpStatus.INTERNAL_SERVER_ERROR
          ? 'Lỗi máy chủ nội bộ'
          : 'Yêu cầu không hợp lệ';
    const message = typeof rawMessage === 'string'
      ? rawMessage
      : Array.isArray(rawMessage)
        ? rawMessage.filter((item): item is string => typeof item === 'string')
        : ['Yêu cầu không hợp lệ'];

    response.status(status).json({
      statusCode: status,
      message,
      error: status >= 500 ? 'Internal Server Error' : HttpStatus[status],
      path: request.url,
      timestamp: new Date().toISOString(),
    });
  }
}
