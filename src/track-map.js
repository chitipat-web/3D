// The circuit from above, drawn into an <svg>. more: what else goes on top.
export function drawMap(svg, track, more = '') {
  const [xs, zs] = [[...track.x], [...track.z]];
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const pad = 32;
  let d = '';
  for (let i = 0; i < track.n; i += 6) d += `${d ? 'L' : 'M'}${xs[i].toFixed(0)} ${zs[i].toFixed(0)}`;
  svg.setAttribute('viewBox', `${(x0 - pad).toFixed(0)} ${(z0 - pad).toFixed(0)} ${(x1 - x0 + 2 * pad).toFixed(0)} ${(z1 - z0 + 2 * pad).toFixed(0)}`);
  svg.innerHTML = `<path d="${d}Z" class="road" pathLength="1"/><path d="M${track.point(0, -26).map(Math.round).join(' ')}L${track.point(0, 26).map(Math.round).join(' ')}" class="start"/>${more}`;
}
