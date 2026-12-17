import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("responsive stylesheet covers the required viewport breakpoints", () => {
  const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  for (const breakpoint of ["1023px", "767px", "420px"]) {
    assert.ok(css.includes(breakpoint), `missing responsive breakpoint ${breakpoint}`);
  }
  assert.match(css, /html,body,#root\{[^}]*overflow-x:hidden/);
  assert.match(css, /\.table-wrap\{[^}]*overflow-x:auto/);
  assert.match(css, /@media\(max-width:1023px\)[^]*\.sidebar[^}]*transform:translateX\(-100%\)/);
  assert.match(css, /@media\(max-width:767px\)[^]*\.stats-grid[^}]*grid-template-columns:repeat\(2/);
});
