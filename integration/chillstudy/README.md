# Quiet Aviation preview — Chill Study 6.4.5 RC1

This branch starts from c901e4a. The web runtime incorporates the additional production patches in Chill Study 6.4.4 RC2 deployment f967f29d-f902-4805-a7f5-36530f502ce4, which were absent from GitHub main. Preserve those viewport, sandbox and first-frame checks when merging.

The parent HTML fragment, stylesheet and script replace the existing Sky Journey section, append to maintenance.css, and replace /modules/sky-journey.js respectively. This is the same task, without another navigation entry. Keep /modules/sky-study-model.js and the shared timer owner.

Serve boot.js before the game module, with the same CORS policy as the other game scripts. boot.js reports WebGL construction and module-graph failures before the integration adapter initializes. The parent accepts only the current sandbox frame, opaque origin, channel and expected request ID. Only the parent can start/record study sessions; game configuration never contains authentication data.

The parent and the patched runtime must ship together: both modes now use configure/configured acknowledgement before revealing the frame. On error, discard the renderer and offer retry, exit or the existing focus view. No simulated percentage bar is used. Audio remains opt-in and the shared study session survives exiting the flight.

The preview worker is read-only and serves the existing media through the retained R2 binding. Production, Google OAuth, database records and the Blender mesh assets are unchanged. Do not deploy the read-only preview router as the production backend.

Validation: all four existing simulation tests pass; eight layout viewports; both launch modes; study pause/resume; 20 immediate open/cancel cycles. See the accompanying QA report for later stress results, screenshots, software-renderer performance and checks not yet performed. A 30–60 minute soak, hardware FPS targets, real mobile Safari and Google sign-in are not claimed.
