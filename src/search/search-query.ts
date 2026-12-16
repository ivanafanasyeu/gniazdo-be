const HOUSE_NUMBER = /^\d+[a-z]?(\/\d+[a-z]?)?$/i;

export interface SearchQuery {
	words: string[];
	houseNumbers: string[];
}

export function parseSearchQuery(text: string): SearchQuery {
	const words = text.split(/[\s,.;()]+/).filter(Boolean);
	// Addresses are stored without it: "ul. Złota 44" is "Złota 44".
	if (words.length > 1 && /^(ul|ulica)$/i.test(words[0])) words.shift();
	return {
		words,
		houseNumbers: words.filter((word) => HOUSE_NUMBER.test(word)).map((word) => word.toLowerCase()),
	};
}
