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
  let toastTimer;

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

  setControlsVisible(true);

  function requestRender(newSeed = false) {
    if (newSeed) renderSeed = Math.random() * 0xffffffff;
    if (!sourcePixels || renderQueued) return;
    renderQueued = true;
    window.requestAnimationFrame(() => {
      renderQueued = false;
      renderImage();
    });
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
    };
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

    const pixelCount = width * height;
    const luma = new Float32Array(pixelCount);
    const softLuma = new Float32Array(pixelCount);
    const edgeMap =
      edgePunch > 0 || isAlgorithmic || (isCelestial && melt > 0)
        ? new Float32Array(pixelCount)
        : null;

    for (let i = 0; i < pixelCount; i++) {
      luma[i] = luminanceAt(source, i * 4);
    }

    if (isCelestial || isAlgorithmic) {
      const r = Math.max(1, Math.round(Math.min(width, height) * 0.01));
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let sum = 0;
          let count = 0;
          for (let dy = -r; dy <= r; dy += 2) {
            const yy = Math.max(0, Math.min(height - 1, y + dy));
            for (let dx = -r; dx <= r; dx += 2) {
              const xx = Math.max(0, Math.min(width - 1, x + dx));
              sum += luma[yy * width + xx];
              count++;
            }
          }
          softLuma[y * width + x] = sum / count;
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

    // Precompute directional smear vectors (angle -1 = vertical, +1 = horizontal)
    const smearDirX = smearAngle;
    const smearDirY = 1 - Math.abs(smearAngle);
    const smearLen = Math.round(pillar * Math.min(width, height) * 0.16);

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

    // Precompute rainbow trail accumulator for light-smear modes
    const smearAccum =
      isAlgorithmic && (mode === "light-smear" || prism > 0.35)
        ? new Float32Array(pixelCount * 3)
        : null;

    if (smearAccum && smearLen > 2) {
      const steps = 12;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const idx = y * width + x;
          const l = luma[idx];
          if (l < 0.28) continue;
          const weight = Math.pow(l - 0.28, 1.6) * (lightMask ? 1 : 0.6);
          const hue = ((x / width) * 0.7 + (y / height) * 0.9 + l * 1.4) % 1;
          const rgb = hueToRgb(hue);
          for (let s = 1; s <= steps; s++) {
            const t = s / steps;
            const falloff = (1 - t) * (1 - t) * weight;
            const sx = Math.round(x + smearDirX * smearLen * t);
            const sy = Math.round(y + smearDirY * smearLen * t);
            if (sx < 0 || sx >= width || sy < 0 || sy >= height) continue;
            const sIdx = (sy * width + sx) * 3;
            smearAccum[sIdx] += rgb[0] * falloff * 0.55;
            smearAccum[sIdx + 1] += rgb[1] * falloff * 0.55;
            smearAccum[sIdx + 2] += rgb[2] * falloff * 0.55;
          }
        }
      }
    }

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

          // 1. Chromatic prism peel: sample RGB shifted radially from bright areas
          if (prism > 0) {
            const peel = (1.5 + prism * 18) * (0.35 + localL * 0