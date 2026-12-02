# Runtime payload gate and clean production layout

This repair changes packaging only. Application version, dependencies, lockfile,
Electron versions and the existing shared node_modules link remain unchanged.
It does not authorize signing, notarizing or publishing a candidate.

## Reproduced defect and alternative

electron-builder 26.8.1 accepts npm list exit 1 and a nonempty partial dependency
collection. With this installed layout, its exact query returns ELSPROBLEMS
(2663 problems) and selects six packages. The built-in traversal finds 30 runtime
packages. The npm omit-only and install-links query alternatives still fail.
The builder does not try traversal after a nonempty, incomplete npm collection.
This proves the immediate omission mechanism; it does not prove that symlinks
alone are the underlying npm defect.

Use the public two-package layout (directories.app) with a new, physical,
production-only staging directory. prepareProductionApp uses the pinned
builder's existing traversal collector, copies only its reachable production
packages and src, and verifies the result independently. It does not install,
rebuild or copy Git objects. Source symlinks are not replaced. Every copied file
must stay within its authorized source root. Native .node modules fail closed:
a future native dependency requires separate target-specific rebuild review.

The temporary application package.json excludes build, devDependencies and
scripts as required by the two-package layout. Product name, version, main,
dependencies and optionalDependencies are preserved. The source manifest and
lockfile are not edited. A strict npm query on the physical stage must exit zero
with valid JSON, no problems, no error and no ELSPROBLEMS; partial output is never
accepted. All staging/audit failures happen before builder signing.

The traversal selector is an existing builder implementation API, not a new
package-manager setting or a stable public configuration option. Its use is
scoped to the currently installed 26.8.1. A builder update needs revalidation.

## Actual-payload PRE-sign gate

buildConfig installs an afterPack hook, which builder executes before signing.
The hook reads app.asar itself. It checks the source application contract and
walks all declared dependencies, optionalDependencies and required peer
dependencies using archive-only Node-style lookup, semver constraints and real
entry files. It terminates cycles and checks CommonJS/node exports. It never
uses require.resolve to find runtime packages on the surrounding host.
Missing or invalid packages reject the build before signing or Apple submission.
A second read-only audit also precedes resume/staple/notarize of any old candidate.

Optional packages are not silently ignored. An installed package can be excluded
by its own os/cpu metadata for the exact target. Missing optionals need an exact,
explicit target-specific exclusion proof including parent/name/range/reason and
incompatible os/cpu metadata. This runtime tree uses no such exceptions.
Aliases, unsupported export forms and native modules fail for review, rather than
silently reducing coverage. This is a declared-runtime closure gate, not a proof
of every computed require path, full app behavior or architecture compatibility.

Each output keeps payload-gate.json (passed or failed, phase afterPack-beforeSign).
Raw electron-builder CLI commands do not install this release-script hook; they
are not a replacement for the gated release workflow.

## Local unsigned reproduction

Set TMPDIR to the authorized T7 task directory and use existing Node 24/tooling:

    node scripts/package-mac-unsigned.cjs modern-arm64 /absolute/NEW/output
    node scripts/smoke-payload.cjs /absolute/output/mac-arm64/DoTwo\ Teleprompter.app/Contents/Resources/app.asar /absolute/NEW/smoke
    npm run check
    npm test

The unsigned command uses the same stage and gate, identity:null,
forceCodeSigning:false, npmRebuild:false, dir-only targets and publish:never.
Explicit null also prevents the builder's arm64 ad-hoc signing fallback.
No signing/notary preflight or upload is called by this command.

The smoke extracts the real ASAR and uses a fresh Node process per input and
source/payload environment. Runtime resolution is restricted to the WHOLE payload
root, allowing legitimate sibling dependencies but refusing host fallback.
The source control boundary is the existing physical node_modules root.
NODE_PATH and NODE_OPTIONS are removed only in these child processes.

The controlled corpus is pdf-parse 1.1.1's existing public test/data fixtures:
01-valid.pdf (14 pages), 02-valid.pdf (5), 04-valid.pdf (5), and the negative
03-invalid.pdf. Every run records installed provenance, input SHA256, byte count,
actual Buffer input, page/text counts, text SHA256 and all loaded paths.
fs.promises.readFile -> Buffer -> pdf-parse is the production path: valid source
and payload outputs must match exactly; the invalid control must be rejected in
both. An explicit adjacent-host-module negative also proves the boundary.

Generated DOCX has fixed timestamps and recorded input/text hashes; the production
mammoth.convertToMarkdown path must agree with the source control. A corrupt DOCX
must fail in both environments. The separate 597-byte synthetic PDF diagnostic is
retained unchanged. Its Uint8Array result is explicitly NOT production coverage.
The full smoke fails (exit 2) for missing/different production coverage. A matched,
documented synthetic limitation is not silently removed or called a valid-PDF
failure for the three real controls.

## Observed limits and recovery

The initial 2026-12-02 arm64 repair was delivered partial: all 30 production
packages and DOCX passed, but the synthetic PDF Buffer path failed. The subsequent
new-order validation adds modern-x64 (Electron 43.7.7) and legacy-x64 (26.6.10)
unsigned apps, reusing arm64 only after source-byte/ASAR proofs. All three have
30 runtime packages, 33 dependency edges and zero optional exclusions.

The three valid PDF Buffer controls now pass with identical source/payload text,
pages and text hashes, along with invalid PDF, DOCX positive/negative and host
boundary controls. This shows no packaging regression on these controls; it does
not certify all PDFs. The small synthetic PDF STILL fails bad XRef entry in both
source and payload on Node 24.22.1, while the separate Uint8Array diagnostic passes.
It is not classified as an invalid PDF, and its root cause is not declared solved.
No src import code or parser dependency has changed.

Three ASAR/static Node smoke validations are not an Electron GUI test, execution
on Intel/High Sierra, nine signed ZIP/DMG/PKG artifacts or a beta release. Those
remain separate acceptance gates. Official fixed-version Electron downloads used
for the two new builds stay in the task's T7 cache; no shared dependency rebuild,
installation, host-cache cleaning or runtime removal is part of this validation. Preserve the defective signed historical candidate,
its immutable manifest and Apple submission ID; Accepted is not payload quality.
Do not resume/distribute it.

Rollback is selective restoration of the release script from the recorded
baseline plus removal of this repair's newly added source/test/doc files (including the
smoke tests) after operator review. Do not remove historical candidates, receipts or unrelated
changes. No Git operation, installation or destructive rollback is authorized
by this document.
