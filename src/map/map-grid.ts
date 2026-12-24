/** Cells a box may span per side; about 4096 px, more than a wide screen at any zoom. */
export const MAX_CELLS_PER_SIDE = 64;

/** A quarter of a 256 px tile: 64 px on screen, about the size of a marker. */
export function cellSize(zoom: number): number {
	return 360 / 2 ** (zoom + 2);
}

export interface Bbox {
	west: number;
	south: number;
	east: number;
	north: number;
}

/** Whole cells, so a view that moves a little still gets the same groups. */
export function snapToCells(bbox: Bbox, cell: number): Bbox {
	return {
		west: Math.max(-180, Math.floor(bbox.west / cell) * cell),
		south: Math.max(-90, Math.floor(bbox.south / cell) * cell),
		east: Math.min(180, Math.ceil(bbox.east / cell) * cell),
		north: Math.min(90, Math.ceil(bbox.north / cell) * cell),
	};
}
