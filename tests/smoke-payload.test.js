const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { comparePdf, runFreshProbe, pdfProbe, isolatedSmoke } = require("../scripts/smoke-payload.cjs");
const project = path.resolve(__dirname, ".."), boundaryRoot = fs.realpathSync(path.join(project, "node_modules"));
const fixtureRoot = path.join(path.dirname(require.resolve("pdf-parse/package.json")), "test", "data");
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), "smoke-test-"));
const good = { status: "passed", isBuffer: true, hostFallback: "forbidden", inputSHA256: "a".repeat(64), textSHA256: "b".repeat(64), pages: 2, textLength: 100 };
test("PDF comparison requires real Buffer, matching input/text/pages and explicit boundary", () => {
  assert.equal(comparePdf(good, { ...good }, true).passed, true);
  for (const delta of [{ isBuffer: false }, { inputSHA256: "c".repeat(64) }, { textSHA256: "d".repeat(64) }, { pages: 1 }, { textLength: 0 }, { hostFallback: "allowed" }, { status: "rejected" }]) {
    assert.equal(comparePdf(good, { ...good, ...delta }, true).passed, false);
  }
  assert.equal(comparePdf({ ...good, inputSHA256: undefined }, { ...good, inputSHA256: undefined }, true).passed, false);
  assert.equal(comparePdf({ ...good, textSHA256: undefined }, { ...good, textSHA256: undefined }, true).passed, false);
});
test("invalid PDF controls require actual matching rejection, not a valid or empty result", () => {
  const invalid = { ...good, status: "rejected", error: "Invalid PDF" };
  assert.equal(comparePdf(invalid, { ...invalid }, false).passed, true);
  assert.equal(comparePdf(invalid, good, false).passed, false);
  assert.equal(comparePdf(invalid, { ...invalid, error: "different" }, false).passed, false);
  assert.equal(comparePdf({ ...invalid, error: "" }, { ...invalid, error: "" }, false).passed, false);
});
test("fresh PDF probes use fs.promises Buffer with valid and invalid public fixtures", () => {
  const out = temp();
  const valid = runFreshProbe(pdfProbe, [{ root: project, boundaryRoot, fixture: path.join(fixtureRoot, "01-valid.pdf") }], path.join(out, "valid"));
  const invalid = runFreshProbe(pdfProbe, [{ root: project, boundaryRoot, fixture: path.join(fixtureRoot, "03-invalid.pdf") }], path.join(out, "invalid"));
  assert.equal(valid.status, "passed"); assert.equal(valid.isBuffer, true); assert(valid.pages > 0 && valid.textLength > 0);
  assert.equal(invalid.status, "rejected"); assert.equal(invalid.isBuffer, true);
  assert(valid.loadedFiles.every((name) => !name.startsWith("../")));
});
test("fresh module boundary blocks an adjacent host module before evaluation", () => {
  const out = temp(), root = path.join(out, "payload"), host = path.join(out, "host.cjs");
  fs.mkdirSync(root); fs.writeFileSync(path.join(root, "package.json"), "{}"); fs.writeFileSync(host, "throw new Error('MUST_NOT_EVALUATE');");
  const result = runFreshProbe(pdfProbe, [{ root, boundaryRoot: root, forbiddenModule: host }], path.join(out, "probe"));
  assert.equal(result.status, "boundary-rejected"); assert.match(result.error, /^HOST_FALLBACK_FORBIDDEN:/); assert(!result.error.includes("MUST_NOT_EVALUATE"));
});
test("each worker has a fresh PID and strips ambient Node resolution overrides", () => {
  const out = temp();
  const probe = async () => ({ pid: process.pid, hasNodePath: Boolean(process.env.NODE_PATH), hasNodeOptions: Boolean(process.env.NODE_OPTIONS) });
  const a = runFreshProbe(probe, [], path.join(out, "a")), b = runFreshProbe(probe, [], path.join(out, "b"));
  assert.notEqual(a.pid, b.pid); assert.equal(a.hasNodePath, false); assert.equal(a.hasNodeOptions, false);
});
test("DOCX production conversion and negative retain the synthetic Buffer limitation without substituting Uint8Array", () => {
  const out = temp(), result = runFreshProbe(isolatedSmoke, [project, path.join(out, "probe"), boundaryRoot], path.join(out, "probe"));
  assert.equal(result.docxText, "Teleprompter DOCX smoke"); assert.equal(result.invalidDocxRejected, true);
  assert.match(result.docxFixtureSHA256, /^[a-f0-9]{64}$/); assert.match(result.syntheticSHA256, /^[a-f0-9]{64}$/);
  assert.equal(result.pdfBuffer.status, "failed"); assert.equal(result.pdfBuffer.error, "bad XRef entry");
  assert.equal(result.pdfUint8Diagnostic.productionPath, false); assert.equal(result.status, "partial");
});
