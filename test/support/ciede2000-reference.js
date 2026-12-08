"use strict";

/**
 * Independent CIEDE2000 oracle, transcribed step by step from
 *   G. Sharma, W. Wu, E. N. Dalal, "The CIEDE2000 color-difference formula:
 *   Implementation notes, supplementary test data, and mathematical
 *   observations", Color Res. Appl. 30(1):21-30, 2005.
 *
 * It deliberately shares no code with Colours.ts and follows the paper's
 * structure (including every case of the hue-difference Δh′ and mean-hue h̄′
 * definitions) rather than any optimisation, so differential tests against it
 * can catch deviations that the paper's 34 published pairs do not exercise.
 *
 * kL = kC = kH = 1 (reference conditions).
 */
function ciede2000Reference(lab1, lab2) {
	const [L1, a1, b1] = lab1;
	const [L2, a2, b2] = lab2;
	const deg = Math.PI / 180;

	// Chroma C*ab and its mean
	const C1 = Math.hypot(a1, b1);
	const C2 = Math.hypot(a2, b2);
	const Cbar = (C1 + C2) / 2;
	// G: a* rescaling factor
	const G = 0.5 * (1 - Math.sqrt(Cbar ** 7 / (Cbar ** 7 + 25 ** 7)));
	// a′ and C′
	const a1p = (1 + G) * a1;
	const a2p = (1 + G) * a2;
	const C1p = Math.hypot(a1p, b1);
	const C2p = Math.hypot(a2p, b2);
	// h′: hue angle in [0°, 360°), defined as 0 when a′ = b′ = 0
	const hue = (b, ap) =>
		b === 0 && ap === 0 ? 0 : (((Math.atan2(b, ap) / deg) % 360) + 360) % 360;
	const h1p = hue(b1, a1p);
	const h2p = hue(b2, a2p);

	// ΔL′ and ΔC′
	const dLp = L2 - L1;
	const dCp = C2p - C1p;
	// Δh′ (all four cases)
	let dhp;
	if (C1p * C2p === 0) {
		dhp = 0;
	} else if (Math.abs(h2p - h1p) <= 180) {
		dhp = h2p - h1p;
	} else if (h2p - h1p > 180) {
		dhp = h2p - h1p - 360;
	} else {
		dhp = h2p - h1p + 360;
	}
	// ΔH′
	const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * deg);

	// L̄′ and C̄′
	const Lbarp = (L1 + L2) / 2;
	const Cbarp = (C1p + C2p) / 2;
	// h̄′ (all four cases)
	let hbarp;
	if (C1p * C2p === 0) {
		hbarp = h1p + h2p;
	} else if (Math.abs(h1p - h2p) <= 180) {
		hbarp = (h1p + h2p) / 2;
	} else if (h1p + h2p < 360) {
		hbarp = (h1p + h2p + 360) / 2;
	} else {
		hbarp = (h1p + h2p - 360) / 2;
	}

	// T
	const T =
		1 -
		0.17 * Math.cos((hbarp - 30) * deg) +
		0.24 * Math.cos(2 * hbarp * deg) +
		0.32 * Math.cos((3 * hbarp + 6) * deg) -
		0.2 * Math.cos((4 * hbarp - 63) * deg);
	// Δθ
	const dTheta = 30 * Math.exp(-(((hbarp - 275) / 25) ** 2));
	// R_C, S_L, S_C, S_H, R_T
	const RC = 2 * Math.sqrt(Cbarp ** 7 / (Cbarp ** 7 + 25 ** 7));
	const SL =
		1 + (0.015 * (Lbarp - 50) ** 2) / Math.sqrt(20 + (Lbarp - 50) ** 2);
	const SC = 1 + 0.045 * Cbarp;
	const SH = 1 + 0.015 * Cbarp * T;
	const RT = -Math.sin(2 * dTheta * deg) * RC;

	// ΔE00
	return Math.sqrt(
		(dLp / SL) ** 2 +
			(dCp / SC) ** 2 +
			(dHp / SH) ** 2 +
			RT * (dCp / SC) * (dHp / SH),
	);
}

module.exports = { ciede2000Reference };
