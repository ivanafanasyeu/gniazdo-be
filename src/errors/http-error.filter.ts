import { STATUS_CODES } from 'node:http';

import { AuthenticationError } from '@nestjs/authentication';
import {
	type ArgumentsHost,
	Catch,
	type ExceptionFilter,
	HttpException,
	HttpStatus,
	Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

import { ErrorReporter } from '../observability/error-reporter.js';
import type { ErrorDetail, ErrorResponse } from './error-response.js';

interface HttpExceptionBody {
	message?: string | string[];
	code?: string;
	/** `@nestjs/authentication`'s guard names its code `errorCode`. */
	errorCode?: string;
	details?: ErrorDetail[];
}

/**
 * Unknown errors become a bare 500: the cause is logged and reported, never sent to the client. 4xx
 * are the client's mistake, so they are not reported.
 */
@Catch()
export class HttpErrorFilter implements ExceptionFilter {
	private readonly logger = new Logger(HttpErrorFilter.name);

	constructor(private readonly errors: ErrorReporter) {}

	catch(exception: unknown, host: ArgumentsHost) {
		const http = host.switchToHttp();
		const req = http.getRequest<Request & { id?: string }>();
		const res = http.getResponse<Response>();

		const body = this.toBody(exception);
		if (req.id !== undefined) body.requestId = String(req.id);

		if (body.statusCode >= 500) {
			this.logger.error(exception);
			this.errors.report(exception, { requestId: body.requestId });
		}
		res.status(body.statusCode).json(body);
	}

	private toBody(exception: unknown): ErrorResponse {
		// Thrown by AuthenticationContext.requireUser() and friends outside the guard.
		if (exception instanceof AuthenticationError) {
			const body = this.base(exception.status, exception.message);
			if (exception.code) body.code = exception.code;
			return body;
		}
		if (!(exception instanceof HttpException)) {
			return this.base(HttpStatus.INTERNAL_SERVER_ERROR, 'Internal server error');
		}
		const status = exception.getStatus();
		if (status >= 500) return this.base(status, STATUS_CODES[status] ?? 'Internal server error');

		const response = exception.getResponse();
		if (typeof response === 'string') return this.base(status, response);

		const payload = response as HttpExceptionBody;
		const message = [payload.message ?? exception.message].flat().join('; ');
		const body = this.base(status, message);
		const code = payload.code ?? payload.errorCode;
		if (code) body.code = code;
		if (payload.details) body.details = payload.details;
		return body;
	}

	private base(statusCode: number, message: string): ErrorResponse {
		return { statusCode, error: STATUS_CODES[statusCode] ?? 'Error', message };
	}
}
