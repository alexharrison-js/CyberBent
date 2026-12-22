(() => {
  "use strict";

  const MAX_IMAGE_EDGE = 1800;
  const MAX_FILE_SIZE = 200 * 1024 * 1024;
  const MAX_VIDEO_DURATION = 120;
  const MAX_VIDEO_EDGE = 480;
  const VIDEO_FRAME_RATE = 30;

  const palettes = {
    pink: [
      [15, 5, 48],
      [219, 21, 200],
      [46, 255, 24],
      [255, 176, 44],
    ],
    sunset: [
      [31, 8, 63],
      [245, 39, 130],
      [255, 137, 52],
      [255, 225, 112],
    ],
    ocean: [
      [8, 13, 57],
      [40, 74, 255],
      [25, 222, 213],
      [226, 255, 237],
    ],
    acid: [
      [29, 10, 54],
      [229, 30, 255],
      [191, 255, 0],
      [255, 91, 13],
    ],
    thermal: [
      [5, 0, 27],
      [38, 17, 179],
      [215, 0, 255],
      [255, 45, 154],
      [0, 231, 255],
      [199, 255, 0],
      [255, 250, 229],
    ],
    "celestial-cloud": [
      [18, 22, 42],
      [88, 78, 132],
      [215, 145, 195],
      [255, 185, 150],
      [165, 230, 250],
      [255, 248, 240],
    ],
    "liquid-opal": [
      [22, 26, 44],
      [82, 92, 135],
      [188, 155, 220],
      [248, 200, 225],
      [195, 248, 255],
      [255, 255, 255],
    ],
  };

  const channelSplits = {
    "neon-split": [
      [255, 24, 164],
      [16, 255, 44],
      [135, 32, 255],
    ],
    "violet-split": [
      [89, 46, 255],
      [175, 74, 255],
      [255, 91, 220],
    ],
    "rainbow-split": [
      [255, 12, 72],
      [255, 215, 8],
      [0, 205, 255],
    ],
  };

  const input = document.getElementById("fileInput");
  const canvas = document.getElementById("previewCanvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const dropZone = document.getElementById("dropZone");
  const controlPanel = document.getElementById("controlPanel");
  const controlsToggle = document.getElementById("controlsToggle");
  const sourceCanvas = document.createElement("canvas");
  const sourceContext = sourceCanvas.getContext("2d", { willReadFrequently: true });

  const previewCanvas = document.createElement("canvas");
  const previewContext = previewCanvas.getContext("2d", { willReadFrequently: true });
  let previewPixels = null;

  const controls = {
    palette: document.getElementById("paletteSelect"),
    glitchAmount: document.getElementById("glitchAmount"),
    edgeAmount: document.getElementById("edgeAmount"),
    colorShift: document.getElementById("colorShift"),
    wrapAmount: document.getElementById("wrapAmount"),
    grain: document.getElementById("grain"),
    negativeColors: document.getElementById("negativeColors"),
    scanlines: document.getElementById("scanlines"),
    prismAmount: document.getElementById("prismAmount"),
    sparkleAmount: document.getElementById("sparkleAmount"),
    pillarAmount: document.getElementById("pillarAmount"),
    smearAngle: document.getElementById("smearAngle"),
    meltAmount: document.getElementById("meltAmount"),
    chromeLiquid: document.getElementById("chromeLiquid"),
    lightMask: document.getElementById("lightMask"),
    ghostOverlay: document.getElementById("ghostOverlay"),
    ghostInterval: document.getElementById("ghostInterval"),
  };

  const videoInput = document.getElementById("videoInput");
  const applyVideoButton = document.getElementById("applyVideoButton");
  const videoStatus = document.getElementById("videoStatus");
  const videoProgress = document.getElementById("videoProgress");
  let sourcePixels = null;
  let imageName = "";
  let imageUrl = null;
  let renderSeed = Math.random() * 0xffffffff;
  let renderQueued = false;
  let isInteracting = false;
  let interactionTimer = null;
  let toastTimer;

  let cachedMapsKey = "";
  let cachedLuma = null;
  let cachedSoftLuma = null;
  let cachedEdgeMap = null;
  let cachedSmearKey = "";
  let cachedSmearAccum = null;

  function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 2600);
  }

  function setVideoProgress(message, progress = null) {
    videoStatus.textContent = message;
    videoProgress.hidden = false;
    if (progress === null) {
      videoProgress.removeAttribute("value");
    } else {
      videoProgress.value = Math.max(0, Math.min(100, progress));
    }
  }

  function waitWithTimeout(promise, milliseconds, message) {
    let timeout;
    return Promise.race([
      promise,
      new Promise((resolve, reject) => {
        timeout = window.setTimeout(() => reject(new Error(message)), milliseconds);
      }),
    ]).finally(() => window.clearTimeout(timeout));
  }

  function updateRange(inputElement, outputElement) {
    outputElement.value = inputElement.value;
    const progress =
      ((Number(inputElement.value) - Number(inputElement.min)) /
        (Number(inputElement.max) - Number(inputElement.min))) *
      100;
    inputElement.style.setProperty("--range", `${progress}%`);
  }

  function updatePaletteSwatches() {
    document.getElementById("paletteSwatches").dataset.palette = controls.palette.value;
  }

  function setControlsVisible(visible) {
    controlPanel.hidden = !visible;
    controlsToggle.setAttribute("aria-expanded", String(visible));
    controlsToggle.setAttribute(
      "aria-label",
      visible ? "Hide effect controls" : "Show effect controls",
    );
    controlsToggle.textContent = visible ? "Hide controls" : "Show controls";
  }

  function resetControlsToDefault() {
    controls.palette.value = "natural";
    const pairs = [
      [controls.glitchAmount, "glitchValue"],
      [controls.edgeAmount, "edgeValue"],
      [controls.colorShift, "colorShiftValue"],
      [controls.wrapAmount, "wrapValue"],
      [controls.grain, "grainValue"],
      [controls.prismAmount, "prismValue"],
      [controls.sparkleAmount, "sparkleValue"],
      [controls.pillarAmount, "pillarValue"],
      [controls.meltAmount, "meltValue"],
      [controls.ghostInterval, "ghostIntervalValue"],
    ];
    for (const [range, outputId] of pairs) {
      range.value = "0";
      updateRange(range, document.getElementById(outputId));
    }
    controls.smearAngle.value = "-90";
    updateRange(controls.smearAngle, document.getElementById("smearAngleValue"));
    controls.negativeColors.checked = false;
    controls.scanlines.checked = false;
    controls.chromeLiquid.checked = false;
    controls.lightMask.checked = false;
    controls.ghostOverlay.checked = false;
    updatePaletteSwatches();
  }

  setControlsVisible(true);
  resetControlsToDefault();

  function requestRender(newSeed = false, immediateFull = false) {
    if (newSeed) renderSeed = Math.random() * 0xffffffff;
    if (!sourcePixels || renderQueued) return;
    renderQueued = true;
    window.requestAnimationFrame(() => {
      renderQueued = false;
      if (immediateFull || !isInteracting) {
        renderImage();
      } else {
        renderPreviewLowRes();
      }
    });
  }

  function renderPreviewLowRes() {
    const src = sourcePixels;
    if (!src) return;
    const maxEdge = 640;
    const scale = Math.min(1, maxEdge / Math.max(src.width, src.height));
    const w = Math.max(1, Math.round(src.width * scale));
    const h = Math.max(1, Math.round(src.height * scale));

    if (previewCanvas.width !== w || previewCanvas.height !== h || !previewPixels) {
      previewCanvas.width = w;
      previewCanvas.height = h;
      const tmp = document.createElement("canvas");
      tmp.width = w;
      tmp.height = h;
      const tmpCtx = tmp.getContext("2d");
      tmpCtx.drawImage(sourceCanvas, 0, 0, w, h);
      previewPixels = tmpCtx.getImageData(0, 0, w, h);
    }

    renderImage(previewContext, previewPixels, getEffectSettings(), renderSeed, null);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(previewCanvas, 0, 0, canvas.width, canvas.height);
  }

  function randomGenerator(seed) {
    let value = seed >>> 0;
    return () => {
      value += 0x6d2b79f5;
      let next = value;
      next = Math.imul(next ^ (next >>> 15), next | 1);
      next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
      return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
    };
  }

  function mappedColor(luminance, stops) {
    const position = Math.max(0, Math.min(0.99999, luminance)) * (stops.length - 1);
    const index = Math.floor(position);
    const fraction = position - index;
    const start = stops[index];
    const end = stops[index + 1];
    return [
      start[0] + (end[0] - start[0]) * fraction,
      start[1] + (end[1] - start[1]) * fraction,
      start[2] + (end[2] - start[2]) * fraction,
    ];
  }

  function luminanceAt(data, index) {
    return (data[index] * 0.299 + data[index + 1] * 0.587 + data[index + 2] * 0.114) / 255;
  }

  function clampByte(value) {
    return Math.max(0, Math.min(255, value));
  }

  function hueToRgb(h) {
    const k = (n) => (n + h * 6) % 6;
    const f = (n) => 1 - Math.max(Math.min(k(n), 4 - k(n), 1), 0);
    return [f(5) * 255, f(3) * 255, f(1) * 255];
  }

  function getEffectSettings() {
    return {
      palette: controls.palette.value,
      glitch: Number(controls.glitchAmount.value) / 100,
      edgePunch: Number(controls.edgeAmount.value) / 100,
      separation: Number(controls.colorShift.value) / 100,
      wrap: Number(controls.wrapAmount.value) / 100,
      grain: Number(controls.grain.value) / 100,
      negativeColors: controls.negativeColors.checked,
      scanlines: controls.scanlines.checked,
      prism: Number(controls.prismAmount.value) / 100,
      sparkle: Number(controls.sparkleAmount.value) / 100,
      pillar: Number(controls.pillarAmount.value) / 100,
      smearAngle: Number(controls.smearAngle.value) / 90,
      melt: Number(controls.meltAmount.value) / 100,
      chromeLiquid: controls.chromeLiquid.checked,
      lightMask: controls.lightMask.checked,
      ghostOverlay: controls.ghostOverlay.checked,
      ghostInterval: Number(controls.ghostInterval.value),
    };
  }

  function buildRainbowGhostCanvas(width, height, pixels, strength = 1, hueOffset = 0) {
    const outCanvas = document.createElement("canvas");
    outCanvas.width = width;
    outCanvas.height = height;
    const outCtx = outCanvas.getContext("2d");
    const outImg = outCtx.createImageData(width, height);
    const src = pixels.data;
    const dst = outImg.data;

    const pixelCount = width * height;
    const luma = new Float32Array(pixelCount);
    const soft = new Float32Array(pixelCount);
    for (let i = 0; i < pixelCount; i++) {
      luma[i] = luminanceAt(src, i * 4);
    }

    const r = Math.max(1, Math.round(Math.min(width, height) * 0.006));
    const tmp = new Float32Array(pixelCount);
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        let sum = 0;
        let count = 0;
        for (let dx = -r; dx <= r; dx += 2) {
          const xx = Math.max(0, Math.min(width - 1, x + dx));
          sum += luma[row + xx];
          count++;
        }
        tmp[row + x] = sum / count;
      }
    }
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let sum = 0;
        let count = 0;
        for (let dy = -r; dy <= r; dy += 2) {
          const yy = Math.max(0, Math.min(height - 1, y + dy));
          sum += tmp[yy * width + x];
          count++;
        }
        soft[y * width + x] = sum / count;
      }
    }

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const base = idx * 4;
        const l = luma[idx];
        const s = soft[idx];
        const edge = Math.min(
          1,
          Math.abs(l - s) * 6 + Math.abs(l - (luma[Math.max(0, idx - 1)] || l)) * 3
        );

        const hue =
          ((x / width) * 0.85 +
            (y / height) * 0.55 +
            s * 1.6 +
            l * 0.8 +
            hueOffset) %
          1;
        const rainbow = hueToRgb(hue);

        const contour = Math.pow(edge, 0.85) * 1.35;
        const highlight = Math.pow(l, 2.2) * 0.75;
        const alpha = Math.max(0, Math.min(0.85, (contour + highlight) * 0.65 * strength));

        dst[base] = clampByte(rainbow[0] * 1.05 + edge * 60);
        dst[base + 1] = clampByte(rainbow[1] * 1.05 + edge * 45);
        dst[base + 2] = clampByte(rainbow[2] * 1.15 + edge * 85);
        dst[base + 3] = Math.round(alpha * 255);
      }
    }

    outCtx.putImageData(outImg, 0, 0);
    return outCanvas;
  }

  function getCachedMaps(width, height, source, settings, seed) {
    const key = `${width}x${height}:${settings.palette}:${settings.melt > 0 ? 1 : 0}:${settings.edgePunch > 0 ? 1 : 0}:${seed}`;
    if (key === cachedMapsKey && cachedLuma) {
      return { luma: cachedLuma, softLuma: cachedSoftLuma, edgeMap: cachedEdgeMap };
    }

    const pixelCount = width * height;
    const luma = new Float32Array(pixelCount);
    const softLuma = new Float32Array(pixelCount);
    const edgeMap =
      settings.edgePunch > 0 ||
      ["prism-peel", "light-smear", "crystal-glitter", "liquid-ribbon"].includes(settings.palette) ||
      ((settings.palette === "celestial-cloud" || settings.palette === "liquid-opal") && settings.melt > 0)
        ? new Float32Array(pixelCount)
        : null;

    for (let i = 0; i < pixelCount; i++) {
      luma[i] = luminanceAt(source, i * 4);
    }

    const isCelestial = settings.palette === "celestial-cloud" || settings.palette === "liquid-opal";
    const isAlgorithmic = ["prism-peel", "light-smear", "crystal-glitter", "liquid-ribbon"].includes(settings.palette);

    if (isCelestial || isAlgorithmic) {
      const r = Math.max(1, Math.round(Math.min(width, height) * 0.008));
      const tmp = new Float32Array(pixelCount);
      for (let y = 0; y < height; y++) {
        const row = y * width;
        for (let x = 0; x < width; x++) {
          let sum = 0;
          let count = 0;
          for (let dx = -r; dx <= r; dx += 2) {
            const xx = Math.max(0, Math.min(width - 1, x + dx));
            sum += luma[row + xx];
            count++;
          }
          tmp[row + x] = sum / count;
        }
      }
      for (let y = 0; y < height; y++) {
        const row = y * width;
        for (let x = 0; x < width; x++) {
          let sum = 0;
          let count = 0;
          for (let dy = -r; dy <= r; dy += 2) {
            const yy = Math.max(0, Math.min(height - 1, y + dy));
            sum += tmp[yy * width + x];
            count++;
          }
          softLuma[row + x] = sum / count;
        }
      }
    } else {
      softLuma.set(luma);
    }

    if (edgeMap) {
      for (let y = 0; y < height; y++) {
        const row = y * width;
        const above = Math.max(0, y - 1) * width;
        const below = Math.min(height - 1, y + 1) * width;
        for (let x = 0; x < width; x++) {
          const index = row + x;
          const left = row + Math.max(0, x - 1);
          const right = row + Math.min(width - 1, x + 1);
          const gradient =
            Math.abs(luma[right] - luma[left]) +
            Math.abs(luma[below + x] - luma[above + x]);
          edgeMap[index] = Math.min(1, gradient * 2.4);
        }
      }
    }

    cachedMapsKey = key;
    cachedLuma = luma;
    cachedSoftLuma = softLuma;
    cachedEdgeMap = edgeMap;
    return { luma, softLuma, edgeMap };
  }

  function renderImage(
    targetContext = context,
    pixels = sourcePixels,
    settings = getEffectSettings(),
    seed = renderSeed,
    reusableOutput = null,
  ) {
    const { width, height, data: source } = pixels;
    const output =
      reusableOutput?.width === width && reusableOutput?.height === height
        ? reusableOutput
        : targetContext.createImageData(width, height);
    const target = output.data;

    const {
      glitch, edgePunch, separation, wrap, grain,
      negativeColors, scanlines, prism, sparkle, pillar,
      smearAngle, melt, chromeLiquid, lightMask,
    } = settings;

    const mode = settings.palette;
    const isPsychedelicWrap = mode === "psychedelic-wrap";
    const isCelestial = mode === "celestial-cloud" || mode === "liquid-opal";
    const isAlgorithmic = ["prism-peel", "light-smear", "crystal-glitter", "liquid-ribbon"].includes(mode);
    const stops = palettes[mode];
    const splitColors = channelSplits[mode];
    const naturalColors = mode === "natural";

    const nothingActive =
      mode === "natural" &&
      glitch === 0 &&
      edgePunch === 0 &&
      separation === 0 &&
      wrap === 0 &&
      grain === 0 &&
      !negativeColors &&
      !scanlines &&
      prism === 0 &&
      sparkle === 0 &&
      pillar === 0 &&
      melt === 0 &&
      !chromeLiquid &&
      !lightMask;

    if (nothingActive) {
      target.set(source);
      // Force opaque alpha on copies so MediaRecorder never captures transparent ghosts
      for (let i = 3; i < target.length; i += 4) target[i] = 255;
      targetContext.putImageData(output, 0, 0);
      return output;
    }

    const { luma, softLuma, edgeMap } = getCachedMaps(width, height, source, settings, seed);
    const pixelCount = width * height;

    const smearDirX = smearAngle;
    const smearDirY = 1 - Math.abs(smearAngle);
    const smearLen = Math.round(pillar * Math.min(width, height) * 0.16);

    let smearAccum = null;
    if (isAlgorithmic && (mode === "light-smear" || prism > 0.35)) {
      const smearKey = `${width}x${height}:${mode}:${pillar}:${smearAngle}:${lightMask ? 1 : 0}:${seed}`;
      if (smearKey === cachedSmearKey && cachedSmearAccum) {
        smearAccum = cachedSmearAccum;
      } else if (smearLen > 2) {
        smearAccum = new Float32Array(pixelCount * 3);
        const steps = 6;
        const stepX = (smearDirX * smearLen) / steps;
        const stepY = (smearDirY * smearLen) / steps;
        for (let y = 0; y < height; y += 2) {
          for (let x = 0; x < width; x += 2) {
            const idx = y * width + x;
            const l = luma[idx];
            if (l < 0.32) continue;
            const weight = Math.pow(l - 0.32, 1.6) * (lightMask ? 1 : 0.6);
            if (weight < 0.01) continue;
            const hue = ((x / width) * 0.7 + (y / height) * 0.9 + l * 1.4) % 1;
            const rgb = hueToRgb(hue);
            for (let s = 1; s <= steps; s++) {
              const falloff = (1 - s / steps) * (1 - s / steps) * weight;
              const sx = Math.round(x + stepX * s);
              const sy = Math.round(y + stepY * s);
              if (sx < 0 || sx >= width || sy < 0 || sy >= height) continue;
              const sIdx = (sy * width + sx) * 3;
              smearAccum[sIdx] += rgb[0] * falloff;
              smearAccum[sIdx + 1] += rgb[1] * falloff;
              smearAccum[sIdx + 2] += rgb[2] * falloff;
            }
          }
        }
        cachedSmearKey = smearKey;
        cachedSmearAccum = smearAccum;
      }
    }

    const random = randomGenerator(seed);
    const rowOffsets = new Int16Array(height);
    const rowStarts = new Uint16Array(height);
    const rowEnds = new Uint16Array(height);
    rowStarts.fill(width);
    const maxSliceOffset = Math.round(glitch * Math.min(90, width * 0.09));

    for (let y = 0; y < height; ) {
      const sliceHeight = 1 + Math.floor(random() * (2 + glitch * 10));
      const shouldTear = random() < glitch * 0.9;
      const start = shouldTear ? Math.floor(random() * Math.max(1, width * 0.72)) : width;
      const end = shouldTear
        ? Math.min(width, start + Math.max(8, Math.round(width * (0.1 + random() * 0.72))))
        : width;
      const offset = shouldTear ? Math.round((random() * 2 - 1) * maxSliceOffset) : 0;
      for (let row = y; row < Math.min(height, y + sliceHeight); row++) {
        rowOffsets[row] = offset;
        rowStarts[row] = start;
        rowEnds[row] = end;
      }
      y += sliceHeight;
    }

    const channelOffset = Math.round(separation * Math.min(42, width * 0.035));

    for (let y = 0; y < height; y++) {
      const scanline = scanlines && y % 4 === 0 ? 0.95 : 1;
      for (let x = 0; x < width; x++) {
        const rowOffset = x >= rowStarts[y] && x < rowEnds[y] ? rowOffsets[y] : 0;
        const shiftedX = Math.max(0, Math.min(width - 1, x + rowOffset));

        let sampleX = shiftedX;
        let sampleY = y;
        if ((isCelestial || isAlgorithmic) && melt > 0) {
          const warpVal = softLuma[y * width + shiftedX];
          const waveX = Math.sin(y * 0.045 + warpVal * 11) * melt * 22;
          const waveY = Math.cos(x * 0.035 + warpVal * 8) * melt * 14;
          sampleX = Math.max(0, Math.min(width - 1, Math.round(shiftedX + waveX)));
          sampleY = Math.max(0, Math.min(height - 1, Math.round(y + waveY)));
        }

        const redX = Math.max(0, Math.min(width - 1, sampleX + channelOffset));
        const greenX = sampleX;
        const blueX = Math.max(0, Math.min(width - 1, sampleX - channelOffset));
        const rowBase = sampleY * width;
        const redIndex = (rowBase + redX) * 4;
        const greenIndex = (rowBase + greenX) * 4;
        const blueIndex = (rowBase + blueX) * 4;
        const baseIndex = (y * width + x) * 4;

        let red = source[redIndex];
        let green = source[greenIndex + 1];
        let blue = source[blueIndex + 2];

        if (isAlgorithmic) {
          const localL = luma[y * width + shiftedX] || 0;
          const soft = softLuma[rowBase + shiftedX] || 0;
          const edge = edgeMap ? edgeMap[y * width + shiftedX] : 0;

          if (prism > 0) {
            const peel = (1.5 + prism * 18) * (0.35 + localL * 0.9);
            const dirX = Math.cos((x * 0.02 + y * 0.02) + soft * 6) * peel;
            const dirY = Math.sin((x * 0.02 - y * 0.02) + soft * 6) * peel;
            const pxR = Math.max(0, Math.min(width - 1, Math.round(sampleX + dirX + channelOffset * 1.5)));
            const pyR = Math.max(0, Math.min(height - 1, Math.round(sampleY + dirY)));
            const pxG = Math.max(0, Math.min(width - 1, Math.round(sampleX + dirX * 0.4)));
            const pyG = Math.max(0, Math.min(height - 1, Math.round(sampleY + dirY * 0.4)));
            const pxB = Math.max(0, Math.min(width - 1, Math.round(sampleX - dirX - channelOffset * 1.5)));
            const pyB = Math.max(0, Math.min(height - 1, Math.round(sampleY - dirY)));
            const rS = source[(pyR * width + pxR) * 4];
            const gS = source[(pyG * width + pxG) * 4 + 1];
            const bS = source[(pyB * width + pxB) * 4 + 2];
            const peelStrength = prism * (0.45 + edge * 0.55);
            red = red * (1 - peelStrength) + rS * peelStrength + prism * edge * 45;
            green = green * (1 - peelStrength) + gS * peelStrength + prism * edge * 35;
            blue = blue * (1 - peelStrength) + bS * peelStrength + prism * edge * 75;

            if (localL > 0.35) {
              const hue = ((x + y) * 0.012 + soft * 5) % 1;
              const rainbow = hueToRgb(hue);
              const rainbowMix = prism * Math.pow(localL, 1.3) * 0.55;
              red += rainbow[0] * rainbowMix;
              green += rainbow[1] * rainbowMix;
              blue += rainbow[2] * rainbowMix;
            }
          }

          if (melt > 0) {
            const ribbonPhase = soft * 14 + Math.sin(x * 0.025 + y * 0.015) * 3;
            const ribbon = Math.sin(ribbonPhase * Math.PI);
            const ribbonAmt = melt * 0.32;
            const band = 1 + ribbon * ribbonAmt;
            red *= band;
            green *= band;
            blue *= band;
            if (ribbon < -0.4) {
              const darken = 1 + ribbon * melt * 0.55;
              red *= darken;
              green *= darken;
              blue *= darken;
            }
          }

          if (smearAccum) {
            const sIdx = (y * width + x) * 3;
            red += smearAccum[sIdx] * (0.8 + pillar * 0.9);
            green += smearAccum[sIdx + 1] * (0.8 + pillar * 0.9);
            blue += smearAccum[sIdx + 2] * (0.8 + pillar * 0.9);
          }

          if (sparkle > 0) {
            const diff = localL - soft;
            const glint = diff > 0.06 || (localL > 0.5 && random() < sparkle * 0.05);
            if (glint) {
              const intensity = Math.min(1.8, (diff * 5 + localL * 0.8) * sparkle);
              const isCross = x % 3 === 0 || y % 3 === 0 ? 1 : 0.25;
              const starTint = random() > 0.45 ? [255, 240, 255] : [185, 245, 255];
              red += starTint[0] * intensity * isCross * 0.55;
              green += starTint[1] * intensity * isCross * 0.55;
              blue += starTint[2] * intensity * isCross * 0.65;
            }
            if (random() < sparkle * 0.012 * (0.3 + localL)) {
              const crystal = hueToRgb(random());
              const cMix = 0.55 * sparkle * (0.4 + localL);
              red = red * (1 - cMix) + crystal[0] * cMix;
              green = green * (1 - cMix) + crystal[1] * cMix;
              blue = blue * (1 - cMix) + crystal[2] * cMix;
            }
          }

          if (lightMask) {
            const crush = localL < 0.12 ? 0.35 + localL * 4 : 1;
            red *= crush;
            green *= crush;
            blue *= crush;
          }
        } else if (isCelestial) {
          const rLuma = luminanceAt(source, redIndex);
          const gLuma = luminanceAt(source, greenIndex);
          const bLuma = luminanceAt(source, blueIndex);
          const avg = (rLuma + gLuma + bLuma) / 3;
          const soft = softLuma[rowBase + shiftedX];

          const liftShadow = chromeLiquid ? 0.22 + soft * 0.55 : avg;
          const colorLuma = Math.max(0, Math.min(1, liftShadow * 0.7 + avg * 0.3));
          const pal = mappedColor(colorLuma, stops);
          const palWeight = 0.62 + prism * 0.25;
          red = red * (1 - palWeight) + pal[0] * palWeight;
          green = green * (1 - palWeight) + pal[1] * palWeight;
          blue = blue * (1 - palWeight) + pal[2] * palWeight;

          if (prism > 0) {
            const cloudPhase = soft * 8 + (x / width) * 1.5 + (y / height) * 1.5;
            const iriR = (Math.sin(cloudPhase * Math.PI) * 0.5 + 0.5) * 36 * prism;
            const iriG = (Math.sin(cloudPhase * Math.PI + 2.1) * 0.5 + 0.5) * 32 * prism;
            const iriB = (Math.sin(cloudPhase * Math.PI + 4.2) * 0.5 + 0.5) * 42 * prism;
            red += iriR * (0.4 + soft);
            green += iriG * (0.4 + soft);
            blue += iriB * (0.5 + soft);
          }

          if (chromeLiquid) {
            const sheen = Math.pow(soft, 1.8) * 65;
            red += sheen * 1.05;
            green += sheen * 0.92;
            blue += sheen * 1.15;
          }

          if (sparkle > 0) {
            const local = luma[rowBase + shiftedX];
            const diff = local - soft;
            if (diff > 0.08 || (local > 0.58 && random() < sparkle * 0.04)) {
              const intensity = Math.min(1.6, (diff * 4.5 + (local - 0.5)) * sparkle);
              const cross = (x % 2 === 0 || y % 2 === 0 ? 1 : 0.35) * intensity;
              red += cross * 95;
              green += cross * 88;
              blue += cross * 125;
            }
            if (random() < sparkle * 0.006 && soft > 0.28) {
              const glint = random() > 0.5 ? [255, 230, 250] : [190, 245, 255];
              red = red * 0.35 + glint[0] * 0.65;
              green = green * 0.35 + glint[1] * 0.65;
              blue = blue * 0.35 + glint[2] * 0.65;
            }
          }
        } else if (splitColors) {
          const redLuma = luminanceAt(source, redIndex);
          const greenLuma = luminanceAt(source, greenIndex);
          const blueLuma = luminanceAt(source, blueIndex);
          red = (redLuma * splitColors[0][0] + greenLuma * splitColors[1][0] + blueLuma * splitColors[2][0]) * 0.82;
          green = (redLuma * splitColors[0][1] + greenLuma * splitColors[1][1] + blueLuma * splitColors[2][1]) * 0.82;
          blue = (redLuma * splitColors[0][2] + greenLuma * splitColors[1][2] + blueLuma * splitColors[2][2]) * 0.82;
        } else if (isPsychedelicWrap) {
          const redLuma = luminanceAt(source, redIndex);
          const greenLuma = luminanceAt(source, greenIndex);
          const blueLuma = luminanceAt(source, blueIndex);
          const cycles = 1.5 + wrap * 5.5;
          red = (Math.sin(redLuma * Math.PI * cycles * 1.12 + 0.4) * 0.5 + 0.5) * 255;
          green = (Math.sin(greenLuma * Math.PI * cycles * 1.38 + 2.1) * 0.5 + 0.5) * 255;
          blue = (Math.sin(blueLuma * Math.PI * cycles * 0.94 + 4.2) * 0.5 + 0.5) * 255;
          const boost = 1.45 + wrap * 1.3;
          red = clampByte((red - 128) * boost + 128);
          green = clampByte((green - 128) * boost + 128);
          blue = clampByte((blue - 128) * boost + 128);
          const avgLuma = (redLuma + greenLuma + blueLuma) / 3;
          if (avgLuma < 0.22 && avgLuma > 0.08) {
            green = Math.min(255, green + 185);
            red *= 0.25;
            blue *= 0.25;
          } else if (avgLuma <= 0.08) {
            red *= 0.12;
            green *= 0.12;
            blue *= 0.12;
          }
        } else if (!naturalColors) {
          const redLuma = luminanceAt(source, redIndex);
          const greenLuma = luminanceAt(source, greenIndex);
          const blueLuma = luminanceAt(source, blueIndex);
          red = red * 0.18 + mappedColor(redLuma, stops)[0] * 0.82;
          green = green * 0.18 + mappedColor(greenLuma, stops)[1] * 0.82;
          blue = blue * 0.18 + mappedColor(blueLuma, stops)[2] * 0.82;
        }

        if (!isPsychedelicWrap && !isCelestial && !isAlgorithmic && wrap > 0) {
          const freq = 1 + wrap * 4.5;
          const applyWrap = (v) => {
            const n = v / 255;
            const wave = (Math.sin(n * Math.PI * freq) * 0.5 + 0.5) * 255;
            return v * (1 - wrap * 0.75) + wave * (wrap * 0.75);
          };
          red = applyWrap(red);
          green = applyWrap(green);
          blue = applyWrap(blue);
        }

        const edge = edgeMap ? edgeMap[baseIndex / 4] * edgePunch : 0;
        const edgeContrast = 1 + edge * 1.8;
        const edgeInk = edge * 105;
        red = (red - 128) * edgeContrast + 128 - edgeInk;
        green = (green - 128) * edgeContrast + 128 - edgeInk;
        blue = (blue - 128) * edgeContrast + 128 - edgeInk;

        const noise = (random() - 0.5) * grain * 80;
        const scanNoise =
          scanlines && random() < 0.002 + glitch * 0.004
            ? (random() - 0.5) * glitch * 100
            : 0;
        const outputRed = clampByte((red + noise + scanNoise) * scanline);
        const outputGreen = clampByte((green + noise + scanNoise) * scanline);
        const outputBlue = clampByte((blue + noise + scanNoise) * scanline);
        target[baseIndex] = negativeColors ? 255 - outputRed : outputRed;
        target[baseIndex + 1] = negativeColors ? 255 - outputGreen : outputGreen;
        target[baseIndex + 2] = negativeColors ? 255 - outputBlue : outputBlue;
        target[baseIndex + 3] = 255;
      }
    }

    targetContext.putImageData(output, 0, 0);
    return output;
  }

  function loadFile(file) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      showToast("Choose a JPG, PNG, or WEBP image.");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      showToast("That image is over 20 MB. Try a smaller one.");
      return;
    }

    const nextUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      imageUrl = nextUrl;
      const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
      const width = Math.max(1, Math.round(image.naturalWidth * scale));
      const height = Math.max(1, Math.round(image.naturalHeight * scale));
      sourceCanvas.width = width;
      sourceCanvas.height = height;
      canvas.width = width;
      canvas.height = height;
      sourceContext.drawImage(image, 0, 0, width, height);
      sourcePixels = sourceContext.getImageData(0, 0, width, height);
      previewPixels = null;
      cachedMapsKey = "";
      cachedSmearKey = "";
      imageName = file.name.replace(/\.[^.]+$/, "") || "photo";
      canvas.hidden = false;
      document.getElementById("emptyState").hidden = true;
      document.getElementById("previewStamp").hidden = false;
      document.getElementById("replaceButton").textContent = "↗ Replace image";
      document.getElementById("imageMeta").textContent = `${width} × ${height} · ${file.name.toUpperCase()}`;
      document.getElementById("previewStatus").textContent = "SIGNAL LOCKED · EFFECT LIVE";
      dropZone.classList.add("has-image");
      document.getElementById("downloadButton").disabled = false;
      applyVideoButton.disabled = false;
      controlsToggle.hidden = false;
      setControlsVisible(true);
      resetControlsToDefault();
      renderSeed = Math.random() * 0xffffffff;
      requestRender(false, true);
    };
    image.onerror = () => {
      URL.revokeObjectURL(nextUrl);
      showToast("Couldn't open that image. Try another file.");
    };
    image.src = nextUrl;
  }

  function getVideoRecorderType() {
    if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) return "";
    return [
      "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
      "video/mp4",
      "video/webm;codecs=vp8,opus",
      "video/webm",
    ].find((type) => MediaRecorder.isTypeSupported(type)) || "";
  }

  let pendingVideo = null;
  const saveVideoButton = document.createElement("button");
  saveVideoButton.type = "button";
  saveVideoButton.textContent = "Save video";
  saveVideoButton.hidden = true;
  saveVideoButton.className = applyVideoButton.className;
  videoProgress.insertAdjacentElement("afterend", saveVideoButton);

  function downloadVideo(blob, filename) {
    const downloadUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = downloadUrl;
    anchor.download = filename;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 30000);
  }

  function buildShareableVideo(blob, baseName, mimeType) {
    if (!navigator.share || typeof navigator.canShare !== "function") return null;
    const isMp4 = (mimeType || "").toLowerCase().includes("mp4");
    const filename = `${baseName}-cyberbent.${isMp4 ? "mp4" : "webm"}`;
    const file = new File([blob], filename, {
      type: isMp4 ? "video/mp4" : "video/webm",
    });
    return navigator.canShare({ files: [file] }) ? { file, filename } : null;
  }

  saveVideoButton.addEventListener("click", () => {
    if (!pendingVideo) return;
    const payload = buildShareableVideo(
      pendingVideo.blob,
      pendingVideo.baseName,
      pendingVideo.mimeType,
    );

    if (payload) {
      showToast("Choose Save Video in the share sheet.");
      navigator
        .share({ files: [payload.file], title: payload.filename })
        .catch((error) => {
          if (error.name !== "AbortError") {
            downloadVideo(pendingVideo.blob, payload.filename);
          }
        });
      return;
    }

    downloadVideo(pendingVideo.blob, `${pendingVideo.baseName}-cyberbent.mp4`);
  });

  async function processVideoFile(file) {
    if (!file) return;
    const hasVideoExtension = /\.(mp4|mov|m4v|webm)$/i.test(file.name);
    if (!file.type.startsWith("video/") && !hasVideoExtension) {
      setVideoProgress("Choose a supported video file.");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setVideoProgress("That video is over 20 MB. Try a smaller one.");
      return;
    }
    if (!HTMLCanvasElement.prototype.captureStream || !getVideoRecorderType()) {
      setVideoProgress("This browser can't export filtered video. Try a current Safari or Chrome.");
      return;
    }

    let videoUrl = null;
    let audioContext = null;
    let stream = null;
    let recorder = null;
    let recordingResult = null;
    const video = document.createElement("video");
    const outputBaseName = file.name.replace(/\.[^.]+$/, "") || "video";
    const disabledControls = [
      ...Object.values(controls).filter(Boolean),
      document.getElementById("randomizeButton"),
      document.getElementById("downloadButton"),
    ];
    const originalDisabledStates = disabledControls.map((control) => control.disabled);
    disabledControls.forEach((control) => {
      control.disabled = true;
    });
    video.playsInline = true;
    video.muted = true;
    video.setAttribute("muted", "");
    video.preload = "auto";
    applyVideoButton.disabled = true;
    pendingVideo = null;
    saveVideoButton.hidden = true;
    setVideoProgress("Checking video metadata…");

    try {
      videoUrl = URL.createObjectURL(file);
      await new Promise((resolve, reject) => {
        const timeout = window.setTimeout(
          () => reject(new Error("Video metadata took too long to load. Try another video.")),
          45000,
        );
        const clearTimeoutAndResolve = () => {
          window.clearTimeout(timeout);
          resolve();
        };
        const clearTimeoutAndReject = () => {
          window.clearTimeout(timeout);
          reject(new Error("Couldn't open this video in your browser."));
        };
        video.addEventListener("loadedmetadata", clearTimeoutAndResolve, { once: true });
        video.addEventListener("error", clearTimeoutAndReject, { once: true });
        video.src = videoUrl;
        video.load();
      });

      if (!Number.isFinite(video.duration) || video.duration <= 0) {
        throw new Error("This video has no readable duration.");
      }
      if (video.duration > MAX_VIDEO_DURATION) {
        throw new Error(`Choose a video that is ${MAX_VIDEO_DURATION} seconds or shorter.`);
      }
      if (!video.videoWidth || !video.videoHeight) {
        throw new Error("This video has no readable picture frames.");
      }

      const recorderType = getVideoRecorderType();
      if (!recorderType) {
        throw new Error("This browser can't export filtered video. Try a current Safari or Chrome.");
      }
      const scale = Math.min(
        1,
        MAX_VIDEO_EDGE / video.videoWidth,
        MAX_VIDEO_EDGE / video.videoHeight,
      );
      const width = Math.max(2, Math.floor((video.videoWidth * scale) / 2) * 2);
      const height = Math.max(2, Math.floor((video.videoHeight * scale) / 2) * 2);
      const inputCanvas = document.createElement("canvas");
      const inputContext = inputCanvas.getContext("2d", { willReadFrequently: true });
      const outputCanvas = document.createElement("canvas");
      const outputContext = outputCanvas.getContext("2d", { willReadFrequently: true });
      inputCanvas.width = outputCanvas.width = width;
      inputCanvas.height = outputCanvas.height = height;
      const settings = getEffectSettings();
      const videoSeed = renderSeed;
      stream = outputCanvas.captureStream(VIDEO_FRAME_RATE);

      const isIOS = /iP(hone|ad|od)/i.test(navigator.userAgent);
      const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
      if (!isIOS && AudioContextConstructor) {
        setVideoProgress("Preparing audio…");
        try {
          audioContext = new AudioContextConstructor();
          const audioSource = audioContext.createMediaElementSource(video);
          const audioDestination = audioContext.createMediaStreamDestination();
          audioSource.connect(audioDestination);
          await waitWithTimeout(
            audioContext.resume(),
            1200,
            "Audio setup timed out. Continuing without audio…",
          );
          const audioTrack =
            audioContext.state === "running" && audioDestination.stream.getAudioTracks()[0];
          if (audioTrack) stream.addTrack(audioTrack);
          else {
            await audioContext.close();
            audioContext = null;
          }
        } catch {
          if (audioContext && audioContext.state !== "closed") await audioContext.close();
          audioContext = null;
        }
      }

      // Wait for first real frame before starting recorder (prevents black frame 0)
      await new Promise((resolve) => {
        if (video.readyState >= 2) resolve();
        else video.addEventListener("loadeddata", () => resolve(), { once: true });
      });

      video.currentTime = 0;
      video.playbackRate = 0.5;

      // Draw first frame and optionally build ghost layer
      inputContext.drawImage(video, 0, 0, width, height);
      const firstPixels = inputContext.getImageData(0, 0, width, height);

      const useGhost = settings.ghostOverlay;
      const ghostInterval = Math.max(0, Math.round(settings.ghostInterval));
      const ghostStack = [];
      const MAX_GHOSTS = 8;

      if (useGhost) {
        ghostStack.push(buildRainbowGhostCanvas(width, height, firstPixels, 1.15, 0));
      }

      // Render frame 0 cleanly to outputCanvas before recorder starts
      outputContext.save();
      outputContext.globalAlpha = 1;
      outputContext.globalCompositeOperation = "source-over";
      outputContext.clearRect(0, 0, width, height);
      renderImage(outputContext, firstPixels, settings, videoSeed, null);
      if (useGhost && ghostStack.length > 0) {
        outputContext.globalCompositeOperation = "screen";
        outputContext.globalAlpha = 0.7;
        outputContext.drawImage(ghostStack[0], 0, 0, width, height);
      }
      outputContext.restore();

      recorder = new MediaRecorder(stream, {
        mimeType: recorderType,
        videoBitsPerSecond: 2500000,
        audioBitsPerSecond: 128000,
      });
      const chunks = [];
      recordingResult = new Promise((resolve, reject) => {
        recorder.addEventListener("dataavailable", (event) => {
          if (event.data.size) chunks.push(event.data);
        });
        recorder.addEventListener("error", () => reject(new Error("Video recording failed.")), {
          once: true,
        });
        recorder.addEventListener(
          "stop",
          () => resolve(new Blob(chunks, { type: recorder.mimeType || recorderType })),
          { once: true },
        );
      });
      recordingResult.catch(() => {});
      recorder.start(250);

      try {
        await video.play();
      } catch (playError) {
        if (playError?.name === "NotAllowedError") {
          throw new Error("iPhone Chrome blocked playback for this clip. Try a local clip saved in Files.");
        }
        throw playError;
      }

      setVideoProgress(`Rendering ${width} × ${height} at up to ${VIDEO_FRAME_RATE} fps…`, 0);
      let nextFrameTime = 0;
      let reusableOutput = null;
      let lastProgress = -1;
      let frameCounter = 0;
      const videoTrack = stream.getVideoTracks()[0];

      await new Promise((resolve, reject) => {
        const timeout = window.setTimeout(
          () => reject(new Error("Video rendering timed out. Try a shorter or smaller video.")),
          video.duration * 6000 + 15000,
        );
        const renderFrame = () => {
          try {
            if (video.currentTime >= nextFrameTime || video.ended) {
              inputContext.drawImage(video, 0, 0, width, height);
              const pixels = inputContext.getImageData(0, 0, width, height);

              outputContext.save();
              outputContext.globalAlpha = 1;
              outputContext.globalCompositeOperation = "source-over";
              outputContext.clearRect(0, 0, width, height);

              reusableOutput = renderImage(
                outputContext,
                pixels,
                settings,
                videoSeed,
                reusableOutput,
              );

              if (useGhost && ghostStack.length > 0) {
                if (
                  ghostInterval > 0 &&
                  frameCounter > 0 &&
                  frameCounter % ghostInterval === 0
                ) {
                  const hueShift = (ghostStack.length * 0.13) % 1;
                  ghostStack.push(
                    buildRainbowGhostCanvas(width, height, pixels, 1.1, hueShift)
                  );
                  if (ghostStack.length > MAX_GHOSTS) ghostStack.shift();
                }

                const layerAlpha = Math.max(
                  0.18,
                  Math.min(0.75, 0.75 / Math.sqrt(ghostStack.length))
                );
                outputContext.globalCompositeOperation = "screen";
                for (let g = 0; g < ghostStack.length; g++) {
                  outputContext.globalAlpha = layerAlpha * (0.65 + 0.35 * (g / ghostStack.length));
                  outputContext.drawImage(ghostStack[g], 0, 0, width, height);
                }
              }
              outputContext.restore();

              videoTrack.requestFrame?.();
              frameCounter++;
              nextFrameTime = video.currentTime + (1 / VIDEO_FRAME_RATE) * 0.5;
              const progress = Math.min(100, Math.round((video.currentTime / video.duration) * 100));
              if (progress !== lastProgress) {
                videoProgress.value = progress;
                lastProgress = progress;
              }
            }
            if (video.ended) {
              window.clearTimeout(timeout);
              resolve();
              return;
            }
            window.requestAnimationFrame(renderFrame);
          } catch (error) {
            window.clearTimeout(timeout);
            reject(
              new Error(
                error.name === "SecurityError"
                  ? "The browser blocked access to this video. Try another local video file."
                  : "Couldn't render a video frame. Try a smaller video.",
              ),
            );
          }
        };
        window.requestAnimationFrame(renderFrame);
      });

      setVideoProgress("Finishing video export…", 100);
      if (recorder.state === "recording") recorder.stop();
      const blob = await waitWithTimeout(
        recordingResult,
        12000,
        "Video export is taking too long. Try another browser or a shorter clip.",
      );
      if (!blob.size) throw new Error("The browser couldn't create a video file.");
      const mimeType = recorder.mimeType || recorderType;
      const isMp4 = mimeType.toLowerCase().includes("mp4");
      const filename = `${outputBaseName}-cyberbent.${isMp4 ? "mp4" : "webm"}`;
      pendingVideo = { blob, baseName: outputBaseName, mimeType };

      if (buildShareableVideo(blob, outputBaseName, mimeType)) {
        saveVideoButton.hidden = false;
        setVideoProgress(`Done · ${width} × ${height} · tap Save video`, 100);
        showToast("Tap Save video, then Save Video to add to Photos.");
      } else {
        downloadVideo(blob, filename);
        setVideoProgress(`Done · ${width} × ${height} · saved to your downloads`, 100);
        showToast("Filtered video created on your device.");
      }
    } catch (error) {
      videoProgress.hidden = true;
      videoStatus.textContent = error.message;
      showToast(error.message);
      if (recorder?.state === "recording") recorder.stop();
    } finally {
      video.pause();
      video.removeAttribute("src");
      video.load();
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      if (stream) stream.getTracks().forEach((track) => track.stop());
      if (audioContext && audioContext.state !== "closed") await audioContext.close();
      disabledControls.forEach((control, index) => {
        control.disabled = originalDisabledStates[index];
      });
      applyVideoButton.disabled = !sourcePixels;
    }
  }

  document.getElementById("chooseButton").addEventListener("click", () => input.click());
  document.getElementById("replaceButton").addEventListener("click", () => input.click());
  applyVideoButton.addEventListener("click", () => {
    if (!sourcePixels) return;
    if (!HTMLCanvasElement.prototype.captureStream || !getVideoRecorderType()) {
      showToast("This browser can't export filtered video. Try a current Safari or Chrome.");
      return;
    }
    videoInput.click();
  });
  videoInput.addEventListener("change", (event) => {
    const file = event.currentTarget.files[0];
    event.currentTarget.value = "";
    processVideoFile(file);
  });
  controlsToggle.addEventListener("click", () => {
    setControlsVisible(controlPanel.hidden);
  });
  input.addEventListener("change", (event) => {
    loadFile(event.currentTarget.files[0]);
    event.currentTarget.value = "";
  });

  for (const eventName of ["dragenter", "dragover"]) {
    dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropZone.classList.add("is-dragging");
    });
  }
  for (const eventName of ["dragleave", "drop"]) {
    dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      if (eventName === "drop" && event.dataTransfer.files[0]) loadFile(event.dataTransfer.files[0]);
      dropZone.classList.remove("is-dragging");
    });
  }
  document.addEventListener("dragover", (event) => event.preventDefault());
  document.addEventListener("drop", (event) => event.preventDefault());

  for (const [id, outputId] of [
    ["glitchAmount", "glitchValue"],
    ["edgeAmount", "edgeValue"],
    ["colorShift", "colorShiftValue"],
    ["wrapAmount", "wrapValue"],
    ["grain", "grainValue"],
    ["prismAmount", "prismValue"],
    ["sparkleAmount", "sparkleValue"],
    ["pillarAmount", "pillarValue"],
    ["smearAngle", "smearAngleValue"],
    ["meltAmount", "meltValue"],
    ["ghostInterval", "ghostIntervalValue"],
  ]) {
    const range = document.getElementById(id);
    updateRange(range, document.getElementById(outputId));
    range.addEventListener("input", () => {
      isInteracting = true;
      updateRange(range, document.getElementById(outputId));
      requestRender();
      window.clearTimeout(interactionTimer);
      interactionTimer = window.setTimeout(() => {
        isInteracting = false;
        requestRender(false, true);
      }, 220);
    });
    range.addEventListener("change", () => {
      isInteracting = false;
      window.clearTimeout(interactionTimer);
      requestRender(false, true);
    });
  }

  controls.palette.addEventListener("change", () => {
    updatePaletteSwatches();
    requestRender(false, true);
  });
  controls.negativeColors.addEventListener("change", () => requestRender(false, true));
  controls.scanlines.addEventListener("change", () => requestRender(false, true));
  controls.chromeLiquid.addEventListener("change", () => requestRender(false, true));
  controls.lightMask.addEventListener("change", () => requestRender(false, true));
  controls.ghostOverlay.addEventListener("change", () => requestRender(false, true));
  updatePaletteSwatches();

  document.getElementById("randomizeButton").addEventListener("click", () => {
    const paletteNames = [
      "natural",
      "prism-peel",
      "light-smear",
      "crystal-glitter",
      "liquid-ribbon",
      "celestial-cloud",
      "liquid-opal",
      "psychedelic-wrap",
      ...Object.keys(channelSplits),
      ...Object.keys(palettes).filter(
        (p) => !["celestial-cloud", "liquid-opal"].includes(p)
      ),
    ];
    controls.palette.value = paletteNames[Math.floor(Math.random() * paletteNames.length)];
    for (const range of [
      controls.glitchAmount,
      controls.edgeAmount,
      controls.wrapAmount,
      controls.grain,
      controls.prismAmount,
      controls.sparkleAmount,
      controls.pillarAmount,
      controls.meltAmount,
    ]) {
      range.value = String(18 + Math.floor(Math.random() * 83));
      range.dispatchEvent(new Event("input", { bubbles: true }));
    }
    controls.colorShift.value = String(18 + Math.floor(Math.random() * 483));
    controls.colorShift.dispatchEvent(new Event("input", { bubbles: true }));
    controls.smearAngle.value = String(-90 + Math.floor(Math.random() * 181));
    controls.smearAngle.dispatchEvent(new Event("input", { bubbles: true }));
    controls.ghostInterval.value = String(Math.floor(Math.random() * 30));
    controls.ghostInterval.dispatchEvent(new Event("input", { bubbles: true }));
    controls.ghostOverlay.checked = Math.random() > 0.25;
    controls.ghostOverlay.dispatchEvent(new Event("change", { bubbles: true }));
    controls.negativeColors.checked = Math.random() > 0.82;
    controls.negativeColors.dispatchEvent(new Event("change", { bubbles: true }));
    controls.scanlines.checked = Math.random() > 0.65;
    controls.chromeLiquid.checked = Math.random() > 0.2;
    controls.chromeLiquid.dispatchEvent(new Event("change", { bubbles: true }));
    controls.lightMask.checked = Math.random() > 0.2;
    controls.lightMask.dispatchEvent(new Event("change", { bubbles: true }));
    updatePaletteSwatches();
    requestRender(true, true);
    showToast("New frequencies found ✳");
  });

  function downloadPng(blob, filename) {
    const downloadUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = downloadUrl;
    anchor.download = filename;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
  }

  document.getElementById("downloadButton").addEventListener("click", () => {
    if (!sourcePixels) return;
    canvas.toBlob((blob) => {
      if (!blob) {
        showToast("Couldn't export this image. Please try again.");
        return;
      }
      const filename = `${imageName}-cyberbent.png`;
      const file = new File([blob], filename, { type: "image/png" });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        showToast("Choose Save Image in the share sheet to add it to Photos.");
        navigator.share({ files: [file], title: filename }).catch((error) => {
          if (error.name !== "AbortError") {
            showToast("Couldn't share the image. Starting a PNG download instead.");
            downloadPng(blob, filename);
          }
        });
        return;
      }
      downloadPng(blob, filename);
    }, "image/png");
  });
})();