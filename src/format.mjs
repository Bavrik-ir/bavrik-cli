/** @param {any} value @param {boolean} json @param {string[]} [keys] */
export function print(value, json, keys) {
  if (json || !Array.isArray(value)) {
    console.log(JSON.stringify(value, null, 2));
    return;
  }
  if (!keys) {
    for (const line of value) console.log(line);
    return;
  }
  const rows = value.map(row => keys.map(key => String(row[key] ?? '').replace(/[\x00-\x1f\x7f-\x9f]/g, ' ')));
  const widths = keys.map((key, i) => rows.reduce((max, row) => Math.max(max, row[i].length), key.length));
  for (const row of [keys, ...rows]) {
    console.log(row.map((cell, i) => cell.padEnd(widths[i])).join('  ').trimEnd());
  }
}
