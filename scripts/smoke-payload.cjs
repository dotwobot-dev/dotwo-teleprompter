// Usage: node scripts/smoke-payload.cjs /absolute/app.asar /absolute/NEW/smoke-output
// Extracts only this payload, then imports DOCX/PDF in a fresh Node process with host fallback forbidden.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { pathToFileURL } = require("node:url");

async function isolatedSmoke(root, output, boundaryRoot = root) {
  const fs = require("node:fs"), path = require("node:path"), Module = require("node:module");
  const assert = require("node:assert/strict");
  const realRoot = fs.realpathSync(boundaryRoot), original = Module._resolveFilename;
  const builtins = new Set(Module.builtinModules.flatMap((id) => [id, "node:" + id]));
  const loaded = new Set();
  Module._resolveFilename = function (id, parent, ...args) {
    const resolved = original.call(this, id, parent, ...args);
    if (!builtins.has(resolved)) {
      const real = fs.realpathSync(resolved);
      if (!real.startsWith(realRoot + path.sep)) throw new Error("HOST FALLBACK FORBIDDEN: " + id + " -> " + real);
      loaded.add(path.relative(realRoot, real));
    }
    return resolved;
  };
  const payload = Module.createRequire(path.join(root, "package.json"));
  const mammoth = payload("mammoth"), pdfParse = payload("pdf-parse"), JSZip = payload("jszip");
  const zip = new JSZip();
  zip.file("[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file("_rels/.rels", '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file("word/document.xml", '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Teleprompter DOCX smoke</w:t></w:r></w:p></w:body></w:document>');
  zip.forEach((name, entry) => { entry.date = new Date("2000-01-01T00:00:00Z"); });
  const docx = path.join(output, "fixture.docx");
  fs.writeFileSync(docx, await zip.generateAsync({ type: "nodebuffer" }));
  const converted = await mammoth.convertToMarkdown({ path: docx });
  assert.match(converted.value, /Teleprompter DOCX smoke/);
  const invalidDocx = path.join(output, "invalid.docx"); fs.writeFileSync(invalidDocx, "not-a-zip");
  let invalidDocxRejected = false;
  try { await mammoth.convertToMarkdown({ path: invalidDocx }); } catch { invalidDocxRejected = true; }
  assert.equal(invalidDocxRejected, true);
  const digest = (data) => require("node:crypto").createHash("sha256").update(data).digest("hex");
  const stream = "BT\n/F1 18 Tf\n72 720 Td\n(Teleprompter PDF smoke) Tj\nET\n";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " + Buffer.byteLength(stream) + " >>\nstream\n" + stream + "endstream"
  ];
  let pdf = "%PDF-1.4\n", offsets = [0];
  objects.forEach((object, i) => { offsets.push(Buffer.byteLength(pdf)); pdf += (i + 1) + " 0 obj\n" + object + "\nendobj\n"; });
  const start = Buffer.byteLength(pdf);
  pdf += "xref\n0 6\n0000000000 65535 f \n";
  pdf += offsets.slice(1).map((offset) => String(offset).padStart(10, "0") + " 00000 n \n").join("");
  pdf += "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + start + "\n%%EOF\n";
  const buffer = Buffer.from(pdf);
  fs.writeFileSync(path.join(output, "fixture.pdf"), buffer);
  // Keep the application\'s Buffer path as the primary check. Do not silently substitute Uint8Array.
  let pdfBuffer;
  try {
    const parsed = await pdfParse(await fs.promises.readFile(path.join(output, "fixture.pdf")));
    assert.match(parsed.text, /Teleprompter PDF smoke/);
    pdfBuffer = { status: "passed", text: parsed.text.trim(), pages: parsed.numpages };
  } catch (error) { pdfBuffer = { status: "failed", error: error.message, name: error.name }; }
  const diagnostic = await pdfParse(new Uint8Array(buffer));
  assert.match(diagnostic.text, /Teleprompter PDF smoke/);
  return { status: pdfBuffer.status === "passed" ? "passed" : "partial", hostFallback: "forbidden", docxText: converted.value.trim(), docxFixtureSHA256: digest(fs.readFileSync(docx)), docxTextSHA256: digest(converted.value), invalidDocxRejected, syntheticSHA256: digest(buffer), pdfBuffer, pdfUint8Diagnostic: { text: diagnostic.text.trim(), pages: diagnostic.numpages, productionPath: false }, loadedFiles: [...loaded].sort(), node: process.version, ui: false };
}
// Each PDF case gets its own fresh process; production passes Buffer, never Uint8Array.
async function pdfProbe({ root, boundaryRoot, fixture, forbiddenModule }) {
  const fs = require("node:fs"), path = require("node:path"), Module = require("node:module");
  const crypto = require("node:crypto"), boundary = fs.realpathSync(boundaryRoot);
  const original = Module._resolveFilename, loaded = new Set();
  const builtins = new Set(Module.builtinModules.flatMap((id) => [id, "node:" + id]));
  Module._resolveFilename = function (id, parent, ...args) {
    const resolved = original.call(this, id, parent, ...args);
    if (!builtins.has(resolved)) {
      const real = fs.realpathSync(resolved);
      if (!real.startsWith(boundary + path.sep)) throw new Error("HOST_FALLBACK_FORBIDDEN: " + id);
      loaded.add(path.relative(boundary, real));
    }
    return resolved;
  };
  const runtime = Module.createRequire(path.join(root, "package.json"));
  if (forbiddenModule) {
    try { runtime(forbiddenModule); return { status: "unexpected-host-access" }; }
    catch (error) { return { status: "boundary-rejected", error: error.message }; }
  }
  const input = await fs.promises.readFile(fixture);
  const digest = (value) => crypto.createHash("sha256").update(value).digest("hex");
  const common = { inputSHA256: digest(input), inputBytes: input.length, isBuffer: Buffer.isBuffer(input), hostFallback: "forbidden", node: process.version };
  let result;
  try {
    const parsed = await runtime("pdf-parse")(input);
    result = { status: "passed", pages: parsed.numpages, textLength: parsed.text.length, textSHA256: digest(parsed.text) };
  } catch (error) { result = { status: "rejected", error: error.message, name: error.name }; }
  return { ...common, ...result, loadedFiles: [...loaded].sort() };
}
function comparePdf(source, payload, expectedValid) {
  if (!source.isBuffer || !payload.isBuffer || source.hostFallback !== "forbidden" || payload.hostFallback !== "forbidden" || !/^[a-f0-9]{64}$/.test(source.inputSHA256 || "") || source.inputSHA256 !== payload.inputSHA256) return { passed: false, reason: "Buffer/input/boundary contract differs" };
  if (!expectedValid) return { passed: source.status === "rejected" && payload.status === "rejected" && typeof source.error === "string" && source.error.length > 0 && source.error === payload.error, expected: "rejected" };
  return { passed: source.status === "passed" && payload.status === "passed" && source.pages > 0 && source.pages === payload.pages && source.textLength > 0 && source.textLength === payload.textLength && /^[a-f0-9]{64}$/.test(source.textSHA256 || "") && source.textSHA256 === payload.textSHA256, expected: "valid Buffer route, identical source/payload text and pages" };
}
function runFreshProbe(fn, parameters, output) {
  fs.mkdirSync(output, { recursive: false });
  const env = { ...process.env }; delete env.NODE_PATH; delete env.NODE_OPTIONS;
  const code = "(" + fn.toString() + ")(...JSON.parse(process.argv[1])).then(r => process.stdout.write('\\nSMOKE_RESULT_JSON=' + JSON.stringify(r))).catch(e => { console.error(e.stack); process.exitCode=1; })";
  const result = spawnSync(process.execPath, ["-e", code, JSON.stringify(parameters)], { cwd: output, env, encoding: "utf8", timeout: 60000, maxBuffer: 8 * 1024 * 1024 });
  fs.writeFileSync(path.join(output, "stdout.log"), result.stdout || "");
  fs.writeFileSync(path.join(output, "stderr.log"), result.stderr || "");
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error("Fresh payload probe failed: " + result.stderr);
  const marker = "SMOKE_RESULT_JSON=", offset = result.stdout.lastIndexOf(marker);
  if (offset < 0) throw new Error("Missing probe result");
  const value = JSON.parse(result.stdout.slice(offset + marker.length));
  fs.writeFileSync(path.join(output, "result.json"), JSON.stringify(value, null, 2) + "\n");
  return value;
}
async function smoke(archive, output, project = path.resolve(__dirname, "..")) {
  if (!path.isAbsolute(archive) || !path.isAbsolute(output) || fs.existsSync(output)) throw new Error("Requires archive and NEW absolute output");
  fs.mkdirSync(output, { recursive: true });
  const extracted = path.join(output, "payload");
  const asar = await import(pathToFileURL(require.resolve("@electron/asar")).href);
  asar.extractAll(archive, extracted);
  const boundary = fs.realpathSync(path.join(project, "node_modules"));
  const fixtures = path.join(path.dirname(require.resolve("pdf-parse/package.json")), "test", "data");
  const packageVersion = JSON.parse(fs.readFileSync(require.resolve("pdf-parse/package.json"))).version;
  const cases = [];
  for (const [name, valid] of [["01-valid.pdf", true], ["02-valid.pdf", true], ["04-valid.pdf", true], ["03-invalid.pdf", false]]) {
    const fixture = path.join(fixtures, name);
    const source = runFreshProbe(pdfProbe, [{ root: project, boundaryRoot: boundary, fixture }], path.join(output, name + "-source"));
    const payload = runFreshProbe(pdfProbe, [{ root: extracted, boundaryRoot: extracted, fixture }], path.join(output, name + "-payload"));
    cases.push({ name, provenance: { package: "pdf-parse", version: packageVersion, installedFixture: fs.realpathSync(fixture), sha256: source.inputSHA256 }, source, payload, comparison: comparePdf(source, payload, valid) });
  }
  const sourceDocxDir = path.join(output, "docx-synthetic-source"), payloadDocxDir = path.join(output, "docx-synthetic-payload");
  const sourceDocx = runFreshProbe(isolatedSmoke, [project, sourceDocxDir, boundary], sourceDocxDir);
  const payloadDocx = runFreshProbe(isolatedSmoke, [extracted, payloadDocxDir, extracted], payloadDocxDir);
  const docxPassed = sourceDocx.docxTextSHA256 === payloadDocx.docxTextSHA256 && sourceDocx.docxFixtureSHA256 === payloadDocx.docxFixtureSHA256 && sourceDocx.invalidDocxRejected && payloadDocx.invalidDocxRejected;
  const syntheticMatched = sourceDocx.syntheticSHA256 === payloadDocx.syntheticSHA256 && sourceDocx.pdfBuffer.status === payloadDocx.pdfBuffer.status && sourceDocx.pdfBuffer.error === payloadDocx.pdfBuffer.error;
  const negativeBoundary = runFreshProbe(pdfProbe, [{ root: extracted, boundaryRoot: extracted, forbiddenModule: require.resolve("semver") }], path.join(output, "negative-host-fallback"));
  const hostDenied = negativeBoundary.status === "boundary-rejected" && negativeBoundary.error.startsWith("HOST_FALLBACK_FORBIDDEN:");
  const result = { status: cases.every((c) => c.comparison.passed) && docxPassed && syntheticMatched && hostDenied ? "passed" : "failed", productionPdfInput: "fs.promises.readFile -> Buffer -> pdf-parse", freshProcessPerCase: true, payloadBoundary: extracted, archive, pdfCases: cases, docx: { passed: docxPassed, source: sourceDocx, payload: payloadDocx }, negativeHostFallback: negativeBoundary, syntheticLimitation: { matched: syntheticMatched, source: sourceDocx.pdfBuffer, payload: payloadDocx.pdfBuffer, classifiesPdfAsInvalid: false, causeResolved: false, uint8DiagnosticCountsAsProduction: false }, ui: false };
  fs.writeFileSync(path.join(output, "RESULT.json"), JSON.stringify(result, null, 2) + "\n");
  return result;
}
async function main() {
  const [archive, output, ...extra] = process.argv.slice(2);
  if (!archive || !output || extra.length) throw new Error("Usage: node scripts/smoke-payload.cjs /absolute/app.asar /absolute/NEW/smoke");
  const result = await smoke(archive, output);
  process.stdout.write(JSON.stringify({ status: result.status, pdfComparisons: result.pdfCases.map((c) => ({ name: c.name, ...c.comparison })), docx: result.docx.passed, hostFallback: result.negativeHostFallback.status, syntheticLimitation: result.syntheticLimitation }, null, 2) + "\n");
  if (result.status !== "passed") process.exitCode = 2;
}
if (require.main === module) main().catch((error) => { console.error(error.stack); process.exitCode = 1; });
module.exports = { isolatedSmoke, pdfProbe, comparePdf, runFreshProbe, smoke };
