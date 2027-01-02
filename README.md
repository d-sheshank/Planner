# Plan my week

A day and week planner that runs in the browser. It opens on a made-up person's week. Visitors can explore three sample people, or answer a few questions to make their own plan.

Open `index.html` from any static web host. There is no build step, server or account.

- `criteria.js`: the planning logic. Turns a plan into a schedule, moves and resizes blocks, and works out where each target stands. No page code.
- `share.js`: saving a plan as a file, putting one in a link, and making text, calendar files and Google Calendar links.
- `samples.js`: the three invented people, two weeks of made-up entries for each, and the plan that the short form makes.
- `app.js`, `index.html`, `style.css`: the screens.
- `test.js`, `example.js`: the tests and their sample plan. Run `node --test test.js`.

Each visitor's changes are saved in their own browser with `localStorage` and are not sent anywhere unless they share it. A shared link holds the plan after the `#`, which is not sent to the web server. When the page runs on claude.ai and Claude is available to the visitor, they can also describe a plan in words, and those words and the current plan go to Claude.

Everyone in the samples is fictional. Do not add real people's details to this folder.
