import { readFile, readdir, stat } from "node:fs/promises";
import { extname, join, relative } from "node:path";
import { gzipSync } from "node:zlib";

const outputDirectory = join(process.cwd(), ".output", "chrome-mv3");
const manifestPath = join(outputDirectory, "manifest.json");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));

const failures = [];

if (manifest.manifest_version !== 3)
  failures.push("manifest_version must be 3");
if (manifest.incognito !== "split") failures.push("incognito must be split");
if (!manifest.action?.default_popup) failures.push("toolbar popup is missing");
if (!manifest.side_panel?.default_path) failures.push("side panel is missing");
if (manifest.background)
  failures.push("background service worker is not allowed");
if (manifest.content_scripts) failures.push("content scripts are not allowed");
if ((manifest.host_permissions ?? []).length > 0) {
  failures.push("host permissions are not allowed");
}

const permissions = [...(manifest.permissions ?? [])].sort();
if (permissions.length !== 1 || permissions[0].toLowerCase() !== "sidepanel") {
  failures.push(`unexpected permissions: ${permissions.join(", ") || "none"}`);
}

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const path = join(directory, entry.name);
      return entry.isDirectory() ? listFiles(path) : [path];
    }),
  );
  return files.flat();
}

const files = await listFiles(outputDirectory);
let totalBytes = 0;
let gzipJavaScriptBytes = 0;
for (const file of files) {
  if (extname(file) === ".map") continue;
  totalBytes += (await stat(file)).size;
  if (extname(file) === ".js") {
    gzipJavaScriptBytes += gzipSync(await readFile(file)).byteLength;
  }
}

const totalLimit = 1024 * 1024;
const gzipJavaScriptLimit = 300 * 1024;
if (totalBytes > totalLimit) {
  failures.push(
    `artifact is ${(totalBytes / 1024).toFixed(1)} KiB; limit is 1024 KiB`,
  );
}
if (gzipJavaScriptBytes > gzipJavaScriptLimit) {
  failures.push(
    `JavaScript is ${(gzipJavaScriptBytes / 1024).toFixed(1)} KiB gzip; limit is 300 KiB`,
  );
}

if (failures.length > 0) {
  console.error("Artifact verification failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(
    `Artifact verified: ${(totalBytes / 1024).toFixed(1)} KiB total, ${(gzipJavaScriptBytes / 1024).toFixed(1)} KiB JavaScript gzip.`,
  );
  console.log(`Manifest: ${relative(process.cwd(), manifestPath)}`);
}
