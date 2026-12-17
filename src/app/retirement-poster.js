import {formatSummaryHkd} from './retirement-summary.js';

export async function createRetirementPoster({title, rows, flows, highlights}) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  const width = 720, pad = 38;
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
  const overview = (flows ? rows.slice(0, -2) : rows).map(([label, value]) => ({
    label: wrap(label, 270, 17, 600), value: wrap(value, 270, 21, 650)
  }));
  const overviewRows = [];
  for (let i = 0; i < overview.length; i += 2) {
    const pair = overview.slice(i, i + 2);
    overviewRows.push({pair, height: Math.max(...pair.map(v => v.label.length * 23 + v.value.length * 29)) + 30});
  }
  const f = formatSummaryHkd;
  const cards = flows ? [
    {label: flows.deferred ? '首3個領取年度' : '首7年', amount: f(flows.first.guaranteedMonthly),
      lines: ['每月保證收入 · ' + f(flows.first.guaranteedAnnual) + '／年',
        ...(flows.deferred ? ['領取第1–2年（保單第6–7年）；第3年起見下方'] : [])]},
    {label: '第8保單年起', amount: f(flows.later.totalMonthly),
      lines: ['每月保證 ' + f(flows.later.guaranteedMonthly) + ' ＋ 額外收入 ' + f(flows.later.extraMonthly),
        f(flows.later.totalAnnual) + '／年（保證 ' + f(flows.later.guaranteedAnnual) + ' ＋ 額外 ' + f(flows.later.extraAnnual) + '）']}
  ] : [];
  const displayCards = (highlights || cards).map(card => ({...card, lines:card.lines.flatMap(line => wrap(line, 586, 17, 500))}));
  const cardHeight = card => 106 + card.lines.length * 25;
  const height = 190 + displayCards.reduce((sum, card) => sum + cardHeight(card) + 12, 0)
    + 42 + overviewRows.reduce((sum, row) => sum + row.height, 0) + 30;
  canvas.width = width * 2;
  canvas.height = Math.ceil(height * 2);
  ctx.scale(2, 2);
  const rect = (x, y, w, h, color, radius = 0) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, radius); ctx.fill();
  };
  const text = (value, x, y, size, weight, color) => {
    ctx.font = font(size, weight); ctx.fillStyle = color; ctx.fillText(value, x, y);
  };
  rect(0, 0, width, height, '#e9eff8');
  rect(14, 14, width - 28, height - 28, '#ffffff', 24);
  const gradient = ctx.createLinearGradient(24, 24, width - 24, 180);
  gradient.addColorStop(0, '#183475'); gradient.addColorStop(1, '#4365b6');
  rect(24, 24, width - 48, 150, gradient, 18);
  text('AVA  ·  EverBliss', pad + 12, 58, 17, 650, '#dce8ff');
  text(title, pad + 12, 109, 34, 700, '#ffffff');
  text('個人規劃 · 客戶總結', pad + 12, 143, 18, 400, '#dce8ff');
  let y = 190;
  for (const [index, card] of displayCards.entries()) {
    const h = cardHeight(card);
    rect(28, y, width - 56, h, index ? '#e8f3ef' : '#eaf0ff', 16);
    const ink = index ? '#235e50' : '#294990';
    text(card.label, pad + 12, y + 29, 18, 650, ink);
    text(card.amount + (card.suffix ?? '／月'), pad + 12, y + 72, 32, 700, ink);
    card.lines.forEach((line, i) => text(line, pad + 12, y + 99 + i * 25, 17, 500, '#35465f'));
    y += h + 12;
  }
  text('規劃資料', pad, y + 25, 21, 700, '#233556');
  y += 42;
  for (const row of overviewRows) {
    row.pair.forEach((item, column) => {
      const x = pad + column * 330;
      item.label.forEach((line, i) => text(line, x, y + 20 + i * 23, 17, 600, '#536581'));
      item.value.forEach((line, i) => text(line, x, y + 24 + item.label.length * 23 + i * 29, 21, 650, '#233556'));
    });
    y += row.height;
    rect(pad, y - 1, width - pad * 2, 1, '#dce4f0');
  }
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG unavailable')), 'image/png'));
}

export async function shareRetirementPoster(blob, preferShare = true, filename = 'EverBliss-退休現金流總結.png', title = '退休現金流總結') {
  if (preferShare && typeof File !== 'undefined' && navigator.share && navigator.canShare) {
    const files = [new File([blob], filename, {type: 'image/png'})];
    if (navigator.canShare({files})) {
      try { await navigator.share({files, title}); return 'shared'; }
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
