import { cp } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";

const projectRoot = resolve(process.cwd());
const source = join(projectRoot, ".output", "chrome-mv3");
const target = join(projectRoot, "chrome-mv3");

if (basename(target) !== "chrome-mv3" || dirname(target) !== projectRoot) {
  throw new Error(
    `Refusing to replace unexpected unpacked-extension path: ${target}`,
  );
}

await cp(source, target, { recursive: true, force: true });

console.log(`Synced unpacked extension to ${target}`);
