import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import {
  randomUUID,
} from 'crypto';
import type {
  Request,
  Response,
} from 'express';

type ErrorPayload = {
  code?: unknown;
  message?: unknown;
  fieldErrors?: unknown;
  requestId?: unknown;
};

function objectPayload(
  value: unknown,
): ErrorPayload | undefined {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value)
  ) {
    return undefined;
  }

  return value as ErrorPayload;
}

function defaultCode(
  status: number,
): string {
  switch (status) {
    case HttpStatus.BAD_REQUEST:
      return 'BAD_REQUEST';
    case HttpStatus.UNAUTHORIZED:
      return 'AUTHENTICATION_REQUIRED';
    case HttpStatus.FORBIDDEN:
      return 'FORBIDDEN';
    case HttpStatus.NOT_FOUND:
      return 'NOT_FOUND';
    case HttpStatus.CONFLICT:
      return 'CONFLICT';
    case HttpStatus.UNPROCESSABLE_ENTITY:
      return 'VALIDATION_ERROR';
    case HttpStatus.TOO_MANY_REQUESTS:
      return 'RATE_LIMITED';
    default:
      return status >= 500
        ? 'INTERNAL_SERVER_ERROR'
        : 'REQUEST_FAILED';
  }
}

function defaultMessage(
  status: number,
): string {
  switch (status) {
    case HttpStatus.BAD_REQUEST:
      return 'The request could not be completed.';
    case HttpStatus.UNAUTHORIZED:
      return 'Authentication is required.';
    case HttpStatus.FORBIDDEN:
      return 'You do not have permission to perform this action.';
    case HttpStatus.NOT_FOUND:
      return 'The requested resource was not found.';
    case HttpStatus.CONFLICT:
      return 'The request conflicts with the current state.';
    case HttpStatus.UNPROCESSABLE_ENTITY:
      return 'Some fields need attention.';
    case HttpStatus.TOO_MANY_REQUESTS:
      return 'Too many requests. Please try again shortly.';
    default:
      return status >= 500
        ? 'Something went wrong on our side.'
        : 'The request could not be completed.';
  }
}

function readMessage(
  payload: ErrorPayload | undefined,
  status: number,
): string {
  const value = payload?.message;

  if (
    typeof value === 'string' &&
    value.trim()
  ) {
    return value.trim();
  }

  if (Array.isArray(value)) {
    const first = value.find(
      (item): item is string =>
        typeof item === 'string' &&
        Boolean(item.trim()),
    );

    if (first) {
      return first.trim();
    }
  }

  return defaultMessage(status);
}

@Catch()
export class GlobalHttpExceptionFilter
  implements ExceptionFilter
{
  private readonly logger =
    new Logger(
      GlobalHttpExceptionFilter.name,
    );

  catch(
    exception: unknown,
    host: ArgumentsHost,
  ) {
    const http =
      host.switchToHttp();

    const request =
      http.getRequest<Request>();

    const response =
      http.getResponse<Response>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const raw =
      exception instanceof HttpException
        ? exception.getResponse()
        : undefined;

    const payload =
      typeof raw === 'string'
        ? {
            message: raw,
          }
        : objectPayload(raw);

    const requestHeader =
      request.headers['x-request-id'];

    const suppliedRequestId =
      Array.isArray(requestHeader)
        ? requestHeader[0]
        : requestHeader;

    const requestId =
      typeof suppliedRequestId ===
        'string' &&
      suppliedRequestId.trim()
        ? suppliedRequestId.trim()
        : randomUUID();

    const code =
      typeof payload?.code ===
        'string' &&
      payload.code.trim()
        ? payload.code.trim()
        : defaultCode(status);

    const body: {
      code: string;
      message: string;
      fieldErrors?: unknown;
      requestId: string;
    } = {
      code,
      message: readMessage(
        payload,
        status,
      ),
      requestId,
    };

    if (
      payload?.fieldErrors &&
      typeof payload.fieldErrors ===
        'object' &&
      !Array.isArray(
        payload.fieldErrors,
      )
    ) {
      body.fieldErrors =
        payload.fieldErrors;
    }

    response.setHeader(
      'x-request-id',
      requestId,
    );

    if (status >= 500) {
      const detail =
        exception instanceof Error
          ? exception.stack ??
            exception.message
          : String(exception);

      this.logger.error(
        `${request.method} ${request.originalUrl} requestId=${requestId}`,
        detail,
      );
    }

    response.status(status).json(body);
  }
}
