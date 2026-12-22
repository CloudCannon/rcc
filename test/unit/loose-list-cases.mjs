// [name, a, b, whether they compare equal]. Shared by the CLI's normalizeSourceNode
// and the client's normalizeSource, which needs a browser to run these.
export const looseListCases = [
	[
		"tight and loose items",
		"<ul><li>x</li></ul>",
		"<ul><li><p>x</p></li></ul>",
		true,
	],
	[
		"whitespace between blocks",
		"<ul>\n<li>x</li>\n<li>y</li>\n</ul>",
		"<ul><li><p>x</p></li><li><p>y</p></li></ul>",
		true,
	],
	[
		"inline markup and entities",
		'<ol><li>a &amp; <a href="/x?a=1&amp;b=2">b</a></li></ol>',
		'<ol><li><p>a &amp; <a href="/x?a=1&b=2">b</a></p></li></ol>',
		true,
	],
	[
		"nested lists",
		"<ul><li>x<ul><li>y</li></ul></li></ul>",
		"<ul><li><p>x</p><ul><li><p>y</p></li></ul></li></ul>",
		true,
	],
	[
		"unclosed items",
		"<ul><li>x<li>y</ul>",
		"<ul><li><p>x</p></li><li><p>y</p></li></ul>",
		true,
	],
	[
		"two paragraphs in one item",
		"<ul><li>xy</li></ul>",
		"<ul><li><p>x</p><p>y</p></li></ul>",
		false,
	],
	[
		"a changed word",
		"<ul><li>x</li></ul>",
		"<ul><li><p>z</p></li></ul>",
		false,
	],
	[
		"a word made bold",
		"<ul><li>x</li></ul>",
		"<ul><li><p><strong>x</strong></p></li></ul>",
		false,
	],
	["a paragraph outside a list", "x", "<p>x</p>", false],
];
