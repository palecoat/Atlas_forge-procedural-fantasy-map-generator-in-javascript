# Atlas Forge

Open **index.html** in a recent desktop browser. Keep the JavaScript and CSS files in the same folder. There are no package installs, network services or build steps.

## Create a world

- **Generate** rolls a fresh seed when the controls match the displayed world. Pending changes take priority.
- **Regenerate** applies the settings exactly as shown, including the seed. The seed in the status bar belongs to the displayed world.
- The dice button changes only the pending seed. **Export → Generate next seed** increments the trailing number or appends -1.
- The generation presets menu at the bottom of the settings panel saves the form. It can also export or import the entire library of presets and custom styles. Browser storage for local files varies by browser, so export a library to keep a portable copy.

## Terrain synthesis

Open **Terrain synthesis** below World generation. Choose a noise algorithm and fractal, then adjust the controls under **Advanced settings**. The lightweight preview samples the elevation field at 240 × 130 before lake filling. Blue marks water and lighter grays indicate higher ground. The main world changes only after Generate or Regenerate.

- **Value + Classic** preserves the original generator at scale 1. Older projects and presets receive these defaults automatically.
- **Perlin**, **Simplex** and **OpenSimplex2** use directional gradients. **Worley** uses distances to scattered points. **Cubic** interpolates neighboring grid values.
- **Classic** keeps Atlas Forge's original frequency mix. **None** samples one octave per terrain band. **Fractal Brownian motion** stacks increasingly fine layers. **Ridged** sharpens crests, **Billow** rounds them, **Ping-pong** folds the signal, **Hybrid** varies fine detail by elevation, and **Domain warped** displaces sampling coordinates.
- Feature scale sets the size of features. Octaves sets the layer count. Persistence controls how much finer layers contribute and lacunarity controls the frequency ratio. Warp strength appears for Domain warped. Classic and None disable the octave controls.
- Eight built-in generation presets demonstrate combinations. Loading one replaces the pending settings, including the seed. Reset noise settings preserves unrelated parameters.

## Explore and edit

Zoom ranges from 35% to 2000% relative to Fit map. While moving, the camera reuses cached imagery. Pause briefly for the current view to sharpen. At closer scales illustrated styles reveal individual trees, hatching, shore details, bridges and small buildings. These decorations do not alter world data. Minimalist, Political and Topographic retain simpler symbols.

Drag with Select to pan, use the wheel or pinch to zoom, and use Fit map to recenter. Click a feature or a label to inspect it. Linked names in the inspector lead to overlapping regions, countries, provinces and continents. Zoom in for minor labels. Changes to inspector fields apply on blur or Enter where supported.

Tools from left to right on a phone, or top to bottom on desktop, are Select, Pan, Terrain, River, Lake, Settlement, Kingdom, Landmark and Label. Pick a tool, set its options, then click or drag on the map. A completed edit returns to Select.

- Terrain paints a biome on existing land. This preserves the elevation and drainage model.
- Start a river on land and drag toward water. The stroke guides downhill routing. The channel continues to an outlet. Select a river to redraw it.
- Draw a lake on open land. Select a lake to expand or shrink it. Shrinking works along the shoreline and preserves river mouths and port access. Flooded road segments are removed.
- Place settlements on land and ports at water edges. Move places by clicking Move and then clicking a destination.
- Paint a new kingdom or assign land to an existing one. Political style makes ownership easiest to see.
- Use Move label to override automatic placement. Add a free-standing label with the T tool.
- Undo and redo retain up to 50 editing commands for the current session. Generating or loading another world starts a new history.

| Keys | Action |
| --- | --- |
| Ctrl/Cmd + Z | Undo |
| Ctrl/Cmd + Shift + Z or Ctrl/Cmd + Y | Redo |
| Ctrl/Cmd + S or O | Save or open a project |
| Space + drag | Pan |
| +, −, 0 | Zoom in, zoom out, fit |
| V, B | Select, terrain brush |
| Escape, Delete | Cancel, delete supported selection |

## Files

Full PNG offers 1×, 2× and 4× the configured dimensions. Higher resolutions use the corresponding illustration detail level and stream tiled strips through the browser compression API. The app limits large exports to 50 million pixels on narrow screens and 125 million elsewhere. View PNG includes the visible canvas and any selection ring. SVG includes editable vector coastlines, borders, roads, waterways and text over an embedded procedurally rendered map. JSON stores the complete edited model, active style, layer visibility and camera. Keep JSON to continue editing. The same seed alone reproduces only the generated world with matching settings and engine version.

## Implementation and limits

The simulation samples roughly one cell per four map pixels. One map pixel represents one fictional kilometer. Continents are generation centers and may merge or split. Pangaea favors one landmass. Archipelago multiplies island centers. Climate weights, settlement counts and river lengths are targets subject to geography and available space. Manually edited terrain, territories and water do not rerun the entire climate, political or road simulation.

- **engine.js** builds the deterministic model with separate seeded streams, priority-flood drainage, weighted territory growth and land-based pathfinding.
- **synthesis.js** provides the noise controls, presets and background preview.
- **render.js**, **geometry.js** and **illustrations.js** prepare and paint map geometry and detail across eight styles.
- **tiles.js** schedules 512 CSS-pixel tiles on a persistent worker, with a 64 MiB image cache on narrow screens and 128 MiB elsewhere. **png.js** handles full-resolution PNG export.
- **app.js** manages controls, workers, camera and the current world. Generation and rendering use Blob workers with a synchronous fallback when worker APIs are unavailable.
- **editor.js** implements picking, drawing and reversible edits.
- **project.js** implements style and preset management, serialization, downloads and import.

Run `node terrain.test.cjs` to verify the legacy world fingerprint, all 48 noise combinations, drainage, land coverage and advanced controls. Node is optional for testing.

For a browser self-test open **index.html?test** in a separate tab by appending `?test` to the page URL. The tests generate and edit disposable worlds in memory. Reload without the query to return to the editor.
