# CyberBent

CyberBent is a browser-only photo and video glitch studio. Drop in a JPG, PNG,
or WEBP, keep its natural colors or choose a neon color recipe, adjust RGB
separation (up to 500), horizontal tearing, edge punch, and signal grain, then
save or share the result as a PNG. You can also apply the current settings to
a video up to 10 seconds and 20 MB; video is rendered locally at up to 640 px
and 12 fps, with audio preserved when the browser supports it. On iPhone, use
**Save / Share PNG** and choose **Save Image** in the share sheet to add it to
Photos. Video exports download to the device. Browsers without file sharing
download the PNG instead. Color modes include neon pink/green/violet,
ultraviolet, prismatic splits, and an electric thermal map; the negative toggle
can be combined with any mode or used on its own with no color filter. Photos
and videos are processed locally by the app. It does not intentionally upload,
collect, or retain photos, videos, or personal data on servers controlled by
the CyberBent project. See the disclaimer below for important limits.

## License and disclaimer

CyberBent is free to use under the [CyberBent Custom License](LICENSE), at
your own risk. The app processes selected photos and videos in your browser
and does not intentionally upload, collect, or retain them on servers
controlled by the CyberBent project. This is not a guarantee of privacy or
confidentiality:
your browser, device, operating system, backups, or extensions may handle data
according to their own behavior and settings. The share function may send
media to a destination you select, and saving/exporting cannot guarantee that
media stays private or is removed from other locations or backups.

CyberBent is hosted in a public GitHub repository and on GitHub Pages. The
project authors do not control or guarantee actions, processing, logging,
security, or availability by GitHub or GitHub Pages. See `LICENSE` for the
complete terms and disclaimer.

## Run locally

Serve this directory over HTTP (for example, `python3 -m http.server 8000`) and
open `http://localhost:8000`.

## Deploy to GitHub Pages

The included GitHub Actions workflow deploys the site on every push to `main`.
In repository settings, choose **Settings → Pages → Build and deployment →
Source: GitHub Actions**.
