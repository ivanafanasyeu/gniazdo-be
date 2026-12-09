import { Public as AuthPublic } from '@nestjs/authentication';
import { applyDecorators } from '@nestjs/common';
import { ApiSecurity } from '@nestjs/swagger';

/**
 * Use this, not the package's `@Public()`: it also marks the route anonymous in the OpenAPI spec
 * (`security: [{}]`). Every other route is documented as needing the session cookie.
 */
export function Public() {
	return applyDecorators(AuthPublic(), ApiSecurity({}));
}
