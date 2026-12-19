# Tasks

A small, offline-first todo app with no dependencies and no build step.

## Run it

Open `index.html` in any modern browser. That's it.

Optional local server:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Features

- Add, complete, edit (double-click or pencil), and delete tasks
- Filter by All / Active / Done
- Mark all complete and clear completed in one click
- Drag tasks to reorder, or use Alt + ↑/↓ while a task checkbox is focused
- Light and dark themes (follows your system by default, including live changes)
- Everything is saved to `localStorage`, so it survives reloads
- In-place updates keep keyboard focus on the task you are using
- Inputs are sanitised on load, so duplicate IDs or malformed stored data cannot break the list
- Keyboard friendly: `/` jumps to the input, Enter saves an edit, Escape cancels

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Markup and theme bootstrapping |
| `styles.css` | Design tokens, layout, light/dark themes |
| `app.js` | State, persistence, rendering, drag & drop |

Data lives under the `tasks.v1` localStorage key; clearing site data resets the app.
