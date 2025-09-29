# Lava Runtime Spec Loading

This document explains how to run the project locally and load a Lava spec JSON at runtime into the Excalidraw app.

## What changed in this branch

- Fixed a TypeScript error in `packages/excalidraw/lava/convert.ts` ensuring list items are always treated as an array.
- Fixed ESLint import-order and Prettier formatting warnings in `excalidraw-app/App.tsx`.
- Exposed a small runtime hook in the app that lets you load a Lava spec at runtime via a global helper: `window.loadLavaSpec(spec)`.

## Run the app

From the repo root:

```bash
yarn start
```

This starts the development server for the app at http://localhost:3000 (or the next available port).

## Load a spec at runtime

The app exposes a global helper `window.loadLavaSpec(spec)` which converts a Lava spec to Excalidraw elements and replaces the current scene with those elements.

### Option A — Paste JSON in the browser console

1. Open the app (e.g. http://localhost:3000).
2. Open DevTools Console.
3. Paste:

```js
const spec = {
  screens: [
    {
      name: "Home",
      components: [
        { type: "text", value: "Welcome!" },
        { type: "list", label: "Todos", items: ["Item 1", "Item 2"] },
      ],
    },
  ],
  strings: {},
};
window.loadLavaSpec(spec);
```

### Option B — Load a JSON file from `public/`

1. Put your JSON file in `excalidraw-app/public`, e.g. `excalidraw-app/public/spec.json`.
2. In the DevTools Console:

```js
fetch("/spec.json")
  .then((r) => r.json())
  .then((spec) => window.loadLavaSpec(spec));
```

## Spec shape (summary)

- `spec.screens`: array of screens. Each screen can contain `components`.
- `component.type`: supported examples include `text`, `list`, `button`, `image`, `container`, `chart`, `navbar`, `form`, `view`.
- `spec.strings`: optional dictionary for resolving string paths if you reference them like `"home.title"`.

## Notes

- If `window.loadLavaSpec` is undefined, wait for the app to initialize or refresh the page and try again.
- The converter resides in `packages/excalidraw/lava/convert.ts` and is wired in `excalidraw-app/App.tsx`.