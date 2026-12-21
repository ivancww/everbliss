import {formatSummaryHkd} from './retirement-summary.js';

// The customer image uses the same selected years and comparison as the page.
export async function createOalaPoster({title, rows, phases, comparison, points, benefits = [], benefitImages = []}) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  const width = 840, margin = 32, gap = 12, inner = width - margin * 2;
  const font = (size, weight) => weight + ' ' + size + 'px system-ui, sans-serif';
  const wrap = (value, max, size, weight) => {
    ctx.font = font(size, weight);
    const lines = [];
    let line = '';
    for (const char of String(value)) {
      if (line && ctx.measureText(line + char).width > max) {
        lines.push(line); line = '';
      }
      line += char;
    }
    if (line) lines.push(line);
    return lines;
  };
  const blocks = [];
  const card = (x, y, w, h, color) => blocks.push(c => {
    c.fillStyle = color; c.beginPath(); c.roundRect(x, y, w, h, 16); c.fill();
  });
  const text = (value, x, y, w, size, weight, color) => {
    const lines = wrap(value, w, size, weight);
    lines.forEach((line, i) => blocks.push(c => {
      c.font = font(size, weight); c.fillStyle = color;
      c.fillText(line, x, y + i * (size + 6));
    }));
    return lines.length * (size + 6);
  };
  card(16, 16, width - 32, 124, '#294990');
  text('AVA · EverBliss', margin + 8, 49, inner - 16, 17, 600, '#dce8ff');
  text(title, margin + 8, 92, inner - 16, 32, 700, '#ffffff');
  text('個人規劃 · 客戶總結', margin + 8, 122, inner - 16, 16, 400, '#dce8ff');
  let y = 154;
  // Load selected lifestyle illustrations before drawing the PNG.
  const images = await Promise.all(benefitImages.map(async item => {
    if (typeof Image === 'undefined') return null;
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = new URL('../../assets/oala/' + item.image + '.jpeg', import.meta.url).href;
    });
  }));
  if (benefitImages.length) {
    text('希望擁有的退休生活', margin, y + 22, inner, 22, 700, '#233556');
    y += 36;
    const w = (inner - gap * (benefitImages.length - 1)) / benefitImages.length;
    const h = w * 3 / 4;
    const top = y;
    const captions = benefitImages.map((item, i) => {
      const x = margin + i * (w + gap), img = images[i];
      if (img) blocks.push(c => c.drawImage(img, x, top, w, h));
      return text(item.label, x + 4, top + h + 22, w - 8, 16, 600, '#294990');
    });
    y += h + 26 + Math.max(...captions) + 12;
  }
  for (const phase of phases) for (const v of phase.points) {
    const f = formatSummaryHkd;
    const lines = [
      phase.label + ' · 第' + v.year + '保單年',
      f(v.total) + '／月',
      '年金 ' + f(v.guaranteedMonthly + v.extraMonthly) + ' ＋ 長生津 ' + f(v.allowance),
      '保證 ' + f(v.guaranteedMonthly) + ' ＋ 額外收入 ' + f(v.extraMonthly),
      f(v.annualTotal) + '／年'
    ];
    card(margin, y, inner, 158, '#eaf0ff');
    let lineY = y + 26;
    lines.forEach((line, i) => {
      lineY += text(line, margin + 16, lineY, inner - 32, i === 1 ? 30 : 17,
        i === 1 ? 700 : 550, '#294990');
    });
    y = Math.max(y + 170, lineY + 5);
  }
  y += 22;
  text('資產及年金可支持情況', margin, y, inner, 22, 700, '#233556');
  y += 16;
  const half = (inner - gap) / 2;
  const compareLines = comparison.map(([label, value, detail]) => [
    wrap(label, half - 28, 19, 650), wrap(value, half - 28, 25, 700),
    detail ? wrap(detail, half - 28, 15, 500) : []
  ]);
  const compareHeight = Math.max(...compareLines.map(([a,b,c]) => 40 + a.length * 25 + b.length * 31 + c.length * 21));
  comparison.forEach(([label,value,detail], i) => {
    const x = margin + i * (half + gap);
    card(x, y, half, compareHeight, '#e0f2eb');
    const used = text(label, x + 14, y + 27, half - 28, 19, 650, '#205b49');
    const amountHeight = text(value, x + 14, y + 35 + used, half - 28, 25, 700, '#205b49');
    if (detail) text(detail, x + 14, y + 43 + used + amountHeight, half - 28, 15, 500, '#205b49');
  });
  y += compareHeight + 22;
  const noteHeight = text('資產試算不計銀行利息及額外收入，長生津須視乎資格及審批。', margin, y, inner, 16, 400, '#536581');
  y += noteHeight + 16;
  text('累積年金領取效果', margin, y, inner, 22, 700, '#233556');
  y += 14;
  const pointWidth = (inner - gap * 3) / 4;
  const pointCards = points.map(point => ({
    label: point.age + '歲 · 第' + point.year + '年',
    amount: formatSummaryHkd(point.total)
  }));
  const pointHeight = Math.max(86, ...pointCards.map(point =>
    20 + wrap(point.label, pointWidth - 20, 15, 600).length * 21 +
    wrap(point.amount, pointWidth - 20, 19, 700).length * 25));
  pointCards.forEach((point, i) => {
    const x = margin + i * (pointWidth + gap);
    card(x, y, pointWidth, pointHeight, '#fff1d7');
    const used = text(point.label, x + 10, y + 22, pointWidth - 20, 15, 600, '#704611');
    text(point.amount, x + 10, y + 28 + used, pointWidth - 20, 19, 700, '#704611');
  });
  y += pointHeight + 28;
  if (benefits.length && !benefitImages.length) {
    text('希望擁有的退休生活', margin, y, inner, 22, 700, '#233556');
    y += 18;
    const used = text(benefits.join('　·　'), margin, y + 18, inner, 19, 600, '#294990');
    y += used + 26;
  }
  text('規劃資料', margin, y, inner, 22, 700, '#233556');
  y += 16;
  for (let i = 0; i < rows.length; i += 2) {
    let h = 0;
    rows.slice(i, i + 2).forEach(([label,value], j) => {
      const x = margin + j * (half + gap);
      const used = text(label, x, y + 20, half - 12, 16, 600, '#536581');
      const valueHeight = text(value, x, y + 26 + used, half - 12, 20, 650, '#233556');
      h = Math.max(h, 26 + used + valueHeight);
    });
    y += h + 12;
  }
  const height = Math.ceil(y + margin);
  canvas.width = width * 2; canvas.height = height * 2;
  ctx.scale(2, 2);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, width, height);
  blocks.forEach(draw => draw(ctx));
  return new Promise((resolve, reject) => canvas.toBlob(
    blob => blob ? resolve(blob) : reject(new Error('PNG unavailable')), 'image/png'));
}
