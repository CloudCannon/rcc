// Node-target entry that re-exports the pure, DOM-free logic we unit-test.
// `resolveRoseyConfig` is otherwise bundled only into the CLI, and
// `normalizeSource` only into the DOM client bundle (importing that in node
// risks evaluating `document`). This tiny entry makes both importable from
// node without a DOM shim. Not part of the public API — test-only.
export { buildPostbuildBlock } from "./cli/init/actions";
export { detectProject } from "./cli/init/detect";
export { addLocalesToYaml, removeSourceFromYaml } from "./cli/init/yaml-config";
export { CLIENT_FILENAME, installClient } from "./install-client";
export { normalizeSourceNode } from "./normalize-source-node";
export { resolveRoseyConfig, resolveRoseyPaths } from "./rosey-config";
export { resolveRoseyKey } from "./rosey-key";
export {
	collapseSerializerNoise,
	padBlockBoundaries,
} from "./serializer-noise";
export { normalizeSource } from "./stale";
export { mergeTranslations, prepareTranslations } from "./translations";
export { validateHtml } from "./validate-html";
