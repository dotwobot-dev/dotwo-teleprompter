const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { pathToFileURL } = require("node:url");
const { auditRuntime, directoryReader, auditAsar, payloadGate, assertNpmResult, prepareProductionApp } = require("../scripts/payload-runtime.cjs");
const { buildConfig } = require("../scripts/release-mac-signed");
function fixture(packages = {}, root = {}) {
  const files = { "package.json": JSON.stringify({ name: "app", version: "1.0.0", main: "main.js", dependencies: { a: "^1.0.0" }, ...root }), "main.js": "" };
  for (const [dir, value] of Object.entries(packages)) {
    files[dir + "/package.json"] = JSON.stringify(value);
    files[dir + "/index.js"] = "";
  }
  return files;
}
function memory(files) {
  return { exists: (file) => Object.hasOwn(files, file), read: (file) => {
    if (!Object.hasOwn(files, file)) throw new Error("Missing file " + file);
    return Buffer.from(files[file]);
  } };
}
const a = { name: "a", version: "1.0.0", dependencies: { b: "^2.0.0" } };
const b = { name: "b", version: "2.0.0" };
function good() { return fixture({ "node_modules/a": a, "node_modules/b": b }); }
function temp() { return fs.mkdtempSync(path.join(os.tmpdir(), "payload-test-")); }
function materialize(dir, files) {
  for (const [file, value] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), value);
  }
}
test("walks complete transitive production closure, not devDependencies", () => {
  const files = good(); const pkg = JSON.parse(files["package.json"]); pkg.devDependencies = { missingDev: "*" };
  files["package.json"] = JSON.stringify(pkg);
  const audit = auditRuntime(memory(files));
  assert.equal(audit.packages.length, 3); assert.equal(audit.edges.length, 2);
});
test("rejects absent direct or transitive dependency even if a host package exists", () => {
  assert.throws(() => auditRuntime(memory(fixture({}))), /Missing required dependency a/);
  const files = good(); delete files["node_modules/b/package.json"];
  assert.throws(() => auditRuntime(memory(files)), /Missing required dependency b/);
  // A reader restricted to one directory cannot resolve through its parent's node_modules.
  const parent = temp(), root = path.join(parent, "payload"); materialize(root, fixture({ "node_modules/a": a }));
  materialize(parent, { "node_modules/b/package.json": JSON.stringify(b), "node_modules/b/index.js": "" });
  assert.throws(() => auditRuntime(directoryReader(root)), /Missing required dependency b/);
});
test("uses nearest nested version with Node-style upwards resolution", () => {
  const files = good(); files["node_modules/b/package.json"] = JSON.stringify({ ...b, version: "9.0.0" });
  files["node_modules/a/node_modules/b/package.json"] = JSON.stringify(b); files["node_modules/a/node_modules/b/index.js"] = "";
  assert(auditRuntime(memory(files)).edges.some((edge) => edge.resolved === "node_modules/a/node_modules/b"));
});
test("rejects unsatisfied versions, aliases and unsafe dependency names", () => {
  const files = good(); files["node_modules/b/package.json"] = JSON.stringify({ ...b, version: "1.0.0" });
  assert.throws(() => auditRuntime(memory(files)), /version mismatch/);
  files["node_modules/b/package.json"] = JSON.stringify({ ...b, name: "other" });
  assert.throws(() => auditRuntime(memory(files)), /Aliases require/);
  assert.throws(() => auditRuntime(memory(fixture({}, { dependencies: { "../escape": "*" } }))), /Unsafe dependency/);
});
test("validates peer runtime dependencies and terminates cycles", () => {
  const files = good(); files["node_modules/b/package.json"] = JSON.stringify({ ...b, dependencies: { a: "^1" } });
  assert.equal(auditRuntime(memory(files)).packages.length, 3);
  files["node_modules/b/package.json"] = JSON.stringify({ ...b, peerDependencies: { peer: "^1" } });
  assert.throws(() => auditRuntime(memory(files)), /Missing required dependency peer/);
});
test("optional absence fails closed without exact, target-specific platform evidence", () => {
  const files = fixture({}, { dependencies: {}, optionalDependencies: { platformAddon: "^1" } });
  assert.throws(() => auditRuntime(memory(files)), /no platform exclusion proof/);
  const proof = { parent: "app", name: "platformAddon", range: "^1", platform: "darwin", arch: "arm64", os: ["linux"], reason: "lock metadata" };
  assert.equal(auditRuntime(memory(files), { optionalExclusions: [proof] }).excluded.length, 1);
  assert.throws(() => auditRuntime(memory(files), { arch: "x64", optionalExclusions: [proof] }), /no platform exclusion proof/);
  assert.throws(() => auditRuntime(memory(files), { optionalExclusions: [{ ...proof, os: ["darwin"] }] }), /no platform exclusion proof/);
});
test("present optional package is skipped only for documented os/cpu exclusion", () => {
  const files = fixture({ "node_modules/addon": { name: "addon", version: "1.0.0", os: ["!darwin"] } },
    { dependencies: {}, optionalDependencies: { addon: "^1" } });
  assert.equal(auditRuntime(memory(files)).excluded.length, 1);
  const pkg = JSON.parse(files["package.json"]); pkg.dependencies = pkg.optionalDependencies; delete pkg.optionalDependencies;
  files["package.json"] = JSON.stringify(pkg);
  assert.throws(() => auditRuntime(memory(files)), /excludes target/);
});
test("checks payload contract and actual entries including CommonJS exports", () => {
  const files = good();
  assert.throws(() => auditRuntime(memory(files), { expected: { name: "different" } }), /contract changed/);
  files["node_modules/b/package.json"] = JSON.stringify({ ...b, exports: { ".": { import: "./esm.js", require: { node: "./node.cjs", default: "./default.js" } } } });
  assert.throws(() => auditRuntime(memory(files)), /Missing runtime entry/);
  files["node_modules/b/node.cjs"] = "";
  assert.equal(auditRuntime(memory(files)).status, "passed");
  files["node_modules/b/package.json"] = JSON.stringify({ ...b, main: "../escape.js" });
  assert.throws(() => auditRuntime(memory(files)), /Unsafe payload path/);
});
test("directory reader refuses symlink escape to a host package", () => {
  const outer = temp(), root = path.join(outer, "payload"), outside = path.join(outer, "host-b");
  materialize(root, fixture({ "node_modules/a": a })); materialize(outside, { "package.json": JSON.stringify(b), "index.js": "" });
  fs.symlinkSync(outside, path.join(root, "node_modules/b"));
  assert.throws(() => auditRuntime(directoryReader(root)), /Payload escape/);
});
test("ELSPROBLEMS, nonzero exits, invalid JSON and problems cannot be accepted as partial success", () => {
  assertNpmResult({ status: 0, stdout: '{"dependencies":{}}', stderr: "" });
  for (const result of [
    { status: 1, stdout: '{"dependencies":{"a":{}}}', stderr: "ELSPROBLEMS" },
    { status: 0, stdout: '{}', stderr: "ELSPROBLEMS" },
    { status: 0, stdout: '{"problems":["missing"]}', stderr: "" },
    { status: 0, stdout: '{"error":{"code":"ELSPROBLEMS"}}', stderr: "" },
    { status: 0, stdout: "not-json", stderr: "" }
  ]) assert.throws(() => assertNpmResult(result), /collector failed|Invalid production/);
});
test("real ASAR gate blocks signing/upload pipeline and persists failure, then accepts complete payload", async () => {
  const asar = await import(pathToFileURL(require.resolve("@electron/asar")).href);
  const root = temp(), source = path.join(root, "input");
  const resourceDir = path.join(root, "app", "Test.app", "Contents", "Resources");
  fs.mkdirSync(resourceDir, { recursive: true }); materialize(source, fixture({ "node_modules/a": a }));
  const file = path.join(resourceDir, "app.asar"), report = path.join(root, "report.json");
  await asar.createPackage(source, file);
  const config = buildConfig("modern-arm64", root, { application: {}, installer: {} });
  assert.equal(typeof config.afterPack, "function"); assert.equal(config.npmRebuild, false);
  let signed = 0, uploaded = 0;
  const context = { appOutDir: path.join(root, "app"), packager: { appInfo: { productFilename: "Test" } } };
  const gate = payloadGate(report);
  await assert.rejects((async () => { await gate(context); signed++; uploaded++; })(), /Missing required dependency b/);
  assert.equal(signed, 0); assert.equal(uploaded, 0); assert.equal(JSON.parse(fs.readFileSync(report)).phase, "afterPack-beforeSign");
  materialize(source, { "node_modules/b/package.json": JSON.stringify(b), "node_modules/b/index.js": "" });
  // New archive instead of relying on the ASAR library's cached header for the first one.
  const valid = path.join(resourceDir, "valid.asar"); await asar.createPackage(source, valid);
  assert.equal((await auditAsar(valid)).packages.length, 3);
});
test("staging refuses existing targets before any copy/collector operation", async () => {
  await assert.rejects(prepareProductionApp(__dirname, temp()), /NEW absolute/);
});
