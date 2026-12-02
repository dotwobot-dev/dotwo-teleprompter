// Usage: node scripts/package-mac-unsigned.cjs modern-arm64 /absolute/NEW/output
// Local diagnostic package only: no certificates, Apple, distributables or publishing.
const fs = require("node:fs");
const path = require("node:path");
const { variants, buildConfig } = require("./release-mac-signed");
const { prepareProductionApp } = require("./payload-runtime.cjs");
async function main() {
  const [name, output, ...extra] = process.argv.slice(2);
  if (!variants[name] || !output || !path.isAbsolute(output) || extra.length || fs.existsSync(output)) {
    throw new Error("Usage: node scripts/package-mac-unsigned.cjs VARIANT /absolute/NEW/output");
  }
  fs.mkdirSync(output, { recursive: true });
  const projectDir = path.resolve(__dirname, "..");
  const stage = await prepareProductionApp(projectDir, path.join(output, "packaging-app"), { platform: "darwin", arch: variants[name].arch });
  const config = buildConfig(name, output, { application: {}, installer: {} });
  config.forceCodeSigning = false;
  config.mac.identity = null; // Explicit null also prevents builder's arm64 ad-hoc fallback.
  config.mac.target = ["dir"];
  config.dmg.sign = false;
  delete config.pkg.identity;
  config.directories.app = stage.directory;
  config.directories.buildResources = path.join(projectDir, "build");
  process.env.CSC_IDENTITY_AUTO_DISCOVERY = "false";
  const { build, Platform, Arch } = require("electron-builder");
  await build({ projectDir, publish: "never", targets: Platform.MAC.createTarget(["dir"], Arch[variants[name].arch]), config });
  process.stdout.write("UNSIGNED diagnostic candidate: " + output + "\n");
}
if (require.main === module) main().catch((error) => { process.stderr.write(error.stack + "\n"); process.exitCode = 1; process.on("exit", () => { process.exitCode = 1; }); });
module.exports = { main };
