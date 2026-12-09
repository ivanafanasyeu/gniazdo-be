import type { INestApplication } from '@nestjs/common';
import { SwaggerModule } from '@nestjs/swagger';

import { setupOpenApi } from './openapi.document.js';

describe('setupOpenApi', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('does not publish the spec in production', () => {
		const setup = vi.spyOn(SwaggerModule, 'setup').mockImplementation(() => undefined);
		setupOpenApi({} as INestApplication, 'production');
		expect(setup).not.toHaveBeenCalled();
	});

	it('serves UI and JSON under /api/docs elsewhere', () => {
		const setup = vi.spyOn(SwaggerModule, 'setup').mockImplementation(() => undefined);
		setupOpenApi({} as INestApplication, 'development');
		expect(setup).toHaveBeenCalledWith('api/docs', expect.anything(), expect.any(Function), {
			jsonDocumentUrl: 'api/docs-json',
		});
	});
});
