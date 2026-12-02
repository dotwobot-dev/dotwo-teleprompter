// Usage: imported by release-mac-signed / package-mac-unsigned; never resolves from host for a payload audit.
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { spawnSync } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const semver = require("semver");
const posix = path.posix;

function relativeFile(value) {
  if (typeof value !== "string" || value.includes("\\") || value.startsWith("/") ||
      value.split("/").includes("..") || value.includes("\0")) throw new Error("Unsafe payload path: " + value);
  return value.replace(/^\.\//, "");
}
function matchesPlatform(values, target) {
  if (!values) return true;
  if (!Array.isArray(values)) throw new Error("Invalid platform metadata");
  return !values.includes("!" + target) &&
    (!values.some((v) => !v.startsWith("!")) || values.includes(target) || values.includes("any"));
}
function supported(pkg, target) {
  return matchesPlatform(pkg.os, target.platform) && matchesPlatform(pkg.cpu, target.arch);
}
function directoryReader(root) {
  const realRoot = fs.realpathSync(root);
  function checked(file) {
    const full = path.join(realRoot, relativeFile(file));
    if (!fs.existsSync(full)) return undefined;
    const real = fs.realpathSync(full);
    if (real !== realRoot && !real.startsWith(realRoot + path.sep)) throw new Error("Payload escape: " + file);
    return real;
  }
  return {
    exists: (file) => { const p = checked(file); return Boolean(p && fs.statSync(p).isFile()); },
    read: (file) => { const p = checked(file); if (!p) throw new Error("Missing payload file: " + file); return fs.readFileSync(p); }
  };
}
function entryFor(pkg) {
  if (pkg.exports === undefined) return pkg.main || "index.js";
  let value = pkg.exports;
  if (typeof value === "object" && value !== null && Object.keys(value).some((k) => k.startsWith("."))) value = value["."];
  function select(v) {
    if (typeof v === "string") return v;
    if (!v || Array.isArray(v)) throw new Error("Unsupported exports; explicit review required");
    for (const [condition, target] of Object.entries(v)) {
      if (["node", "require", "default"].includes(condition)) return select(target);
    }
    throw new Error("No CommonJS runtime export");
  }
  return select(value);
}
function auditRuntime(reader, { platform = "darwin", arch = "arm64", expected, optionalExclusions = [] } = {}) {
  const target = { platform, arch }, visited = new Map(), edges = [], excluded = [];
  const json = (file) => JSON.parse(reader.read(file).toString("utf8"));
  const root = json("package.json");
  if (expected) for (const key of ["name", "version", "main", "dependencies", "optionalDependencies"]) {
    if (JSON.stringify(root[key]) !== JSON.stringify(expected[key])) throw new Error("Payload contract changed: " + key);
  }
  function entryExists(dir, pkg) {
    const base = posix.join(dir, relativeFile(entryFor(pkg)));
    if (![base, base + ".js", base + ".json", base + ".node", posix.join(base, "index.js")].some(reader.exists)) {
      throw new Error("Missing runtime entry: " + base);
    }
  }
  function locate(from, name) {
    if (!/^(?:@[a-zA-Z0-9._-]+\/)?[a-zA-Z0-9._-]+$/.test(name) || name === "." || name === "..") throw new Error("Unsafe dependency name");
    let dir = from;
    while (true) {
      if (posix.basename(dir) !== "node_modules") {
        const candidate = posix.join(dir, "node_modules", name);
        if (reader.exists(posix.join(candidate, "package.json"))) return candidate;
      }
      if (!dir || dir === ".") return undefined; // Never search beyond archive root.
      const parent = posix.dirname(dir);
      dir = parent === "." ? "" : parent;
    }
  }
  function walk(dir, pkg) {
    if (visited.has(dir)) return;
    if (!supported(pkg, target)) throw new Error("Required package excludes target: " + (pkg.name || dir));
    visited.set(dir, { directory: dir || ".", name: pkg.name, version: pkg.version });
    entryExists(dir, pkg);
    const dependencies = { ...pkg.peerDependencies, ...pkg.dependencies, ...pkg.optionalDependencies };
    for (const [name, range] of Object.entries(dependencies)) {
      const optional = Object.hasOwn(pkg.optionalDependencies || {}, name) ||
        (!Object.hasOwn(pkg.dependencies || {}, name) && pkg.peerDependenciesMeta?.[name]?.optional === true);
      const childDir = locate(dir, name);
      if (!childDir) {
        const proof = optionalExclusions.find((p) => p.parent === (pkg.name || ".") && p.name === name && p.range === range &&
          p.platform === platform && p.arch === arch && p.reason && (p.os || p.cpu) && !supported(p, target));
        if (optional && proof) { excluded.push(proof); continue; }
        throw new Error("Missing " + (optional ? "optional (no platform exclusion proof)" : "required") + " dependency " + name + " from " + (dir || "."));
      }
      const child = json(posix.join(childDir, "package.json"));
      if (!semver.validRange(range) || !semver.satisfies(child.version || "", range)) throw new Error("Runtime version mismatch: " + name + " " + child.version + " requires " + range);
      if (child.name !== name) throw new Error("Aliases require explicit review: " + name);
      if (optional && !supported(child, target)) { excluded.push({ parent: pkg.name, name, range, os: child.os, cpu: child.cpu, ...target }); continue; }
      edges.push({ from: dir || ".", name, range, resolved: childDir, version: child.version });
      walk(childDir, child);
    }
  }
  walk("", root);
  return { status: "passed", target, packages: [...visited.values()], edges, excluded };
}
async function asarApi() {
  return import(pathToFileURL(require.resolve("@electron/asar")).href);
}
async function auditAsar(file, options = {}) {
  const asar = await asarApi();
  const files = new Set(asar.listPackage(file).map((p) => p.replace(/^\//, "")));
  return auditRuntime({
    exists: (name) => {
      const safe = relativeFile(name);
      if (!files.has(safe)) return false;
      const info = asar.statFile(file, safe);
      return !info.files; // Archive directories are not executable entry files.
    },
    read: (name) => asar.extractFile(file, relativeFile(name))
  }, options);
}
function payloadGate(reportPath, options) {
  return async (context) => {
    const file = path.join(context.appOutDir, context.packager.appInfo.productFilename + ".app", "Contents", "Resources", "app.asar");
    try {
      const result = await auditAsar(file, options);
      fs.writeFileSync(reportPath, JSON.stringify({ ...result, archive: file, phase: "afterPack-beforeSign" }, null, 2) + "\n");
      return result;
    } catch (error) {
      fs.writeFileSync(reportPath, JSON.stringify({ status: "failed", phase: "afterPack-beforeSign", archive: file, error: error.message }, null, 2) + "\n");
      throw error;
    }
  };
}
function assertNpmResult(result) {
  if (result.error) throw result.error;
  let tree;
  try { tree = JSON.parse(result.stdout); } catch { throw new Error("Invalid production npm JSON"); }
  if (result.status !== 0 || tree.problems?.length || tree.error || /ELSPROBLEMS/.test(result.stderr || "")) {
    throw new Error("Production collector failed (ELSPROBLEMS/exit/problems); refusing packaging");
  }
  return tree;
}
async function prepareProductionApp(project, destination, target = { platform: "darwin", arch: "arm64" }) {
  // Existing builder fallback is used only as a staging source, never as the payload gate.
  // Keep the installed layout READ-only; public directories.app receives a clean, physical production tree.
  if (!path.isAbsolute(destination) || fs.existsSync(destination)) throw new Error("Staging requires a NEW absolute directory");
  const { getCollectorByPackageManager, PM } = require("app-builder-lib/out/node-module-collector");
  const modulesRoot = fs.realpathSync(path.join(project, "node_modules"));
  fs.mkdirSync(destination, { recursive: true });
  const tempDir = path.join(destination, ".collector-temp");
  fs.mkdirSync(tempDir);
  const collector = getCollectorByPackageManager(PM.TRAVERSAL, project, {
    getTempFile: async ({ prefix, suffix }) => path.join(tempDir, prefix + "-" + randomUUID() + suffix)
  });
  const collected = await collector.getNodeModules({ packageName: JSON.parse(fs.readFileSync(path.join(project, "package.json"))).name });
  function copyTree(source, dest, allowedRoot, skipNodeModules) {
    const real = fs.realpathSync(source);
    if (real !== allowedRoot && !real.startsWith(allowedRoot + path.sep)) throw new Error("Staging source escape: " + source);
    const stat = fs.statSync(real);
    if (stat.isDirectory()) {
      fs.mkdirSync(dest, { recursive: true });
      for (const name of fs.readdirSync(real).sort()) {
        if (skipNodeModules && name === "node_modules") continue;
        copyTree(path.join(real, name), path.join(dest, name), allowedRoot, skipNodeModules);
      }
    } else if (stat.isFile()) {
      if (source.endsWith(".node")) throw new Error("Native runtime requires explicit target rebuild review: " + source);
      fs.copyFileSync(real, dest, fs.constants.COPYFILE_EXCL);
    } else throw new Error("Unsupported staging entry");
  }
  // Public two-package layout: build/dev tooling belongs to the project, not the staged app.
  const { build, devDependencies, scripts, ...applicationManifest } = JSON.parse(fs.readFileSync(path.join(project, "package.json"), "utf8"));
  fs.writeFileSync(path.join(destination, "package.json"), JSON.stringify(applicationManifest, null, 2) + "\n", { flag: "wx" });
  copyTree(path.join(project, "src"), path.join(destination, "src"), fs.realpathSync(path.join(project, "src")), false);
  function copyModules(modules, parent) {
    for (const module of modules) {
      relativeFile(module.name);
      const dest = path.join(parent, "node_modules", module.name);
      copyTree(module.dir, dest, modulesRoot, true);
      if (module.dependencies) copyModules(module.dependencies, dest);
    }
  }
  copyModules(collected.nodeModules, destination);
  const audit = auditRuntime(directoryReader(destination), target);
  const result = spawnSync("npm", ["list", "-a", "--include", "prod", "--include", "optional", "--omit", "dev", "--json", "--long", "--silent", "--loglevel=error"], {
    cwd: destination, encoding: "utf8", maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, npm_config_logs_dir: path.join(tempDir, "npm-logs") }
  });
  fs.writeFileSync(path.join(tempDir, "npm-production.json"), result.stdout || "");
  fs.writeFileSync(path.join(tempDir, "npm-production.stderr"), result.stderr || "");
  assertNpmResult(result);
  fs.writeFileSync(path.join(destination, "staging-audit.json"), JSON.stringify(audit, null, 2) + "\n");
  return { directory: destination, audit };
}
module.exports = { directoryReader, auditRuntime, auditAsar, payloadGate, assertNpmResult, prepareProductionApp };
