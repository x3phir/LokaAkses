#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const outFile = path.join(os.tmpdir(), `lokaakses-logic-test-${Date.now()}.cjs`);
try {
  execFileSync(
    process.platform === "win32" ? "npx.cmd" : "npx",
    ["esbuild", "tests/logic.test.ts", "--bundle", "--platform=node", "--format=cjs", `--outfile=${outFile}`],
    { stdio: "inherit", shell: process.platform === "win32" }
  );
  execFileSync(process.execPath, [outFile], { stdio: "inherit" });
} finally {
  if (fs.existsSync(outFile)) fs.unlinkSync(outFile);
}
