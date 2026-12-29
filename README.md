# Hold a Galaxy

A galaxy of about 130,000 particles that you control with your bare hands, in the browser.

![Spiral galaxy made of particles](preview.jpg)

## Controls

| Hands | Mouse or touch | What happens |
| --- | --- | --- |
| Pinch or make a fist | Press and hold | A black hole pulls the stars in |
| Let go | Release | Supernova |
| Open palm | Move | Pushes or stirs the stars |
| Peace sign | Space bar or the Next shape button | Next shape |
| Two open palms, moved apart or together | Scroll | Stretch or shrink |

Shapes: spiral galaxy, ringed planet, heart, DNA and knot.

## Run it

There is nothing to build. From this folder:

```
python3 -m http.server 8000
```

Then open http://localhost:8000. You need an internet connection, because the libraries and the hand model load from the web. The camera only works on `localhost` or over https.

## How it works

- **Hand tracking** (`src/tracking.js`): MediaPipe Hand Landmarker, a pretrained model, finds 21 points on each hand. It runs in the browser, and the app does not upload or save the video.
- **Gestures** (`src/gestures.js`): simple geometry on those points decides between pinch, fist, palm and peace sign. A gesture must last three frames before it counts, which hides jitter.
- **Physics** (`src/simulation.js`): each particle is one pixel in a position texture and a velocity texture. Shaders update every particle on the graphics card each frame: a spring towards its shape, plus the pull, swirl or blast from your hands.
- **Drawing** (`src/main.js`): Three.js with additive particles and a glow pass. Black holes are drawn after the glow so their centre stays black.

If it runs slowly, use fewer particles by adding `?size=200` to the address (200 × 200 = 40,000).

## Tests

```
npm test
```

Checks the gesture rules. Needs Node.js 20 or newer.
