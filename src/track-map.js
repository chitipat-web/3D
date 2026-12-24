// The circuit from above, drawn into an <svg>. more(k): what else goes on top;
// lines and dots of a wide circuit are k times as thick, to look the same.
export function drawMap(svg, track, more = () => '') {
  const [xs, zs] = [[...track.x], [...track.z]];
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const k = Math.max(x1 - x0, (z1 - z0) * 1.35) / 825;
  const pad = 32 * k;
  const mark = (d) => track.point(0, d * k).map(Math.round).join(' ');
  svg.style.setProperty('--k', k.toFixed(3));
  let d = '';
  for (let i = 0; i < track.n; i += 6) d += `${d ? 'L' : 'M'}${xs[i].toFixed(0)} ${zs[i].toFixed(0)}`;
  svg.setAttribute('viewBox', `${(x0 - pad).toFixed(0)} ${(z0 - pad).toFixed(0)} ${(x1 - x0 + 2 * pad).toFixed(0)} ${(z1 - z0 + 2 * pad).toFixed(0)}`);
  svg.innerHTML = `<path d="${d}Z" class="road" pathLength="1"/><path d="M${mark(-26)}L${mark(26)}" class="start"/>${more(k)}`;
}
