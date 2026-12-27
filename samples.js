/* 見本の絵。0〜100 の座標で描き、呼び出し側が紙の大きさに合わせる */
(function (root) {
const MO = root.MO = root.MO || {};
const P = (c, d, f, s, w) => { const p = new Path2D(d); if (f) { c.fillStyle = f; c.fill(p); } if (s) { c.strokeStyle = s; c.lineWidth = w || 1; c.lineCap = c.lineJoin = 'round'; c.stroke(p); } return p; };

function goldfish(c) {
  // 水の輪
  for (const [x, y, r, col] of [[25, 22, 20, '#2b86c5'], [75, 114, 22, '#1d5f9e']]) for (let i = 0; i < 2; i++) { c.strokeStyle = col; c.lineWidth = 1.8 - i * .5; c.lineCap = 'round'; c.beginPath(); c.ellipse(x, y, r * (.45 + i * .55), r * (.2 + i * .26), 0, .5 + i * 1.1, 5.9 + i * 1.1); c.stroke(); }
  c.globalAlpha = 1;
  // 水草
  P(c, 'M10 141C4 122 19 113 11 95C24 110 15 124 17 141Z', '#1f8a5b'); P(c, 'M20 141C19 128 32 120 28 106C39 119 27 130 28 141Z', '#35a86b'); P(c, 'M2 141C0 131 6 126 3 118C12 127 8 134 9 141Z', '#146b4a');
  c.save(); c.translate(45, 68); c.rotate(-.62); c.scale(.92, .92);
  // 尾びれ
  const g = c.createLinearGradient(8, 0, 58, 0); g.addColorStop(0, '#e2341d'); g.addColorStop(1, '#ff9d7a');
  P(c, 'M13 -3C24 -14 37 -31 60 -33C52 -23 53 -16 46 -9C40 -4 26 -1 14 1Z', g); P(c, 'M13 2C28 1 46 1 62 16C51 15 46 20 38 18C28 16 20 9 13 5Z', g); P(c, 'M12 3C20 11 27 22 26 40C20 32 13 31 10 23C8 16 9 9 10 4Z', g);
  P(c, 'M17 -4C29 -13 40 -23 53 -29M18 -2C30 -8 38 -11 47 -14M18 3C32 5 42 9 53 14M17 5C27 10 33 13 40 16M13 7C18 15 21 23 23 32', null, '#b71f12', .8);
  // 体
  const b = c.createLinearGradient(0, -14, 0, 14); b.addColorStop(0, '#d4230f'); b.addColorStop(.55, '#f0502a'); b.addColorStop(1, '#ffc49a');
  P(c, 'M-33 1C-29 -11 -13 -16 0 -13C9 -11 14 -6 17 0C13 7 6 12 -4 13C-17 14 -30 10 -33 1Z', b);
  P(c, 'M-12 -14.5C-4 -26 8 -25 13 -19C9 -16 8 -13 8 -9.6C2 -13.5 -5 -14.8 -12 -14.5Z', '#e2341d', '#b71f12', .7);
  P(c, 'M-10 12C-10 21 -4 27 3 28C2 21 3 16 1 12Z', '#ff8a5e'); P(c, 'M-15 4C-10 9 -3 9 1 5', null, '#b71f12', .9);
  P(c, 'M-8 -13C-2 -6 4 -7 9 -9C5 -12 0 -13.6 -8 -13Z', '#fff'); 
  P(c, 'M-19 -10C-15 -4 -15 5 -20 10', null, '#a81b0e', 1);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { c.strokeStyle = 'rgba(168,27,14,.55)'; c.lineWidth = .6; c.beginPath(); c.arc(-9 + i * 5.4 + (j % 2) * 2.6, -5 + j * 4.6, 2.5, -1.2, 1.2); c.stroke(); }
  c.fillStyle = '#fff'; c.beginPath(); c.arc(-25, -2.6, 3, 0, 7); c.fill(); c.fillStyle = '#17161a'; c.beginPath(); c.arc(-25.4, -2.6, 1.8, 0, 7); c.fill();
  c.restore();
  for (const [x, y, r] of [[12, 62, 3.4], [7, 51, 2.2], [15, 45, 1.5]]) { c.strokeStyle = '#2b86c5'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); }
}

function mountain(c) {
  c.fillStyle = '#e8412a'; c.beginPath(); c.arc(70, 34, 15, 0, 7); c.fill();
  P(c, 'M-2 98C18 88 32 58 43 45L48 47L53 44L58 48C70 66 84 88 102 98Z', '#2c4f86');
  P(c, 'M43 45L48 47L53 44L58 48C62 54 65 59 68 63L62 60L58 67L52 59L47 68L43 60L36 65L31 62C36 55 40 49 43 45Z', '#fff', '#2c4f86', .8);
  P(c, 'M-2 98C20 92 40 96 58 92C74 89 90 93 102 90V112H-2Z', '#1c6f63');
  for (let i = 0; i < 4; i++) { let d = `M-2 ${113 + i * 8}`; for (let x = -2; x < 102; x += 13) d += `q3.2 -6 6.5 0t6.5 0`; P(c, d, null, ['#2f7fc1', '#2468a8', '#1b528c', '#143f70'][i], 2.2); }
  P(c, 'M4 34C4 28 12 27 14 31C17 25 27 26 27 32C33 31 34 38 29 38H8C4 38 3 36 4 34Z', '#f2b39b', '#d97f63', .7);
  P(c, 'M66 14q4 -4 6 0q3 -4 6 -1M82 20q3 -3 5 0q3 -3 5 -1M52 22q3 -3 5 0q2 -3 5 -1', null, '#17161a', 1);
}

function flower(c) {
  P(c, 'M50 66C53 90 45 112 51 140', null, '#2e8b57', 3); P(c, 'M50 104C66 90 82 94 90 84C88 104 70 114 50 110Z', '#37a169', '#1f6e46', .8); P(c, 'M49 122C34 106 20 110 10 100C12 120 30 130 49 127Z', '#2e8b57', '#1f6e46', .8);
  c.save(); c.translate(50, 48);
  for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) { c.save(); c.rotate(i * Math.PI / 4 + r * .39); const k = r ? .72 : 1; c.scale(k, k); P(c, 'M0 0C-17 -14 -15 -38 0 -47C15 -38 17 -14 0 0Z', r ? '#ff7fae' : '#d92b73', '#9c1650', .8); P(c, 'M0 -8V-36M0 -14C-5 -20 -6 -26 -5 -31M0 -14C5 -20 6 -26 5 -31', null, r ? '#d92b73' : '#9c1650', .7); c.restore(); }
  c.fillStyle = '#f5b400'; c.beginPath(); c.arc(0, 0, 9, 0, 7); c.fill(); for (let i = 0; i < 12; i++) { c.fillStyle = '#a65a00'; c.beginPath(); c.arc(Math.cos(i * 2.4) * Math.sqrt(i) * 2.2, Math.sin(i * 2.4) * Math.sqrt(i) * 2.2, .9, 0, 7); c.fill(); }
  c.restore();
}
MO.samples = [
  { id: 'fish', name: '金魚', w: 100, h: 142, draw: goldfish },
  { id: 'mountain', name: '山と海', w: 100, h: 142, draw: mountain },
  { id: 'flower', name: '花', w: 100, h: 142, draw: flower }
];
})(window);
