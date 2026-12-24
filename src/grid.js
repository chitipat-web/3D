// where the bikes stand before a race: in the painted boxes (ride-trackside.js), k: 0 is in front
export const box = (k) => ({ back: 8.2 + 4.5 * k, off: [-3.4, 0, 3.4][k % 3] });
