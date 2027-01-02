# Elijah Arasavilli, portfolio

[![CI](https://github.com/elijaharasavilli/elijaharasavilli.github.io/actions/workflows/ci.yml/badge.svg)](https://github.com/elijaharasavilli/elijaharasavilli.github.io/actions/workflows/ci.yml)

**Live: https://elijaharasavilli.github.io/**

A 3D film you move by scrolling. You walk through my projects, watch their videos, read what broke in each one, and end at my contact.

[![The first screen: Elijah in front of his name in giant red letters](img/preview.jpg)](https://elijaharasavilli.github.io/)

## Features

- **Every project has its own room and its own moment.** A chain breaks, a slip prints and flies past you, the power goes out, a screen folds into steps or grows into a chart. The room, the 3D letters and the camera path are made from a few lines of text.
- **Watch and What broke.** Each project has its video and a true story about something that went wrong.
- **Quick view.** One plain page with everything, for people in a hurry. It also opens by itself when a phone asks for less motion or can't draw 3D.
- **Sound made with code.** It is off until you turn it on.

## Tech stack

Plain HTML, CSS and JavaScript with [three.js](https://threejs.org). No framework, no build step, no tracking.

| File | What it does |
|---|---|
| `projects.js` | All the words: projects, years, contact. The only file to edit |
| `js/film.js` | The 3D rooms and the camera |
| `js/doors.js` | What each screen does when you scroll through it: metal, paper, sparks and light |
| `js/page.js` | The text on the film, the menu, the quick view and the windows |
| `js/reflector.js`, `js/sound.js` | The wet floor, and the sound |
| `tests/site.test.mjs` | Checks the words, the pictures and the links inside the site |

## Run it on your computer

```
python -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` by double click does not work, because browsers block modules from files.

## Tests

```
node --test tests/site.test.mjs
```

They need only Node 20 or newer, nothing to install. They run on every push.

## How to use it: add a project

1. Put its screenshot in the `img` folder (1280 x 800, `.webp` or `.png`).
2. Open `projects.js`, copy one block, paste it, change the words.
3. Run the tests, commit and push.

For example:

```js
{
  name: "My project", img: "img/my-project.webp",
  line: "One sentence that says what it does.",
  button: "Try it", link: "https://example.com",
  code: "https://github.com/you/my-project",
},
```

`big: true` gives the project its own coloured room. Without it, the project hangs in the hall.

- A new year or certificate: the `years` list in `projects.js`.
- Resume: replace `Elijah-Arasavilli-Resume.pdf` and `img/resume.webp`.

## Licence

The code is [MIT](LICENSE). My photos, resume and certificates are not. Fonts: Anton and Instrument Sans (SIL Open Font License).
