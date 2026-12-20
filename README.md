# CyberBent

CyberBent is a small, browser-only photo glitch studio. Drop in a JPG, PNG, or
WEBP, keep its natural colors or choose a neon color recipe, adjust RGB
separation (up to 500), horizontal tearing, edge punch, and signal grain, then
save or share the result as a PNG. On iPhone, use **Save / Share PNG** and
choose **Save Image** in the share sheet to add it to Photos. Browsers without
file sharing download the PNG instead. Color modes include neon pink/green/violet,
ultraviolet, prismatic splits, and an electric thermal map; the negative toggle
can be combined with any mode or used on its own with no color filter. Photos
are processed locally and never uploaded.

## Run locally

Serve this directory over HTTP (for example, `python3 -m http.server 8000`) and
open `http://localhost:8000`.

## Deploy to GitHub Pages

The included GitHub Actions workflow deploys the site on every push to `main`.
In repository settings, choose **Settings → Pages → Build and deployment →
Source: GitHub Actions**.
