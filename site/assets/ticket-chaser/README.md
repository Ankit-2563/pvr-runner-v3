# Ticket Chaser — static assets

Files here are served as **`/site/assets/ticket-chaser/...`** when using `npx serve .` from the repo root.

## UI (WebP)

| Path | Use |
|------|-----|
| `ui/intro/` | `intro-bg.webp`, `register-bg.webp`, `instructions-bg.webp`, `pvr-inox-logo.webp`, `s1-board.webp`, `s1_txt.webp`, `s1-button.webp` |
| `ui/registration/` | `s2-button.webp`, `boy.webp`, `girl.webp` (character pick on instructions) · `s3-instructions.webp` |
| `ui/results/` | Win/lose illustration, popcorn character, golden ticket |
| `ui/leaderboard/` | Badge / header art |
| `ui/shared/` | Buttons, repeating textures, fonts if self-hosted |

## 3D (Three.js — runtime)

Gameplay is built with **Three.js** on `site/pages/gameplay.html`. Load assets with `GLTFLoader` (`.glb` / `.gltf`).

| Path | Use |
|------|-----|
| `3d/models/` | **One `.glb` per object** — player, obstacles, collectibles, props |
| `3d/scene/` | Optional static set pieces (track chunk, environment block) |
| `3d/textures/` | Maps only when not embedded in the GLB |
| `3d/materials/` | Optional material / shader data |
| `3d/source/` | Blender **`.blend`** sources (not loaded by the game) |

### Export rules

- **Do not** ship `.blend` to the browser — export **GLB** from Blender.
- **Separate GLBs** for anything you spawn, swap, or update independently.
- **One environment GLB** is fine for static geometry that never spawns alone.
- Apply **+Y up**, consistent **scale** (meters), and **apply transforms** before export.
- **Export the running animation**: on **boy-model** (Armature), assign the **running** action, then glTF export with **Animation** enabled (clip name should be `running` in the file).
- **Export the Blender camera** (required for gameplay framing):
  1. `File → Export → glTF 2.0 (.glb)`
  2. Under **Include**, enable **Cameras** (your Outliner `Camera` object is not included by default)
  3. Export the whole scene (not “Selected Objects” only, unless the Camera is selected too)
  4. Overwrite `3d/scene.glb` in this repo  
  Gameplay copies that camera’s position, rotation, and FOV into Three.js.
- Keep triangle counts mobile-friendly; use **Draco** compression if files are large.

HUD overlays (countdown, score, timers) stay as **HTML/CSS** on top of the canvas, not in these folders.

## Lighting in gameplay (`site/js/game/scene.js`)

**Area light:** The Blender `Area` empty becomes a `RectAreaLight` (position, rotation, size from the export). Tune `AREA_LIGHT_INTENSITY` in `scene.js`.
