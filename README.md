# foil UV — Pure Static Browser 3D Auto-UV Unwrapper

100% client-side, zero-backend, zero-CDN WebAssembly UV unwrapping web app powered by [codepawl/foil](https://github.com/codepawl/foil) and [Three.js](https://threejs.org/).

- Supports `.glb`, `.gltf`, `.obj`, `.stl` drag-and-drop
- Runs `foil_wasm.wasm` inside a background Web Worker (never freezes UI)
- Interactive 3D WebGL preview (`Per-Island Color + Checker`, `Checker`, `Clay`, `Red Seams`) + 2D UV Atlas
- One-click export: `.glb` (with new UVs), Island-colored `.glb`, `.obj`, and `2048x2048` UV layout `.png`
- Bilingual UI (`繁體中文` / `English`)

## Deploy to GitHub Pages (30 seconds)

1. Create a new GitHub repository and upload all files in this folder (`index.html`, `app.js`, `worker.js`, `foil.js`, `foil_wasm.wasm`, `.nojekyll`, `samples/`, `vendor/`).
2. Open **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, choose **`main`** and **`/ (root)`**, then click **Save**.
4. Wait ~30 seconds and open `https://<your-username>.github.io/<repo-name>/`.

## Deploy to Vercel

1. Push this folder to GitHub and import the repository in Vercel (Framework Preset: **Other**, Build Command: leave empty, Output Directory: `.`), **or** run `npx vercel --prod` inside this folder.
