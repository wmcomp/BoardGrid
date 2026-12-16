import { dateFormat } from './constant';
import { amount } from './format';

export function distribute(weights: number[], total: number) {
  const sum = weights.reduce((a, b) => a + b, 0);
  const values = weights.map((value) => Math.round((value / sum) * total));
  values[0] += total - values.reduce((a, b) => a + b, 0);
  return values;
}

export function dateLabel(offset: number) {
  const day = new Date();
  day.setDate(day.getDate() - offset);
  return dateFormat.format(day).replace('.', '');
}

export function revenuePoint(
  index: number,
  interval: number,
  amounts: number[],
  baseline: number[],
) {
  const offset = (amounts.length - 1 - index) * interval;
  const date =
    interval === 1
      ? dateLabel(offset)
      : `${dateLabel(offset + interval - 1)} – ${dateLabel(offset)}`;
  return {
    comparison: amount(baseline[index]),
    date,
    value: amount(amounts[index]),
  };
}

export function curve(values: number[], limit: number) {
  const step = 100 / (values.length - 1);
  const points = values.map((value) => 100 - (value / limit) * 100);
  // Keep each segment monotone while smoothing the bends in the line.
  const slopes = points.map((y, i) => {
    if (i === 0) return points[1] - y;
    if (i === points.length - 1) return y - points[i - 1];
    const a = y - points[i - 1];
    const b = points[i + 1] - y;
    return a * b > 0 ? (2 * a * b) / (a + b) : 0;
  });
  let path = `M0 ${points[0]}`;
  for (let i = 1; i < values.length; i++) {
    const x = i * step;
    path += ` C${x - (2 * step) / 3} ${points[i - 1] + slopes[i - 1] / 3} ${x - step / 3} ${points[i] - slopes[i] / 3} ${x} ${points[i]}`;
  }
  return path;
}
