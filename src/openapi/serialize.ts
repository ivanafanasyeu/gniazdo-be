import type { OpenAPIObject } from '@nestjs/swagger';

/** openapi.json is excluded from oxfmt (.oxfmtrc.json): this is its only formatter. */
export function serializeOpenApi(document: OpenAPIObject): string {
	return `${JSON.stringify(document, null, '\t')}\n`;
}
