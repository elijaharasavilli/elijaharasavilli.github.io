// Checks what can go wrong when a project or a year is added. Needs only Node: node --test tests/site.test.mjs
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import { me, projects, story, years } from "../projects.js";

const file = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => readFileSync(file(path), "utf8");
const isHttps = (link) => new URL(link).protocol === "https:";
const COLOUR = /^#[0-9a-f]{6}$/i;

/** How easy it is to read one colour on the other: 1 is impossible, 21 is black on white. */
function contrast(a, b) {
  const light = (hex) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test("every project has a name, one line and a picture that exists", () => {
  assert.ok(projects.length >= 1);
  for (const p of projects) {
    assert.ok(p.name && p.line, `${p.name}: name or line is missing`);
    assert.ok(existsSync(file(p.img)), `${p.name}: ${p.img} does not exist`);
    assert.ok(statSync(file(p.img)).size < 600_000, `${p.name}: ${p.img} is too heavy for phones`);
  }
});

test("project names are different", () => {
  assert.equal(new Set(projects.map((p) => p.name)).size, projects.length);
});

test("links are complete and safe", () => {
  for (const p of projects) for (const link of [p.link, p.code, p.video]) if (link) assert.ok(isHttps(link), `${p.name}: ${link}`);
  for (const [name, link] of me.links) assert.ok(name && isHttps(link));
  assert.match(me.email, /^[^@\s]+@[^@\s]+\.[a-z]+$/i);
});

test("a project with a link has words on its button", () => {
  for (const p of projects) if (p.link) assert.ok(p.button, `${p.name}: button is missing`);
});

test("big projects have a colour, a door the film knows, and text that can be read", () => {
  for (const p of projects.filter((q) => q.big)) {
    assert.match(p.wall, COLOUR, p.name);
    assert.match(p.ink, COLOUR, p.name);
    assert.ok(["chain", "print", "power", "steps", "chart", "crash", "swing", "bars"].includes(p.door), `${p.name}: door ${p.door}`);
    assert.ok(contrast(p.wall, p.ink) >= 4.5, `${p.name}: ink on wall is hard to read`);
  }
});

test("the story names real projects, and says one thing for each", () => {
  if (!story) return;
  const names = projects.map((p) => p.name);
  for (const n of story.names) assert.ok(names.includes(n), `${n} is not in projects`);
  assert.equal(story.does.length, story.names.length);
});

test("years go up, and their pictures exist and are described", () => {
  const numbers = years.map((y) => Number(y.year));
  assert.deepEqual(numbers, [...numbers].sort((a, b) => a - b));
  for (const y of years) {
    assert.ok(y.text, y.year);
    if (y.img) assert.ok(existsSync(file(y.img)), y.img);
  }
});

test("the resume can be opened", () => {
  assert.ok(existsSync(file(me.resume.img)));
  assert.equal(read(me.resume.pdf).slice(0, 5), "%PDF-");
});

test("everything index.html asks for is there", () => {
  const html = read("index.html");
  const local = [...html.matchAll(/(?:src|href)="(?!https?:|data:|mailto:|#)([^"]+)"/g), ...html.matchAll(/url\((?!data:)["']?([^"')]+)/g)].map((m) => m[1]);
  assert.ok(local.length > 3);
  for (const path of local) assert.ok(existsSync(file(path.replace(/^\//, "").split(/[?#]/)[0] || "index.html")), `${path} does not exist`);
});

test("the page has a title, a description and a picture for sharing", () => {
  const html = read("index.html");
  assert.match(html, /<title>[^<]+<\/title>/);
  assert.match(html, /<html lang="en">/);
  assert.match(html, /name="description" content="[^"]{50,}"/);
  const shared = html.match(/og:image" content="https:\/\/elijaharasavilli\.github\.io\/([^"]+)"/)[1];
  assert.ok(existsSync(file(shared)), shared);
});

test("every import in the site's own code points to a file", () => {
  for (const name of ["js/page.js", "js/film.js", "js/doors.js", "js/reflector.js", "js/sound.js"]) {
    for (const [, from] of read(name).matchAll(/(?:from|import\()\s*["'](\.[^"']+)["']/g)) {
      assert.ok(existsSync(new URL(from, file(name))), `${name} imports ${from}`);
    }
  }
});

test("no phone number is on the public site", () => {
  assert.doesNotMatch(read("projects.js") + read("index.html"), /(?:\+91[\s-]?)?\b[6-9]\d{4}[\s-]?\d{5}\b/);
});

test("the Saatchi demo is linked with its capital S, and the small letter address leads there", () => {
  const demo = "https://elijaharasavilli.github.io/Saatchi/"; // GitHub Pages tells big and small letters apart
  assert.equal(projects.find((p) => p.name === "Saatchi").link, demo);
  assert.ok(read("saatchi/index.html").includes(`url=${demo}`));
});

test("the page never counts the years by itself", () => {
  assert.doesNotMatch(read("js/page.js"), /getFullYear/);
});
