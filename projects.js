/* ELIJAH: THIS IS THE ONLY FILE YOU EDIT.

   Add a project:
   1. Put its screenshot in the img folder (1280 x 800, .webp or .png).
   2. Copy one block below, paste it where you want it, change the words.
   The film makes the room, the letters, the door and the camera path for it.

   big: true  -> it gets its own coloured room. Keep 6 or less big ones.
   no big     -> it hangs in the "more projects" hall.
   wall, ink  -> room colour, and the colour of the letters and text on it.
   door       -> what its screen does when you scroll through it.
                 Big rooms: "chain", "print", "power", "steps", "chart", "crash", "swing" or "bars".
                 The hall:  "rail", "page", "cut", "chat" or "turn".
   video      -> the link of the video in its GitHub README. It adds a "Watch" button.
   broke      -> a true story about something that went wrong. It adds a "What broke" button. */

export const projects = [
  {
    name: "Saatchi", big: true, img: "img/saatchi.webp",
    wall: "#2457d6", ink: "#ffffff", title: "#ffd27a", door: "chain",
    line: "For cyber crime police. It shows who really used a bank account, attacks its own case like a defence lawyer, and works out each victim's money. All data is invented.",
    button: "Open the demo", link: "https://elijaharasavilli.github.io/Saatchi/",
    broke: "I let a bigger AI model write the practice talk with a fraudster. It forgot its role and warned him to be careful online. So now no chat model writes a sentence. It may only pick from a list that I can check.",
    code: "https://github.com/elijaharasavilli/saatchi",
  },
  {
    name: "Clinturn", big: true, img: "img/clinturn.webp",
    wall: "#8fe3c0", ink: "#06261b", door: "print",
    line: "For small clinics. Patients book by WhatsApp or a missed call, the slip prints when they walk in, and the doctor still writes with a pen. WhatsApp and calls are in test mode.",
    broke: "The waiting room screen should say every name. For three of the four people in my demo it only rang a bell, because the computer had no Tamil or Telugu voice. Now each clinic picks its language, and the screen says when a voice is missing.",
    code: "https://github.com/elijaharasavilli/vaani",
    video: "https://github.com/user-attachments/assets/fd1b259b-0abb-4b07-8740-0952da1e830e",
  },
  {
    name: "Blackout", big: true, img: "img/blackout.webp",
    wall: "#ffb75e", ink: "#1d1206", door: "power",
    line: "A real AI runs two 3D cities. Break its answers and one goes dark, the guarded one stays lit. Then protect it yourself.",
    button: "Black out a city", link: "https://elijaharasavilli.github.io/blackout/",
    broke: "My first recording ran on real AI, and one answer was missing. The AI was fine. My own time limit was too short, so I had cut it off. I fixed the limit and recorded everything again.",
    code: "https://github.com/elijaharasavilli/blackout",
    video: "https://github.com/user-attachments/assets/b9841a6c-5401-4980-b107-5091acb27dbe",
  },
  {
    name: "PathFinder", big: true, img: "img/pathfinder.webp",
    wall: "#ff5a5f", ink: "#22060a", door: "steps",
    line: "A student picks a career. The app gives one small plan a day, video lessons in four languages and an AI interview.",
    button: "Try it, no account", link: "https://pathfinderstudents.vercel.app",
    broke: "Sometimes the AI scored an interview and sent back text the app couldn't read, so the student got nothing. Now it reads each answer again on its own, and a score always comes.",
    code: "https://github.com/elijaharasavilli/pathfinder-students",
    video: "https://github.com/user-attachments/assets/48209a45-2e99-4357-97d8-bac34f1499be",
  },
  {
    name: "Ask India's Data", big: true, img: "img/aid.webp",
    wall: "#c6f432", ink: "#10140a", door: "chart",
    line: "Ask a question about India in plain words. The AI writes the SQL and shows where every number came from.",
    button: "Ask something", link: "https://ask-indias-data.onrender.com",
    broke: "One visitor waited 51 seconds, because a busy model said nothing at all and the app kept waiting. Now a second model is asked after 12 seconds and the first good answer wins.",
    code: "https://github.com/elijaharasavilli/Ask-Indias-Data",
    video: "https://github.com/user-attachments/assets/f2b33040-7b7d-41e7-bdc0-9aba8ab630f0",
  },
  {
    name: "ChaosLLM", big: true, img: "img/chaosllm.webp",
    wall: "#1b3344", ink: "#f3f5f4", title: "#ff4b38", door: "crash",
    line: "Car makers crash cars before selling them. This does the same to AI apps, then shows the line that broke.",
    button: "See a crash", link: "https://elijaharasavilli.github.io/chaosllm/",
    broke: "My own test of AI models was unfair in one case. The question left out a detail the models needed, so both failed it. I threw those results away and wrote the test again.",
    code: "https://github.com/elijaharasavilli/chaosllm",
    video: "https://github.com/user-attachments/assets/5721310c-e6a3-4df9-90f1-e7bb9f70e986",
  },
  {
    name: "Pointsman", img: "img/pointsman.webp", door: "rail",
    line: "When one AI model goes down, it moves the call to a healthy one before the user notices.",
    button: "Try the demo", link: "https://pointsman.onrender.com",
    broke: "A model can answer fast, politely and wrong. Switching models doesn't help if nobody notices. So the app can now send a rule, like \"never less power than the city needs\", and a bad answer is asked again.",
    code: "https://github.com/elijaharasavilli/pointsman",
    video: "https://github.com/user-attachments/assets/955895b7-04d3-4d10-bc4f-0fefa5837a78",
  },
  {
    name: "RepoRound", img: "img/reporound.webp", door: "page",
    line: "It reads your code like a senior engineer, marks it in red pen, then interviews you about it.",
    button: "See a finished review", link: "https://reporound-qmea.onrender.com/#/review/example",
    broke: "I nearly put it online with one shared list. Every visitor could have opened everybody's interviews and resumes. Now an interview opens only in the browser that gave it.",
    code: "https://github.com/elijaharasavilli/reporound",
    video: "https://github.com/user-attachments/assets/7bc5c104-d3b5-4103-8f01-89a9898f2d17",
  },
  {
    name: "AutoReel AI", img: "img/autoreel.webp", door: "cut",
    line: "One long video goes in. A whole series of Reels comes out, with subtitles, and posts itself on time.",
    broke: "One night two series stopped. The server had asked for a new link one moment too early, remembered \"no such address\", and never looked again. Now it waits for the link and checks it the way Instagram does.",
    button: "See the cuts", link: "https://elijaharasavilli.github.io/autoreel-ai/",
    code: "https://github.com/elijaharasavilli/autoreel-ai",
    video: "https://github.com/user-attachments/assets/1e7ddcbe-2a62-4688-a422-a4d5926e9bb6",
  },
  {
    name: "CampusBot", img: "img/campusbot.webp", door: "chat",
    line: "Students type two letters in Telegram and get the question bank, their exam seat or today's classes.",
    broke: "The bot asked if the college was closed. I typed \"Yes\", and it sent me a PDF, because it searched for the word. Now an answer to its question counts as an answer.",
    code: "https://github.com/elijaharasavilli/campusbot",
    video: "https://github.com/user-attachments/assets/79340113-a3bd-4ba0-8f96-4f25ca9b2158",
  },
];

/* The four that belong together. They hang on one wire, in this order. Take the whole block away and the scene is gone. */
export const story = {
  title: "Four of them are one story",
  text: "ChaosLLM breaks an AI app. Pointsman keeps it alive. Blackout lets you watch both in a city. And Ask India's Data, a live site, sends every AI call through Pointsman.",
  names: ["ChaosLLM", "Pointsman", "Blackout", "Ask India's Data"],
  does: ["breaks", "protects", "shows", "runs on it"],
};

/* Add a new year at the end when it comes.
   img is optional: a certificate or a photo from that year. It hangs beside the number. */
export const years = [
  { year: "2024", text: "I started my degree, built the API for a satellite explorer at Smart India Hackathon, and took two AI workshops at IIT Madras.",
    img: "img/cert-2024.webp", alt: "Certificate: Artificial Intelligence with Deep Learning workshop, Mechanica, IIT Madras, 9 November 2024" },
  { year: "2025", text: "A 45 hour deep learning bootcamp with Mechanica, IIT Madras. I built a model that predicts if airline customers are happy.",
    img: "img/cert-2025.webp", alt: "Certificate: 45 hour bootcamp, Artificial Intelligence with Deep Learning, June to July 2025" },
  { year: "2026", text: "Finished the AI course at Elewayte. Amazon ML Challenge with my team. Ten AI projects, built and tested.",
    img: "img/cert-2026.webp", alt: "Certificate: Artificial Intelligence course, Elewayte, December 2025 to January 2026" },
  { year: "2027", text: "AI engineer internship. Maybe with your team?", img: "img/frame-2027.webp" },
];

export const me = {
  first: "ELIJAH", split: 3, photo: "color", // "bw" = black and white, "color" = colour
  full: "Elijah Arasavilli",
  hello: "I build AI apps, break them on purpose, and ship them.",
  study: "Third year B.Tech in Computer Science Engineering (CSE) at Jeppiaar University in Chennai. CGPA 9.38 out of 10.",
  ask: "I'm looking for an AI engineer internship for 2027.",
  email: "elijaharasavilli@gmail.com",
  resume: { pdf: "Elijah-Arasavilli-Resume.pdf", img: "img/resume.webp" }, // change both files when your resume changes
  links: [["GitHub", "https://github.com/elijaharasavilli"], ["LinkedIn", "https://www.linkedin.com/in/elijaharasavilli"]],
};
