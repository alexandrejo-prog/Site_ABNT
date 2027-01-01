/**
 * Wrapper ESM para o pacote CJS `image-ssim` (dependência transitória já
 * instalada). API: compare({data,width,height,channels}, …, windowSize) →
 * { ssim, mcs }. O pacote espera RGB (channels=3) row-major.
 */
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-require-imports
const ssimCjs = require("image-ssim") as { compare: (a: unknown, b: unknown, windowSize?: number) => { ssim: number; mcs: number } };

export const ImageSSIM = ssimCjs;
