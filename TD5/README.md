# TD5 — ORBIT / Spatial explorer

An AI-assisted 3D compass and GPS explorer for Christophe Vestri’s R506 TD5.

## Try it

Serve the repository with `python3 -m http.server 8000`, then open `http://localhost:8000/TD5/`.

- Drag the empty scene or use left/right arrows to change direction.
- Start **Auto tour** for simulated movement between three beacons near Sophia Antipolis.
- Select the next beacon with the arrow beside its name, or click a beacon on the map.
- Click the map to replace the selected target with a custom pin.
- **Connect my phone** requests GPS and iPhone orientation permission.
- In live mode, targets are placed near the first GPS fix; they stay fixed as you move.
- **Camera on** adds a rear-camera background. **Demo mode** stops the camera and GPS.
- Check in within 25 metres of a target. Demo check-ins are explicitly labelled.

Phone features need HTTPS (GitHub Pages), or localhost for desktop development. Opening the HTML with file:// is insufficient. Internet is required for Three.js, Leaflet, fonts, and map tiles. No API key or backend is needed.

## What the code does

- `index.html`: interface and libraries, using the same Three.js version as TD4.
- `style.css`: responsive layout and visual design.
- `main.js`: scene, map, compass, demo, GPS, camera and radar.
- `measure()`: haversine distance and geographic bearing.
- `orientation()`: iPhone compass heading, or absolute orientation where supported.
- `animate()`: smooth heading, animate the compass and update navigation readings.

The 3D view is an instrument: it compresses distance so all three signals remain visible. Its positions are not a physical world-scale rendering. The camera mode overlays the instrument; it does not track surfaces or camera pose. Use upright portrait orientation for the compass. Magnetic compass readings and GPS can be inaccurate. Directions are straight-line bearings, not safe walking routes. Do not use this as a safety navigation tool.

The AI helped design, write and debug this application. There is no runtime AI model, AI recognition or chatbot. This follows the TD5 option to build a 3D compass with AI assistance. The student must understand and explain the code.

## Sources

- Professor: https://github.com/vestri/initiation-multimedia/tree/main/TD5
- Three.js: https://threejs.org/docs/
- Leaflet 1.9.4: https://leafletjs.com/reference-1.9.4.html
- GPS: https://developer.mozilla.org/en-US/docs/Web/API/Geolocation_API
- Orientation: https://developer.mozilla.org/en-US/docs/Web/API/DeviceOrientationEvent
- Camera: https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
- Map data: © OpenStreetMap contributors, https://www.openstreetmap.org/copyright

No coordinates or video are uploaded by application code. External CDNs and OpenStreetMap receive normal web requests; map tile requests reveal the viewed region.
