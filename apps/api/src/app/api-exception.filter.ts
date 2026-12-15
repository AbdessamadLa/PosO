import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
  };
  timestamp: string;
}

interface HttpResponse {
  status(code: number): { json(body: unknown): void };
}

/**
 * Minimal Phase 2 error envelope. Domain error codes and request IDs will be
 * added with the authentication/API conventions in Phase 3.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<HttpResponse>();
    const isHttpException = exception instanceof HttpException;
    const status = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;
    const body = isHttpException ? exception.getResponse() : undefined;
    const message =
      typeof body === 'string'
        ? body
        : body &&
            typeof body === 'object' &&
            'message' in body &&
            typeof body.message === 'string'
          ? body.message
          : 'Internal server error';

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    const payload: ApiErrorResponse = {
      error: {
        code:
          status >= HttpStatus.INTERNAL_SERVER_ERROR
            ? 'INTERNAL_ERROR'
            : 'REQUEST_FAILED',
        message,
      },
      timestamp: new Date().toISOString(),
    };

    response.status(status).json(payload);
  }
}
