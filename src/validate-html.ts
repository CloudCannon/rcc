import { type Token, Tokenizer } from "parse5";

/** Count each opening tag, closing tag and URL attribute. */
function countMarkup(html: string): Map<string, number> {
	const counts = new Map<string, number>();
	const count = (item: string) => counts.set(item, (counts.get(item) ?? 0) + 1);
	const ignore = () => {};

	// Tokens rather than a parsed tree: the parser would repair a missing tag.
	const tokenizer = new Tokenizer(
		{},
		{
			onStartTag(token: Token.TagToken) {
				count(`<${token.tagName}>`);
				for (const { name, value } of token.attrs) {
					if (name === "href" || name === "src") count(`${name}="${value}"`);
				}
			},
			onEndTag: (token: Token.TagToken) => count(`</${token.tagName}>`),
			onComment: ignore,
			onDoctype: ignore,
			onEof: ignore,
			onCharacter: ignore,
			onNullCharacter: ignore,
			onWhitespaceCharacter: ignore,
		},
	);
	tokenizer.write(html, true);
	return counts;
}

/** Describe where a translation's tags, links or image sources differ from its source. */
export function validateHtml(original: string, translated: string): string[] {
	const before = countMarkup(original);
	const after = countMarkup(translated);
	return [...new Set([...before.keys(), ...after.keys()])].flatMap((item) => {
		const expected = before.get(item) ?? 0;
		const actual = after.get(item) ?? 0;
		if (expected === actual) return [];
		return [
			`${item}: ${expected} in the original, ${actual} in the translation`,
		];
	});
}
