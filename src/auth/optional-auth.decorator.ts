import { Authenticate } from '@nestjs/authentication';
import { applyDecorators } from '@nestjs/common';
import { ApiSecurity } from '@nestjs/swagger';

import { SESSION_SECURITY } from '../openapi/openapi.document.js';

/** Anonymous allowed (`@CurrentUser()` is then `null`), unlike `@Public()`, which never loads the user. */
export function OptionalAuth() {
	return applyDecorators(
		Authenticate({ optional: true }),
		ApiSecurity(SESSION_SECURITY),
		ApiSecurity({}),
	);
}
