// RBJ Audio EQ Cookbook — magnitude response of a peaking biquad filter.
// Returns the gain in dB at `freq` for a peaking filter centered at
// `centerFreq` with the given gain (dB) and Q. Assumed sample rate 44.1k.
//
// Several of these in series can be summed (filters cascade → dB adds).

const FS = 44100;

export function peakingDb(
  freq: number,
  centerFreq: number,
  gainDb: number,
  Q: number
): number {
  if (gainDb === 0) return 0; // unity → no contribution

  const A = Math.pow(10, gainDb / 40); // sqrt(10^(dB/20))
  const omega0 = (2 * Math.PI * centerFreq) / FS;
  const alpha = Math.sin(omega0) / (2 * Q);
  const cosOmega0 = Math.cos(omega0);

  // Unnormalized coefficients
  let b0 = 1 + alpha * A;
  let b1 = -2 * cosOmega0;
  let b2 = 1 - alpha * A;
  const a0 = 1 + alpha / A;
  let a1 = -2 * cosOmega0;
  let a2 = 1 - alpha / A;

  // Normalize by a0
  b0 /= a0;
  b1 /= a0;
  b2 /= a0;
  a1 /= a0;
  a2 /= a0;

  // Evaluate |H(e^jω)|² at the target frequency.
  const omega = (2 * Math.PI * freq) / FS;
  const cosO = Math.cos(omega);
  const sinO = Math.sin(omega);
  const cos2O = Math.cos(2 * omega);
  const sin2O = Math.sin(2 * omega);

  const numRe = b0 + b1 * cosO + b2 * cos2O;
  const numIm = -(b1 * sinO + b2 * sin2O);
  const numMagSq = numRe * numRe + numIm * numIm;

  const denRe = 1 + a1 * cosO + a2 * cos2O;
  const denIm = -(a1 * sinO + a2 * sin2O);
  const denMagSq = denRe * denRe + denIm * denIm;

  // 10·log10(|H|²) = 20·log10(|H|)
  return 10 * Math.log10(numMagSq / denMagSq);
}

export function combinedDb(
  freq: number,
  bands: ReadonlyArray<{ freq: number; q: number }>,
  gains: ReadonlyArray<number>
): number {
  let total = 0;
  for (let i = 0; i < bands.length; i++) {
    total += peakingDb(freq, bands[i].freq, gains[i] ?? 0, bands[i].q);
  }
  return total;
}
