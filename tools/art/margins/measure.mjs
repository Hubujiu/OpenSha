import sharp from "sharp";

export const DEFAULT_ALPHA = 128;
export const MIN_PERCENT = 3;

export function checkAlpha(value) {
  if (!Number.isInteger(value) || value < 1 || value > 255) {
    throw new RangeError("Alpha 阈值须为 1 到 255 的整数");
  }
}

function unmeasured(status, width = null, height = null, cornerAlpha = null) {
  return {status, width, height, margins: null, narrowest: [], touching: [], cornerAlpha};
}

// Pixels are packed RGBA8 in row-major order, without padding. Read only alpha.
export function measureRgba(data, width, height, {alphaThreshold = DEFAULT_ALPHA} = {}) {
  checkAlpha(alphaThreshold);
  if (!(data instanceof Uint8Array || data instanceof Uint8ClampedArray) ||
      !Number.isSafeInteger(width) || width < 1 || !Number.isSafeInteger(height) || height < 1 ||
      data.length !== width * height * 4) {
    throw new TypeError("需要与宽高匹配的 RGBA8 像素数据");
  }

  return scan(data, width, height, alphaThreshold, 0);
}

function scan(data, width, height, alphaThreshold, shift) {
  // Keep faint corner pixels visible to reviewers even when below the threshold.
  const cornerAlpha = {
    topLeft: data[3] >>> shift, topRight: data[width * 4 - 1] >>> shift,
    bottomLeft: data[data.length - width * 4 + 3] >>> shift, bottomRight: data.at(-1) >>> shift,
  };
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  let visible = false;
  for (let y = 0, offset = 3; y < height; y++) {
    for (let x = 0; x < width; x++, offset += 4) {
      const alpha = data[offset];
      if (alpha === 0) continue;
      visible = true;
      if ((alpha >>> shift) < alphaThreshold) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = y;
    }
  }
  if (x1 < 0) return unmeasured(visible ? "below-threshold" : "transparent", width, height, cornerAlpha);

  // x1 and y1 are inclusive. Compare integer products before formatting percentages.
  const gaps = {left: x0, top: y0, right: width - 1 - x1, bottom: height - 1 - y1};
  const margins = {}, touching = [];
  let pass = true;
  for (const [side, pixels] of Object.entries(gaps)) {
    const size = side === "left" || side === "right" ? width : height;
    margins[side] = {pixels, ratio: pixels / size};
    if (pixels === 0) touching.push(side);
    if (100 * pixels < MIN_PERCENT * size) pass = false;
  }
  const sides = Object.keys(margins);
  const min = Math.min(...sides.map(side => margins[side].ratio));
  const narrowest = sides.filter(side => margins[side].ratio === min);
  const status = touching.length ? "touching" : pass ? "pass" : "tight";
  return {status, width, height, margins, narrowest, touching, cornerAlpha};
}

// Only decoding failures become per-image results. Invalid API arguments still throw.
export async function measurePng(source, {alphaThreshold = DEFAULT_ALPHA} = {}) {
  checkAlpha(alphaThreshold);
  if (typeof source !== "string" && !(source instanceof Uint8Array)) {
    throw new TypeError("需要 PNG 文件路径或字节数据");
  }
  let data, info;
  try {
    const image = sharp(source, {failOn: "warning"});
    const {format, width, height, hasAlpha, depth} = await image.metadata();
    if (format !== "png") return unmeasured("not-png", width, height);
    // Decode the complete raster even for RGB to catch truncated PNGs.
    if (depth === "ushort" && hasAlpha) {
      // Preserve nonzero sub-byte alpha for transparent vs below-threshold.
      ({data, info} = await image.toColourspace("rgb16").raw({depth: "ushort"}).toBuffer({resolveWithObject: true}));
      return scan(new Uint16Array(data.buffer, data.byteOffset, data.byteLength / 2),
        info.width, info.height, alphaThreshold, 8);
    }
    ({data, info} = await image.toColourspace("srgb").raw().toBuffer({resolveWithObject: true}));
    if (!hasAlpha) return unmeasured("no-alpha", width, height);
  } catch (error) {
    return {...unmeasured("decode-error"), error: error.message};
  }
  return measureRgba(data, info.width, info.height, {alphaThreshold});
}
