import assert from "node:assert/strict";
import { findPackageJSON } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createEventBus } from "@earendil-works/pi-coding-agent";

const hostEntry = import.meta.resolve("@earendil-works/pi-coding-agent");
const { loadExtensions } = await import(new URL("./core/extensions/loader.js", hostEntry));
const loaded = await loadExtensions([resolve("src/extension.ts")], process.cwd(), createEventBus());
assert.deepEqual(loaded.errors, []);
assert.equal(loaded.extensions.length, 1);
const extension = loaded.extensions[0];
assert.deepEqual([...extension.tools.keys()], ["offer_reply"]);
const tool = extension.tools.get("offer_reply").definition;
assert.equal(tool.executionMode, "sequential");
assert.deepEqual(tool.parameters.required, ["replies"]);
assert.equal(tool.parameters.properties.replies.minItems, 1);
assert.equal(tool.parameters.properties.replies.maxItems, 4);
assert.doesNotMatch(JSON.stringify(tool.parameters), /"(anyOf|oneOf|allOf)"/);

const aiPackage = pathToFileURL(findPackageJSON("@earendil-works/pi-ai", hostEntry));
const { validateToolArguments } = await import(new URL("./dist/utils/validation.js", aiPackage));
const validate = (args) => validateToolArguments(tool, { id: "smoke", name: tool.name, arguments: args });
assert.doesNotThrow(() => validate({ prompt: "Approve the deploy", replies: ["approve deploy a1b2c3", "cancel"] }));
assert.throws(() => validate({ replies: [] }));
assert.throws(() => validate({ replies: ["a", "b", "c", "d", "e"] }));

assert.equal(typeof extension.entryRenderers?.get("quick-reply-offer"), "function");
console.log("Host smoke passed: registration, schema validation, entry renderer.");
