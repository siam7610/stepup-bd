import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

function pages(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? pages(p) : f === "page.tsx" ? [p] : [];
  });
}

// Layouts don't guard page segments on their own, so every admin page must check the session itself.
test("every admin page calls requireAdmin()", () => {
  const files = pages("src/app/admin/(panel)");
  expect(files.length).toBeGreaterThanOrEqual(10);
  const unguarded = files.filter((f) => !/await requireAdmin\(\)/.test(readFileSync(f, "utf8")));
  expect(unguarded).toEqual([]);
});
