// Isometric drawings for the power-flow picture. Colors come from the theme.
const iso = (x, y, z = 0) => [(x - y) * 0.866, (x + y) * 0.5 - z];
const pts = a => a.map(p => iso(...p).map(v => v.toFixed(1)).join()).join(' ');
const poly = (a, fill, more = '') => `<polygon points="${pts(a)}" fill="${fill}" ${more}/>`;
const EDGE = 'stroke="var(--edge)" stroke-width="1.1" stroke-linejoin="round"';
function box(x, y, z, w, d, h, [top, left, right] = ['var(--f1)', 'var(--f2)', 'var(--f3)']) {
  return poly([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]], left, EDGE) + poly([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]], right, EDGE) + poly([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]], top, EDGE);
}
const pad = r => poly([[-r, -r], [r, -r], [r, r], [-r, r]], 'var(--pad)');
export const ART = {
  solar() {
    const P = (u, v) => [-46 + 92 * u, -30 + 60 * v, 40 - 30 * v]; let g = '';
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const e = .012, a = i / 4 + e, b = (i + 1) / 4 - e, c = j / 3 + e * 1.6, d = (j + 1) / 3 - e * 1.6; g += poly([P(a, c), P(b, c), P(b, d), P(a, d)], 'var(--cell)', 'class="cell"'); }
    return pad(44) + `<path d="M${iso(-34, 22, 14)} L${iso(-34, 22, 0)} M${iso(34, 22, 14)} L${iso(34, 22, 0)} M${iso(34, -24, 36)} L${iso(34, -24, 0)}" stroke="var(--edge)" stroke-width="3.5" stroke-linecap="round"/>` + poly([P(0, 0), P(1, 0), P(1, 1), P(0, 1)], 'var(--frame)', EDGE) + g;
  },
  home() {
    const w = 36, d = 30, h = 36, r = 62, win = (y, z) => poly([[w, y, z], [w, y + 13, z], [w, y + 13, z + 14], [w, y, z + 14]], 'var(--pane)', 'class="pane"'), winL = (x, z) => poly([[x, d, z], [x + 13, d, z], [x + 13, d, z + 14], [x, d, z + 14]], 'var(--pane)', 'class="pane"');
    return pad(50) + poly([[-w, d, 0], [w, d, 0], [w, d, h], [-w, d, h]], 'var(--f2)', EDGE) + poly([[w, -d, 0], [w, d, 0], [w, d, h], [w, 0, r], [w, -d, h]], 'var(--f3)', EDGE)
      + poly([[-w - 5, d + 6, h - 5], [w + 5, d + 6, h - 5], [w + 5, 0, r + 1], [-w - 5, 0, r + 1]], 'var(--roof)', EDGE) + winL(-27, 12) + winL(14, 12) + poly([[-6, d, 0], [7, d, 0], [7, d, 25], [-6, d, 25]], 'var(--door)', EDGE) + win(-20, 13) + win(6, 13);
  },
  battery() {
    let b = ''; for (let i = 0; i < 6; i++) b += poly([[-13, 17, 13 + i * 10], [13, 17, 13 + i * 10], [13, 17, 20 + i * 10], [-13, 17, 20 + i * 10]], 'var(--track)', `class="lvl" data-l="${i}"`);
    return pad(38) + box(-20, -17, 0, 40, 34, 5, ['var(--edge)', 'var(--edge)', 'var(--edge)']) + box(-20, -17, 5, 40, 34, 76) + b;
  },
  grid() {
    const s = 'fill="none" stroke="var(--tower)" stroke-linecap="round" stroke-linejoin="round"';
    return pad(38) + `<path ${s} stroke-width="3" d="M-19 4 L-5 -92 M19 4 L5 -92 M-5 -92 H5"/><path ${s} stroke-width="1.8" d="M-17-10 H17 M-14-32 H14 M-11-52 H11 M-17-10 L14-32 M17-10 L-14-32 M-14-32 L11-52 M14-32 L-11-52 M-11-52 L7-74 M11-52 L-7-74"/><path ${s} stroke-width="2.6" d="M-34 -58 H34 M-28 -78 H28 M-34-58 L-9-66 M34-58 L9-66 M-28-78 L-6-86 M28-78 L6-86 M-32-58v7 M32-58v7 M-26-78v7 M26-78v7"/>`;
  },
};
