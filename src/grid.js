// where the bikes stand before a race: in the painted boxes (ride-trackside.js), k: 0 is in front
// and racing cars with twice the room, in every other one
export const box = (k, cars = false) => {
  const n = cars ? k * 2 : k;
  return { back: 8.2 + 4.5 * n, off: [-3.4, 0, 3.4][n % 3] };
};
