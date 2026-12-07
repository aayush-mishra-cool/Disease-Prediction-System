# 3D anatomy front end

React + React Three Fiber + Drei + GSAP ScrollTrigger + Framer Motion + Tailwind.
The built site lives in `static/anatomy/` and Flask serves it at `/`, so Node is
only needed when you change the source.

    cd frontend
    npm install
    npm run dev     # live editing (open the printed URL)
    npm run build   # writes ../static/anatomy

The old home page is still at `/home`.

## The model

`src/Body.js` builds the body from three.js shapes: skeleton, muscles, organs,
nerves, blood vessels and lymph nodes. Each mesh has `userData.part` (an id in
`src/data.js` PARTS) and `userData.sys` (used by the system switch).

### Using a real GLB model (placeholder slot)

1. Put the file at `static/anatomy/models/anatomy.glb` (copy it there again after each build, or put it in `frontend/public/models/`).
2. Name meshes after PARTS ids, for example `heart`, `lungs_left`, `brain`, `bones_femur`.
3. Set `MODEL_URL` in `src/Scene.jsx` to `'/static/anatomy/models/anatomy.glb'` and rebuild.

Unmatched meshes count as skin. Use a model whose license allows it (for example
CC-BY models from Sketchfab or BodyParts3D, with credit).

Educational only: the site never says a symptom identifies a disease.

## Scroll film (top of the home page)

`src/Film.jsx` draws `public/film/f001.webp`…`f120.webp` (frames of an AI-generated
rotating-body video, made with Google Gemini) on a canvas and moves a virtual camera
through STOPS while scrolling. To replace the video:

    ffmpeg -i new.mp4 -vf "fps=12,crop=720:720:280:0" -c:v libwebp -quality 72 public/film/f%03d.webp

Then fix the label coordinates in STOPS (pixels of the 720x720 frame) and rebuild.
