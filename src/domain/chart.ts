export function niceScale(min: number, max: number, parts = 4) {
  const top = Math.max(max, 1000);
  const raw = (top - min) / parts;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((v) => v >= raw) ?? 10 * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(top / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(v);
  return { lo, hi, ticks };
}

/** Caminho SVG em um viewBox 600×100; null interrompe a linha. */
export function linePath(values: (number | null)[], lo: number, hi: number) {
  let path = "";
  let pen = "M";
  values.forEach((v, i) => {
    if (v === null) { pen = "M"; return; }
    const x = ((i + 0.5) / values.length) * 600;
    const y = 100 - ((v - lo) / (hi - lo)) * 100;
    path += `${pen}${x.toFixed(1)} ${y.toFixed(2)} `;
    pen = "L";
  });
  return path.trim();
}
