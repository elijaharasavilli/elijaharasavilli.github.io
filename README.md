# Elijah Arasavilli, portfolio

Live: https://elijaharasavilli.github.io/

A 3D film you move by scrolling. Plain HTML, CSS and JavaScript with three.js. No build step.

## Add a project

1. Put its screenshot in the `img` folder (1280 x 800, `.webp` or `.png`).
2. Open `projects.js`, copy one block, paste it, change the words.
3. Commit and push. The room, the 3D name, the door and the camera path are made for you.

`big: true` gives the project its own coloured room. Without it, the project hangs in the hall.

## Change other things

- A new year or certificate: the `years` list in `projects.js`.
- Resume: replace `Elijah-Arasavilli-Resume.pdf` and `img/resume.webp`.

## See it on your computer

```
python -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` by double click does not work, because browsers block modules from files.

## Credits

[three.js](https://threejs.org) (MIT). Fonts: Anton and Instrument Sans (SIL Open Font License).
