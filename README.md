# Google × Amazon — 4D Brand Motion Story

An interactive real-time **3D / 4D brand storytelling experience** built with **React, TypeScript, Vite, and Three.js**.  
Instead of placing two static logos side by side, this motion piece visualizes the narrative bridge between **curiosity** and **real-world fulfillment**:

> **Google** rolls forward as a spark of human curiosity → a **real rigged human worker** steps in, lifts the discovery, and loads it into a heavy **Amazon Prime showcase truck** → the truck drives forward across a golden-hour logistics yard, printing **`amazon`** letter-by-letter along one continuous line beneath its path.

---

## Storyboard & Purpose

| Phase | Visual Choreography | Purpose Behind the Scene |
| :--- | :--- | :--- |
| **01 · Curiosity in Motion** | An extruded 3D beveled **Google “G”** rolls across textured asphalt and settles upright with grounded shadows and dust puffs. | **Google** symbolizes the origin of every idea — turning questions into motion. |
| **02 · Human Effort & Purpose** | A rigged **3D human worker** walks up using motion-captured locomotion, crouches, wraps both hands around the logo via world-space 2-bone IK, climbs the hydraulic ramp, and places it inside the illuminated truck bay. | Technology alone stays digital — **human effort** connects discovery to execution. |
| **03 · Intelligence Meets Delivery** | The **Amazon Prime box semi-truck** accelerates forward with spinning tandem wheels, engine suspension vibration, and headlight beams, printing **`a m a z o n`** sequentially behind it. | When intelligence rides inside scalable logistics, intent becomes physical reality. |
| **04 · The Purpose Unveiled** | The `#FF9900` **Amazon Smile Arrow** sweeps cleanly beneath the line while the Google “G” remains glowing inside the panoramic showcase bay. | **From A to Z:** bridging what you imagine and search with what arrives at your door. |

---

## Key Technical Highlights

- **Authentic Vector Logo Extrusions (`SVGLoader`)**: Official Google “G” and Amazon wordmark + Smile Arrow geometry stored in `public/logos/` and `src/assets/logos.ts`, converted to smooth beveled 3D meshes with corrected outward winding (`src/engine/svgMeshBuilder.ts`).
- **Rigged 3D Human Worker (`GLTFLoader` + 2-Bone IK)**: Uses a full-body rigged character (`public/models/masculine_worker.glb`) paired with `Idle` and `Walk` animation clips (`anim_idle.glb`, `anim_walk.glb`). Unlit materials are upgraded to lit `MeshStandardMaterial` for realistic sunlight shading, and world-space bone aiming aligns both arms cleanly onto the Google logo (`src/engine/workerCharacter.ts`).
- **Original-Style Amazon Prime Commercial Truck**: Custom multi-part truck featuring curved aerodynamic hood, roof wind deflector, chrome grille & exhaust stacks, DOT conspicuity tape, visible cab dashboard/steering wheel & wipers, treaded tandem rear wheels, animated hydraulic tailgate ramp, and glass showcase bay (`src/engine/amazonTruck.ts`).
- **4D Environment & Post-Processing**: Procedural aggregate asphalt & roughness maps (`src/engine/proceduralTextures.ts`), golden-hour equirectangular sky IBL reflections, fulfillment yard backdrop, dust particle puffs, `EffectComposer` + `UnrealBloomPass` + `ACESFilmicToneMapping`, and aspect-aware dynamic camera framing (`src/engine/storyEngine.ts`).
- **Atmospheric Editorial Backdrop Typography**: Clean purpose narration rendered in the upper sky horizon with zero cluttered controls or video progress bars (`src/App.tsx`, `src/styles/main.css`). Drag anytime to orbit 360°; double-click to return to the director camera.

---

## Tech Stack

- **Framework**: React 19 + TypeScript + Vite 8
- **3D Engine**: Three.js (`GLTFLoader`, `SVGLoader`, `OrbitControls`, `EffectComposer`, `UnrealBloomPass`)
- **Typography**: `Syne` & `Plus Jakarta Sans`

---

## Project Structure

```text
├── public/
│   ├── logos/                  # Extracted authentic SVG logos (Google, Amazon, Merged)
│   └── models/                 # Rigged male worker GLB + Walk/Idle animation GLBs
├── src/
│   ├── assets/logos.ts         # SVG path definitions & brand palette constants
│   ├── engine/
│   │   ├── amazonTruck.ts      # Detailed multi-part 3D Amazon Prime semi-truck
│   │   ├── proceduralTextures.ts # Asphalt, tire tread, DOT safety tape, sky textures
│   │   ├── storyEngine.ts      # 4D choreography, camera framing, HDR bloom & yard scene
│   │   ├── svgMeshBuilder.ts   # SVG-to-3D ExtrudeGeometry builder & pivot alignment
│   │   └── workerCharacter.ts  # GLB skeletal mixer + world-space 2-bone arm IK
│   ├── styles/main.css         # Fullscreen canvas & sky-backdrop purpose typography
│   ├── App.tsx                 # Root viewport & live phase purpose display
│   └── main.tsx                # Application entry point
├── index.html
└── package.json
```

---

## Local Development

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Type-check and build for production
npm run build
```

---

## Attributions

- Brand marks (`Google` and `Amazon` logos) belong to their respective owners and are used here strictly as an artistic 3D motion-design study.
- Character mesh and locomotion clips sourced from the open-source Ready Player Me `animation-library`.
