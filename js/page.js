/* Words on top of the film, the menu, and the quick view. */
import { projects, story, years, me } from "../projects.js";
import { Sound } from "./sound.js";

const $ = id => document.getElementById(id), root = document.documentElement;
const E = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const out = (href, text, cls = "") => `<a href="${E(href)}" ${cls ? `class="${cls}"` : ""} ${/^http/.test(href) ? 'target="_blank" rel="noopener"' : ""}>${E(text)}</a>`;
const links = p => p.link || p.code ? `<div class="row">${p.link ? out(p.link, p.button || "Open it", "btn") : ""}${p.video ? `<button class="see" data-video="${projects.indexOf(p)}" aria-label="Watch the ${E(p.name)} video">Watch</button>` : ""}${p.broke ? `<button class="see" data-broke="${projects.indexOf(p)}" aria-label="What broke in ${E(p.name)}">What broke</button>` : ""}${p.code ? out(p.code, p.video ? "Code" : "See the code") : ""}</div>` : "";
const contact = `<div class="row">${out("mailto:" + me.email, me.email, "btn")}<span class="row">${me.links.map(l => out(l[1], l[0])).join("")}${me.resume ? `<button class="see" data-resume>Resume</button>` : ""}</span></div>`;
const from = `${me.study}`, first = +years[0].year, now = years.filter(y => +y.year <= new Date().getFullYear()).length;
const words = ["", "One year", "Two years", "Three years", "Four years", "Five years", "Six years", "Seven years", "Eight years", "Nine years", "Ten years"], about = `${words[now] || now + " years"} of building`;
void first;

/* film captions */
const cap = (id, html, cls = "", style = "") => `<section class="cap ${cls}" id="c-${id}" ${style ? `style="${style}"` : ""}>${html}</section>`;
// reporound: ok, every value goes through E() and comes from projects.js
$("caps").innerHTML = cap("top", `<h1 style="font:inherit"><p>${E(me.hello)}</p></h1><div class="row"><button class="btn" data-go="work">See my work</button><button class="see" data-sound>Turn on the sound</button></div>`)
  + cap("work", "<h2>Walk through my work</h2>")
  + projects.map((p, i) => cap("p" + i, p.big ? `<p>${E(p.line)}</p>${links(p)}` : `<h2>${E(p.name)}</h2><p>${E(p.line)}</p>${links(p)}`, p.big ? "mid low" : "mid", p.big ? `--c:${E(p.ink)};--b:${E(p.ink)};--bt:${E(p.wall)}` : "")).join("")
  + (story ? cap("story", `<h2>${E(story.title)}</h2><p>${E(story.text)}</p>`, "tale") : "")
  + cap("about", `<h2>${E(about)}</h2><p>${E(from)}</p>`, "mid")
  + years.map((y, i) => cap("y" + i, `<p>${E(y.text)}</p>${y.alt ? `<div class="row"><button class="see" data-cert="${i}">See the certificate</button></div>` : ""}`, y.img ? "mid cert" : "mid")).join("")
  + cap("talk", `<div><p>${E(me.ask)}</p>${contact}</div>`);

/* quick view */
// reporound: ok, every value goes through E() and comes from projects.js
$("plain").innerHTML = `<div class="over" id="q-top"><picture><source media="(max-aspect-ratio:9/10)" srcset="img/hero-phone.webp"><img src="img/hero-laptop.webp" alt="${E(me.full)} in front of his name in giant red letters"></picture><div><p>${E(me.hello)}</p></div></div><div id="q-work"></div>`
  + projects.filter(p => p.big).map(p => `<section class="big" style="--w:${E(p.wall)};--i:${E(p.ink)};--b:${E(p.ink)};--bt:${E(p.wall)}"><h2 ${p.title ? `style="color:${E(p.title)}"` : ""}>${E(p.name)}</h2><img src="${E(p.img)}" width="1280" height="800" loading="lazy" alt="Screen of ${E(p.name)}"><div><p>${E(p.line)}</p>${links(p)}</div></section>`).join("")
  + `<section class="few"><h2>More projects</h2><div>${projects.filter(p => !p.big).map(p => `<article><img src="${E(p.img)}" width="1280" height="800" loading="lazy" alt=""><p><b>${E(p.name)}.</b> ${E(p.line)}</p>${p.link ? `<div style="margin-top:14px">${links(p)}</div>` : links(p)}</article>`).join("")}</div></section>`
  + (story ? `<section class="chain"><h2>${E(story.title)}</h2><p>${E(story.text)}</p><ol>${story.names.map((n, i) => { const p = projects.find(q => q.name === n); return p ? `<li><img src="${E(p.img)}" width="1280" height="800" loading="lazy" alt=""><b>${E(n)}</b> ${E(story.does[i])}</li>` : ""; }).join("")}</ol></section>` : "")
  + `<section class="time" id="q-about"><h2>${E(about)}</h2><p>${E(from)}</p><ol>${years.map(y => `<li><b>${E(y.year)}</b>${E(y.text)}${y.alt ? `<button class="thumb" data-cert="${years.indexOf(y)}" aria-label="Open the ${E(y.year)} certificate"><img loading="lazy" src="${E(y.img)}" alt="${E(y.alt)}"></button>` : ""}</li>`).join("")}</ol></section>`
  + `<div class="over" id="q-talk"><picture><source media="(max-aspect-ratio:9/10)" srcset="img/talk-phone.webp"><img loading="lazy" src="img/talk-laptop.webp" alt="${E(me.full)} in front of the words Let's talk"></picture><div><p>${E(me.ask)}</p>${contact}</div></div>`;

function show(src, alt, pdf) {
  const d = $("cert"), i = d.querySelector("img"), a = d.querySelector("a"); i.src = src; i.alt = alt; a.hidden = !pdf; if (pdf) a.href = pdf; d.classList.toggle("page", !!pdf); d.showModal(); d.scrollTop = 0;
}
/* video window: the film rests while a video plays */
const box = $("watch"), clip = box.querySelector("video"), sorry = box.querySelector("p");
function watch(p) {
  const a = box.querySelector("a"); a.href = p.code || p.video; clip.hidden = false; sorry.hidden = true; clip.setAttribute("aria-label", `${p.name} video`); clip.src = p.video;
  if (!document.body.classList.contains("plain")) film?.play(false); sound.rest(true); box.showModal(); clip.play().catch(() => {});
}
clip.addEventListener("error", () => { if (clip.getAttribute("src")) { clip.hidden = true; sorry.hidden = false; } });
box.addEventListener("close", () => { sound.rest(false); clip.pause(); clip.removeAttribute("src"); clip.load(); if (!document.body.classList.contains("plain")) film?.play(true); });
box.addEventListener("click", e => { if (e.target === box || e.target.closest("button")) box.close(); });
let film = null, starting = null, dead = false;
const caps = Object.fromEntries([...document.querySelectorAll(".cap")].map(e => [e.id.slice(2), e]));
function start() {
  return starting ||= import("./film.js").then(m => m.startFilm({ canvas: $("film"), caps, track: $("track"), onInk: c => { $("nav").style.color = c || ""; }, onReady: f => { film = window.film = f; root.classList.add("ready"); } }))
    .catch(e => { console.error(e); dead = true; plain(true); $("view").hidden = true; });
}
/* sound: off until somebody asks for it. The choice is remembered, but a browser needs one click before it may play. */
const sound = new Sound(), keep = v => { try { return v === undefined ? localStorage.getItem("sound") : localStorage.setItem("sound", v); } catch { return null; } };
let seen = "", quietHit = 0;
function hear(v) {
  const on = sound.toggle(v); keep(on ? "on" : "off"); $("sound").setAttribute("aria-pressed", on); $("sound").setAttribute("aria-label", on ? "Turn off the sound" : "Turn on the sound"); $("sound").querySelector("span").textContent = on ? "Sound on" : "Sound off";
  for (const b of document.querySelectorAll("[data-sound]")) b.textContent = on ? "Turn off the sound" : "Turn on the sound"; if (on && !listening) { listening = true; requestAnimationFrame(listen); }
}
let listening = false;
function listen() {
  if (!sound.on) { listening = false; return; } requestAnimationFrame(listen); const s = document.body.classList.contains("plain") ? null : film?.state; sound.update(s ? s.place : .5, s ? s.speed : 0); if (!s) return;
  if (s.hit > .009 && performance.now() > quietHit) { quietHit = performance.now() + 110; sound.land(Math.min(1, s.hit * 28)); }
  if (s.beat !== seen) { seen = s.beat; const i = /^p(\d+)$/.exec(seen); if (i) sound.open(+i[1]); else if (seen === "talk") sound.open(2); }
}
$("sound").onclick = () => hear(!sound.on);
document.addEventListener("visibilitychange", () => sound.rest(document.hidden));
if (keep() === "on") { const first = e => { removeEventListener("pointerup", first); removeEventListener("keydown", first); if (!sound.on && !e.target?.closest?.("#sound,[data-sound]")) hear(true); }; addEventListener("pointerup", first); addEventListener("keydown", first); }
function plain(v) {
  root.classList.toggle("plain", v); document.body.classList.toggle("plain", v); $("view").textContent = v ? "3D view" : "Quick view"; $("view").setAttribute("aria-pressed", v);
  film?.play(!v); if (!v && !dead) start(); scrollTo(0, 0);
}
$("view").onclick = () => plain(!document.body.classList.contains("plain"));
addEventListener("film-lost", () => { dead = true; plain(true); $("view").hidden = true; });
document.addEventListener("click", e => {
  if (e.target.closest("[data-sound]")) { hear(!sound.on); return; } if (e.target.closest("button,a")) sound.click();
  if (e.target.closest("[data-resume]")) { show(me.resume.img, `Resume of ${me.full}`, me.resume.pdf); return; }
  const w = e.target.closest("[data-video]"); if (w) { watch(projects[w.dataset.video]); return; }
  const k = e.target.closest("[data-broke]"); if (k) { const p = projects[k.dataset.broke], d = $("broke"); d.querySelector("h2").textContent = p.name; d.querySelector("p").textContent = p.broke; d.showModal(); return; }
  if (e.target.id === "broke" || e.target.closest("#broke button")) { $("broke").close(); return; }
  const c = e.target.closest("[data-cert]"); if (c) { const y = years[c.dataset.cert]; show(y.img, y.alt); return; }
  if (e.target.closest("#cert") && !e.target.closest("a")) { $("cert").close(); return; }
  const b = e.target.closest("[data-go]"); if (!b) return; const id = b.dataset.go;
  if (document.body.classList.contains("plain")) $("q-" + id)?.scrollIntoView({ behavior: "smooth" }); else film?.go(id);
});
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
if (matchMedia("(prefers-reduced-motion:reduce)").matches || location.hash === "#quick") plain(true); else start();
