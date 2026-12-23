/* ELIJAH: THIS IS THE ONLY FILE YOU EDIT.

   Add a project:
   1. Put its screenshot in the img folder (1280 x 800, .webp or .png).
   2. Copy one block below, paste it where you want it, change the words.
   The film makes the room, the letters, the door and the camera path for it.

   big: true  -> it gets its own coloured room. Keep 3 or 4 big ones.
   no big     -> it hangs in the "more projects" hall.
   wall, ink  -> room colour, and the colour of the letters and text on it.
   door       -> how its screen opens: "swing", "bars" or "crash".            */

export const projects = [
  {
    name: "PathFinder", big: true, img: "img/pathfinder.webp",
    wall: "#ff5a5f", ink: "#22060a", door: "swing",
    line: "A student picks a career. The app gives one small plan a day, video lessons in four languages and an AI interview.",
    button: "Open the app", link: "https://pathfinderstudents.vercel.app",
    code: "https://github.com/elijaharasavilli/pathfinder-students",
  },
  {
    name: "Ask India's Data", big: true, img: "img/aid.webp",
    wall: "#c6f432", ink: "#10140a", door: "bars",
    line: "Ask a question about India in plain words. The AI writes the SQL and shows where every number came from.",
    button: "Ask something", link: "https://ask-indias-data.onrender.com",
    code: "https://github.com/elijaharasavilli/Ask-Indias-Data",
  },
  {
    name: "ChaosLLM", big: true, img: "img/chaosllm.webp",
    wall: "#1b3344", ink: "#f3f5f4", title: "#ff4b38", door: "crash",
    line: "Car makers crash cars before selling them. This does the same to AI apps, then shows the line that broke.",
    button: "See a crash", link: "https://elijaharasavilli.github.io/chaosllm/",
    code: "https://github.com/elijaharasavilli/chaosllm",
  },
  {
    name: "Pointsman", img: "img/pointsman.webp",
    line: "When one AI model goes down, it moves the call to a healthy one before the user notices.",
    button: "Try the demo", link: "https://pointsman.onrender.com",
    code: "https://github.com/elijaharasavilli/pointsman",
  },
  {
    name: "RepoRound", img: "img/reporound.webp",
    line: "It reads your code like a senior engineer, marks it in red pen, then interviews you about it.",
    code: "https://github.com/elijaharasavilli/reporound",
  },
  {
    name: "AutoReel AI", img: "img/autoreel.webp",
    line: "One long video goes in. A whole series of Reels comes out, with subtitles, and posts itself on time.",
    code: "https://github.com/elijaharasavilli/autoreel-ai",
  },
  {
    name: "CampusBot", img: "img/campusbot.webp",
    line: "Students type two letters in Telegram and get the question bank, their exam seat or today's classes.",
    code: "https://github.com/elijaharasavilli/campusbot",
  },
];

/* Add a new year at the end when it comes.
   img is optional: a certificate or a photo from that year. It hangs beside the number. */
export const years = [
  { year: "2024", text: "I started my degree, built the API for a satellite explorer at Smart India Hackathon, and took two AI workshops at IIT Madras.",
    img: "img/cert-2024.webp", alt: "Certificate: Artificial Intelligence with Deep Learning workshop, Mechanica, IIT Madras, 9 November 2024" },
  { year: "2025", text: "A 45 hour deep learning bootcamp with Mechanica, IIT Madras. I built a model that predicts if airline customers are happy.",
    img: "img/cert-2025.webp", alt: "Certificate: 45 hour bootcamp, Artificial Intelligence with Deep Learning, June to July 2025" },
  { year: "2026", text: "Finished the AI course at Elewayte. Amazon ML Challenge with my team. Seven AI projects, built and tested.",
    img: "img/cert-2026.webp", alt: "Certificate: Artificial Intelligence course, Elewayte, December 2025 to January 2026" },
  { year: "2027", text: "AI engineer internship. Maybe with your team?", img: "img/frame-2027.webp" },
];

export const me = {
  first: "ELIJAH", split: 3, photo: "color", // "bw" = black and white, "color" = colour
  full: "Elijah Arasavilli",
  hello: "I build AI apps, break them on purpose, and ship them.",
  study: "Third year B.Tech in Computer Science Engineering (CSE) at Jeppiaar University in Chennai. CGPA 9.43 out of 10.",
  ask: "I'm looking for an AI engineer internship for 2027.",
  email: "elijaharasavilli@gmail.com",
  resume: { pdf: "Elijah-Arasavilli-Resume.pdf", img: "img/resume.webp" }, // change both files when your resume changes
  links: [["GitHub", "https://github.com/elijaharasavilli"], ["LinkedIn", "https://www.linkedin.com/in/elijaharasavilli"]],
};
