# Roadmap 4.0 — Realistic World

No paid generation. Prioritize technical verification AND visual review, not polygon counts.
1. Exterior: revise glazing, atmosphere, camera; render front and rear, compare against first render.
2. Cabin: 8 rows, 3+3 seats, open window geometry, luggage bins, lighting; GLB, BLEND, PNG.
3. Cockpit: two seats, display panel, throttle, switches, window frame; GLB, BLEND, PNG. Displays are illustrative, not operational avionics.
4. Web: Three.js with real GLB and WebGL, 3 views, six selectable airports, time scaling, manual pitch/bank/throttle, passport. Simulated route, not navigation or actual terrain. Test loading, view switching, progress, pause, responsive layout. Bundle dependencies locally.
5. Next visual iteration: inspect every render, improve engines, door alignment, cabin panel seams, instrument legibility and cockpit controls.
6. Airport: runway, taxiway, terminal, ground vehicles; takeoff/landing phases visualized physically.
7. World: licensed terrain and landmarks per country, geographical routes; document provenance and attribution.
8. Animation: rig fan, flaps, landing gear, control surfaces; cabin interactions and audio.
9. Optimize: mesh instancing, texture atlases, LOD, actual device performance tests.
10. Deploy static site to Cloudflare after visual and functional review.

Current build implements initial versions of steps 1–4. The artwork is original procedural geometry and still subject to visual acceptance. No actual airport/terrain or real flight dynamics.
