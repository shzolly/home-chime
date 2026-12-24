// Every generated picture is different, so the prompt alone cannot promise
// readable text. The dashboard measures each picture and dims it when needed.
const maximumBrightness = 0.9;
const minimumBrightness = 0.2;
// White text on this luminance has a contrast of 7.5:1, before the shade behind it.
const targetLuminance = 0.09;

function luminance(red, green, blue) {
  const [r, g, b] = [red, green, blue].map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** CSS brightness() for RGBA pixels, based on the brightest areas, not the average. */
export function brightnessForPixels(pixels) {
  const values = [];
  for (let index = 0; index < pixels.length; index += 4) values.push(luminance(pixels[index], pixels[index + 1], pixels[index + 2]));
  if (!values.length) return maximumBrightness;
  values.sort((a, b) => a - b);
  const bright = values[Math.floor((values.length - 1) * 0.95)];
  if (bright <= 0) return maximumBrightness;
  const brightness = (targetLuminance / bright) ** (1 / 2.2);
  return Number(Math.min(maximumBrightness, Math.max(minimumBrightness, brightness)).toFixed(3));
}

/** Measure the part of a loaded picture that sits behind text: the middle. */
export function sceneBrightness(image) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 48;
    canvas.height = 32;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return brightnessForPixels(context.getImageData(9, 3, 30, 26).data);
  } catch { return 0.5; }
}
