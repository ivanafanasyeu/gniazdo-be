import { cellSize, snapToCells } from './map-grid.js';
import { bboxSchema, checkBboxSize, zoomSchema } from './map.schemas.js';

describe('bboxSchema', () => {
	it('reads west,south,east,north', () => {
		expect(bboxSchema.parse('20.85, 52.1,21.27,52.37')).toEqual({
			west: 20.85,
			south: 52.1,
			east: 21.27,
			north: 52.37,
		});
	});

	it.each([
		'',
		'1,2,3',
		'1,2,3,4,5',
		'a,2,3,4',
		'1,,3,4',
		'-181,0,1,1',
		'0,-91,1,1',
		'2,0,1,1',
		'0,2,1,1',
		'170,0,-170,1',
	])('refuses %j', (value) => {
		expect(bboxSchema.safeParse(value).success).toBe(false);
	});
});

describe('zoomSchema', () => {
	it('takes whole zooms 0 to 22', () => {
		expect(zoomSchema.parse('0')).toBe(0);
		expect(zoomSchema.parse('22')).toBe(22);
		for (const value of ['-1', '23', '12.5', 'x']) {
			expect(zoomSchema.safeParse(value).success).toBe(false);
		}
	});
});

describe('grid', () => {
	it('has a quarter-tile cell', () => {
		expect(cellSize(0)).toBe(90);
		expect(cellSize(10)).toBeCloseTo(0.0879, 4);
	});

	it('snaps a box out to whole cells, within the world', () => {
		expect(snapToCells({ west: 1.2, south: -0.5, east: 3.1, north: 0.2 }, 1)).toEqual({
			west: 1,
			south: -1,
			east: 4,
			north: 1,
		});
		expect(snapToCells({ west: -179, south: -89, east: 179, north: 89 }, 90)).toEqual({
			west: -180,
			south: -90,
			east: 180,
			north: 90,
		});
	});

	it('refuses a box much bigger than the screen at its zoom', () => {
		const poland = { west: 14.07, south: 49.0, east: 24.15, north: 54.84 };
		expect(checkBboxSize({ bbox: poland, zoom: 5 })).toBe(true);
		expect(checkBboxSize({ bbox: poland, zoom: 6 })).toBe(true);
		expect(checkBboxSize({ bbox: poland, zoom: 10 })).toBe(false);
	});
});
