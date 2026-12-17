export async function createRetirementPoster({title, rows, note}) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  const width = 720, padding = 36;
  const font = (size, weight = 400) => weight + ' ' + size + 'px system-ui, sans-serif';
  const wrap = (value, maxWidth, size, weight) => {
    ctx.font = font(size, weight);
    const lines = [];
    for (const part of String(value).split('\n')) {
      let line = '';
      for (const char of part) {
        if (line && ctx.measureText(line + char).width > maxWidth) { lines.push(line); line = ''; }
        line += char;
      }
      lines.push(line);
    }
    return lines;
  };
  const items = rows.map(([label, value]) => ({
    label: wrap(label, 205, 18, 600), value: wrap(value, 415, 20, 650)
  }));
  const rowHeights = items.map(item => Math.max(item.label.length * 27, item.value.length * 29) + 24);
  const noteLines = wrap(note, width - padding * 2, 16, 400);
  const height = 160 + rowHeights.reduce((a, b) => a + b, 0) + noteLines.length * 24 + 66;
  canvas.width = width * 2;
  canvas.height = Math.ceil(height * 2);
  ctx.scale(2, 2);
  const rect = (x, y, w, h, color, radius = 0) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fill();
  };
  const text = (value, x, y, size, weight, color) => {
    ctx.font = font(size, weight);
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  };
  rect(0, 0, width, height, '#eaf0fc');
  rect(18, 18, width - 36, height - 36, '#ffffff', 22);
  text('AVA  ·  EverBliss', padding, 52, 18, 650, '#4058a1');
  text(title, padding, 99, 34, 700, '#233556');
  text('個人規劃 · 客戶總結', padding, 129, 18, 400, '#536581');
  let y = 160;
  items.forEach((item, i) => {
    if (i >= rows.length - 2) rect(28, y, width - 56, rowHeights[i], '#edf3ff', 10);
    item.label.forEach((line, j) => text(line, padding + 8, y + 25 + j * 27, 18, 600, '#536581'));
    item.value.forEach((line, j) => text(line, 265, y + 26 + j * 29, 20, 650, '#233556'));
    y += rowHeights[i];
    rect(padding, y - 1, width - padding * 2, 1, '#dce4f0');
  });
  y += 26;
  noteLines.forEach((line, i) => text(line, padding, y + i * 24, 16, 400, '#536581'));
  y += noteLines.length * 24 + 6;
  text('僅供討論，實際利益以保單條款及正式建議書為準。', padding, y, 15, 400, '#536581');
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG unavailable')), 'image/png'));
}

export async function shareRetirementPoster(blob, preferShare = true) {
  const filename = 'EverBliss-退休現金流總結.png';
  if (preferShare && typeof File !== 'undefined' && navigator.share && navigator.canShare) {
    const files = [new File([blob], filename, {type: 'image/png'})];
    if (navigator.canShare({files})) {
      try { await navigator.share({files, title: '退休現金流總結'}); return 'shared'; }
      catch (error) { if (error?.name === 'AbortError') throw error; }
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return 'downloaded';
}
