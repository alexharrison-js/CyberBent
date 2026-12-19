# CyberBent

CyberBent is a small, browser-only photo glitch studio. Drop in a JPG, PNG, or
WEBP, keep its natural colors or choose a neon color recipe, adjust RGB
separation (up to 500), horizontal tearing, and signal grain, then download
the result as a PNG. Photos are processed locally and are never uploaded.

## Run locally

Serve this directory over HTTP (for example, `python3 -m http.server 8000`) and
open `http://localhost:8000`.

## Deploy to GitHub Pages

The included GitHub Actions workflow deploys the site on every push to `main`.
In repository settings, choose **Settings → Pages → Build and deployment →
Source: GitHub Actions**.
