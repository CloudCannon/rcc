import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveRoseyKey } from "../../dist/internals.mjs";

// Expected keys match `rosey generate` for the same markup.

// Builds a chain of stub elements, outermost first, and resolves the innermost.
function resolve(...chain) {
	let el = null;
	for (const attrs of chain) {
		el = {
			parentElement: el,
			getAttribute: (name) => attrs[name] ?? null,
		};
	}
	return resolveRoseyKey(el);
}

const root = (value) => ({ "data-rosey-root": value });
const ns = (value) => ({ "data-rosey-ns": value });
const key = (value) => ({ "data-rosey": value });

test("joins ancestor namespaces under the root", () => {
	assert.equal(
		resolve(root("index"), ns("section"), {}, ns("card"), key("title")),
		"index:section:card:title",
	);
});

test("returns null without a data-rosey value", () => {
	assert.equal(resolve(root("index"), {}), null);
	assert.equal(resolve(root("index"), key("")), null);
});

test("applies the keyed element's own root", () => {
	assert.equal(
		resolve(root("index"), ns("section"), {
			...root("report/x"),
			...key("title"),
		}),
		"report/x:title",
	);
});

test("applies the keyed element's own namespace", () => {
	assert.equal(
		resolve(root("index"), ns("section"), { ...ns("card"), ...key("title") }),
		"index:section:card:title",
	);
});

test("counts a root and namespace on the same element", () => {
	assert.equal(
		resolve({ ...root("index"), ...ns("hero") }, key("title")),
		"index:hero:title",
	);
	assert.equal(
		resolve(ns("outer"), {
			...root("index"),
			...ns("hero"),
			...key("title"),
		}),
		"index:hero:title",
	);
});

test("keeps an empty namespace as a segment", () => {
	assert.equal(resolve(root("index"), ns(""), key("title")), "index::title");
});

test("an empty root resets the prefix without adding a segment", () => {
	assert.equal(resolve(root("index"), root(""), key("title")), "title");
});

test("keeps a repeated namespace", () => {
	assert.equal(
		resolve(root("index"), ns("same"), ns("same"), key("title")),
		"index:same:same:title",
	);
});
