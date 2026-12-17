/*!
 * <macsys-cell> — interactive, animated cell diagram showing which MACSYS researchers
 * work on which part of the cell. Plain JavaScript web component, no dependencies.
 *
 * Needs window.MACSYS_CELL_DATA (from macsys-cell-data.js) loaded before this file.
 *
 * Attributes (all optional):
 *   cell="eukaryote" | "bacteria"          which cell is shown large first (default eukaryote)
 *   profile-url-template="/people/{id}/"   link pattern for researcher profiles;
 *                                          {id} is replaced by the person's id (slug)
 *   photo-url-template="/photos/{id}.jpg"  where researcher photos live, same {id};
 *                                          anyone without a photo there keeps their initials
 *
 * Event: "macsys-person-select" (bubbles, cancelable) fires when a researcher is
 * clicked, with event.detail.person. Call event.preventDefault() to stop navigation.
 *
 * Visual style: flat washes under a single dark ink line, a crowded cytoplasm and
 * colour by material (lipid blue, protein teal, nucleic coral, model lime), after
 * David Goodsell's cell cross-sections.
 */
(() => {
  "use strict";
  if (customElements.get("macsys-cell")) return;

  /* ------------------------------------------------------------------ palette */

  const INK = {
    line: "#17405A",
    mem: "#1E87DE", mem2: "#7FBDEB", mem3: "#B9DCF6", cyt: "#E6F2FC",   // lipids
    prot: "#267591", prot2: "#8FBAC9", prot3: "#CFE3EA",                // proteins
    nuc: "#E2725B", nuc2: "#F4C3B6", nuc3: "#FBE9E3",                   // DNA / RNA
    lime: "#C7C700", lime2: "#F1F1B8", limeD: "#8A8A00",                // the model overlay
  };

  /* ------------------------------------------------------------------ content */

  const A = {
    gene: "Gene regulation & regulatory networks",
    tx: "Transcription",
    rna: "RNA processing & post-transcriptional regulation",
    tl: "Translation & post-translational regulation",
    mem: "Membranes, lipids & cell envelope",
    transport: "Transport, nutrient uptake & secretion",
    ccm: "Central carbon metabolism",
    metreg: "Metabolic regulation & homeostasis",
    secmet: "Secondary metabolism",
    signal: "Cell signaling",
    stress: "Stress responses & environmental adaptation",
    genvar: "Genetic variation & evolutionary dynamics",
    spatial: "Spatial organisation within the cell",
    cyto: "Structural proteins & cytoskeleton",
    cycle: "Cell cycle & division",
    comm: "Cell-to-cell communication & multicellular behaviour",
    omics: "Multiomics integration",
    synbio: "Synthetic biology & biotechnology applications",
  };

  const CELLS = {
    bacteria: {
      label: "Bacterial cell",
      parts: [
        { id: "envelope", label: "Cell envelope", short: "Envelope", areas: [A.mem] },
        { id: "transport", label: "Porins & transporters", short: "Porins", areas: [A.transport] },
        { id: "signaling", label: "Sensors & signalling", short: "Sensor", areas: [A.signal] },
        { id: "nucleoid", label: "Nucleoid (DNA)", short: "Nucleoid (DNA)", areas: [A.gene, A.tx, A.genvar] },
        { id: "ribosomes", label: "Ribosomes & RNA", short: "Ribosomes", areas: [A.rna, A.tl] },
        { id: "metabolism", label: "Cytoplasm & metabolism", short: "Metabolism", areas: [A.ccm, A.metreg, A.secmet] },
        { id: "cytoskeleton", label: "Structural proteins & organisation", short: "Structural proteins", areas: [A.cyto, A.spatial] },
        { id: "division", label: "Division ring", short: "Division ring", areas: [A.cycle] },
        { id: "communication", label: "Flagellum & signalling molecules", short: "Flagellum", areas: [A.comm] },
      ],
    },
    eukaryote: {
      label: "Eukaryotic cell",
      parts: [
        { id: "membrane", label: "Plasma membrane", short: "Membrane", areas: [A.mem] },
        { id: "transport", label: "Transport & secretion", short: "Golgi", areas: [A.transport] },
        { id: "signaling", label: "Receptors & signalling", short: "Receptor", areas: [A.signal] },
        { id: "nucleus", label: "Nucleus", short: "Nucleus", areas: [A.gene, A.tx, A.rna, A.genvar] },
        { id: "er", label: "Ribosomes & ER", short: "ER & ribosomes", areas: [A.tl] },
        { id: "metabolism", label: "Metabolism", short: "Metabolism", areas: [A.ccm, A.metreg, A.secmet] },
        { id: "cytoskeleton", label: "Structural proteins & organisation", short: "Structural proteins", areas: [A.cyto, A.spatial] },
        { id: "division", label: "Centrosome & cell cycle", short: "Centrosome", areas: [A.cycle] },
        { id: "communication", label: "Cell-to-cell communication", short: "Cell signals", areas: [A.comm] },
      ],
    },
  };

  // Cross-cutting topics, drawn as motifs in both cells.
  const XCUT = [
    { id: "synbio", label: "Synthetic biology", short: "Synthetic biology", areas: [A.synbio], xcut: true },
    { id: "omics", label: "Multiomics integration", short: "Multiomics", areas: [A.omics], xcut: true },
    { id: "stress", label: "Stress & adaptation", short: "Stress response", areas: [A.stress], xcut: true },
    { id: "methods", label: "Modelling & methods", short: "Modelling & methods", methods: true, xcut: true },
  ];

  // Survey method options; anything else people typed is grouped as "Other approaches".
  const METHODS = [
    "Mechanistic & dynamical modelling",
    "Computational statistics, Bayesian inference & uncertainty quantification",
    "Bioinformatics, statistical genomics & multiomics",
    "Optimisation, model validation & experimental design",
    "Numerical methods, simulation & high-performance computing",
    "Machine learning, AI & data mining",
    "Spatial, agent-based & multiscale modelling",
    "Software engineering & reproducible workflows",
    "Automated/algorithmic model construction",
    "Chemical reaction network theory",
    "Knowledge representation, text mining & databases",
  ];

  // Short names for the tabs inside a part's card.
  const TAB = {
    [A.gene]: "Gene regulation", [A.tx]: "Transcription", [A.rna]: "RNA processing", [A.tl]: "Translation",
    [A.genvar]: "Genetic variation", [A.ccm]: "Carbon metabolism", [A.metreg]: "Metabolic regulation", [A.secmet]: "Secondary metabolism",
    [A.cyto]: "Structural proteins", [A.spatial]: "Spatial organisation",
    "Mechanistic & dynamical modelling": "Mechanistic models",
    "Computational statistics, Bayesian inference & uncertainty quantification": "Bayesian & statistics",
    "Bioinformatics, statistical genomics & multiomics": "Bioinformatics",
    "Optimisation, model validation & experimental design": "Optimisation & design",
    "Numerical methods, simulation & high-performance computing": "Simulation & HPC",
    "Machine learning, AI & data mining": "Machine learning",
    "Spatial, agent-based & multiscale modelling": "Multiscale models",
    "Software engineering & reproducible workflows": "Software",
    "Automated/algorithmic model construction": "Automated modelling",
    "Chemical reaction network theory": "Reaction networks",
    "Knowledge representation, text mining & databases": "Text mining",
    "Other approaches": "Other",
  };

  const NODE_COLORS = { Melbourne: "#1E87DE", Monash: "#267591", UNSW: "#D0604A", QUT: "#17405A", ANU: "#7A7A00", UQ: "#4F8FBF" };

  /* ------------------------------------------------------------------ drawing helpers */

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const f = (n) => Math.round(n * 10) / 10;
  const TAU = Math.PI * 2;
  const surname = (n) => n.trim().split(/\s+/).pop().toLowerCase();
  const initials = (n) => { const w = n.trim().split(/\s+/); return ((w[0]?.[0] || "") + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase(); };

  function rng(seed) { // deterministic so the drawing is identical on every load
    return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const poly = (pts, close = true) => "M" + pts.map((p) => f(p[0]) + "," + f(p[1])).join("L") + (close ? "Z" : "");

  // Catmull-Rom splines through points, as cubic Béziers.
  function smooth(p, closed = true) {
    const n = p.length, at = (i) => (closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
    let d = `M${f(p[0][0])},${f(p[0][1])}`;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)},${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)},${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])},${f(p2[1])}`;
    }
    return d + (closed ? "Z" : "");
  }

  // A hand-drawn closed loop: an ellipse with seeded low-frequency wobble, optional bend.
  function loop(cx, cy, rx, ry, seed, { n = 32, amt = 0.03, rot = 0, bend = 0 } = {}) {
    const r = rng(seed), a1 = r() * TAU, a2 = r() * TAU, k1 = 2 + Math.floor(r() * 2), k2 = 4 + Math.floor(r() * 3);
    const c = Math.cos(rot), s = Math.sin(rot);
    return Array.from({ length: n }, (_, i) => {
      const t = (i / n) * TAU, m = 1 + amt * (Math.sin(k1 * t + a1) + 0.6 * Math.sin(k2 * t + a2));
      const x = rx * m * Math.cos(t), y = ry * m * Math.sin(t) + bend * (x / rx) ** 2 * ry;
      return [cx + x * c - y * s, cy + x * s + y * c];
    });
  }

  // Wandering line (DNA, chromatin, misfolded protein): a random walk kept inside a region.
  function walk(x, y, steps, len, seed, inside, { turn = 0.8, loops = 0 } = {}) {
    const r = rng(seed), pts = [[x, y]];
    let h = r() * TAU;
    const loopAt = new Set(Array.from({ length: loops }, () => Math.floor(r() * steps)));
    for (let i = 0; i < steps; i++) {
      if (loopAt.has(i)) { for (let k = 0; k < 9; k++) { h += TAU / 9; x += Math.cos(h) * len * 0.6; y += Math.sin(h) * len * 0.6; pts.push([x, y]); } }
      h += (r() - 0.5) * turn;
      let nx = x + Math.cos(h) * len, ny = y + Math.sin(h) * len;
      if (!inside(nx, ny)) { h += Math.PI * (0.5 + r() * 0.5); nx = x + Math.cos(h) * len; ny = y + Math.sin(h) * len; if (!inside(nx, ny)) continue; }
      x = nx; y = ny; pts.push([x, y]);
    }
    return pts.filter((_, i) => i % 2 === 0);
  }

  // Spread points evenly (best-candidate sampling): the crowded-cytoplasm look.
  function scatter(seed, n, box, ok) {
    const r = rng(seed), pts = [];
    for (let i = 0; i < n; i++) {
      let best = null, bd = -1;
      for (let k = 0; k < 10; k++) {
        const x = box[0] + r() * (box[2] - box[0]), y = box[1] + r() * (box[3] - box[1]);
        if (!ok(x, y)) continue;
        let dm = 1e9;
        for (const p of pts) { const d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < dm) dm = d; }
        if (dm > bd) { bd = dm; best = [x, y]; }
      }
      if (best) pts.push(best);
    }
    return pts;
  }

  const LINE = `stroke="${INK.line}" stroke-linecap="round" stroke-linejoin="round"`;
  const BROKEN = `stroke-dasharray="180 5 90 3 260 7"`;
  // A flat wash printed slightly off-register under a dark contour.
  const inked = (d, wash, w = 1.5, off = 2) =>
    `<path class="wash" d="${d}" fill="${wash}" transform="translate(${off},${f(off * 0.8)})"/><path class="ln" d="${d}" fill="none" ${LINE} stroke-width="${w}" ${BROKEN}/>`;
  // An outlined stroke: a coloured line with an ink edge (receptors, channels, filaments).
  const tube = (d, color, w = 4) => `<path d="${d}" fill="none" ${LINE} stroke-width="${w + 1.8}"/><path class="wash" d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  // Shade the lower-right of a shape with hatching (instead of gradients).
  const hatchShade = (d, id, dx = 5, dy = 5) =>
    `<mask id="${id}"><path d="${d}" fill="#fff"/><path d="${d}" fill="#000" transform="translate(${-dx},${-dy})"/></mask><path d="${d}" fill="url(#hatch)" mask="url(#${id})" pointer-events="none"/>`;

  // Slow floating: separate x and y drifts with unrelated periods, so the path never visibly loops.
  function drift(inner, seed, amp = 3) {
    const r = rng(seed * 7 + 3);
    return `<g class="dx" style="--d:${f(18 + r() * 9)}s;--a:${f(amp)}px;animation-delay:-${f(r() * 24)}s"><g class="dy" style="--d:${f(20 + r() * 9)}s;--a:${f(amp * 0.8)}px;animation-delay:-${f(r() * 24)}s">${inner}</g></g>`;
  }

  // Membranes undulate slowly: the path morphs through one full cycle of a small travelling wave.
  const WAVE = Array.from({ length: 9 }, (_, i) => (i / 8) * TAU);
  const wavy = (mk, attrs, dur = 26) => `<path d="${mk(0)}" ${attrs}><animate attributeName="d" dur="${dur}s" repeatCount="indefinite" values="${WAVE.map(mk).join(";")}"/></path>`;

  // Clickable part. Only the first group of a part is keyboard-focusable and carries the label.
  function part(id, art, { focus = true, aria = "", label = "" } = {}) {
    return `<g class="part" data-part="${id}"${focus ? ` tabindex="0" role="button" aria-label="${esc(aria)}"` : ""}><g class="art">${art}</g>${label}</g>`;
  }

  // Printed label with a thin leader line ending in a dot on the part.
  function label(text, [ax, ay], [lx, ly], anchor = "middle") {
    let ex = lx, ey = ly > ay ? ly - 17 : ly + 6;
    if (anchor === "end") { ex = lx + 5; ey = ly - 6; }
    if (anchor === "start") { ex = lx - 5; ey = ly - 6; }
    return `<g class="lbl"><path d="M${f(ax)},${f(ay)}L${f(ex)},${f(ey)}" fill="none" stroke="${INK.line}" stroke-width=".8"/><circle cx="${f(ax)}" cy="${f(ay)}" r="2.2" fill="${INK.line}"/><text x="${lx}" y="${ly}" text-anchor="${anchor}">${esc(text)}</text></g>`;
  }

  function defs() {
    const blobs = [0, 1, 2, 3].map((i) => `<path id="m${i}" d="${smooth(loop(0, 0, 3.2, 2.5, 40 + i, { n: 8, amt: 0.16 }))}"/>`).join("");
    return `<defs>
      <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="${INK.line}" stroke-width=".7" opacity=".35"/></pattern>
      <pattern id="pg" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><path d="M0,3.5H7M3.5,0V7" stroke="${INK.mem}" stroke-width=".6" opacity=".45"/></pattern>
      ${blobs}</defs>`;
  }

  // Crowded background of small proteins, in three slow-drifting layers.
  function crowd(pts, seed) {
    const r = rng(seed), layers = ["", "", ""];
    pts.forEach(([x, y], i) => {
      const s = f(0.7 + r() * 0.9);
      layers[i % 3] += `<use href="#m${i % 4}" transform="translate(${f(x)},${f(y)}) rotate(${Math.floor(r() * 360)}) scale(${s})" fill="${r() < 0.6 ? INK.prot3 : INK.mem3}"/>`;
    });
    return `<g class="crowd" pointer-events="none"><g opacity=".75">${layers.map((l, k) => `<g class="dx" style="--d:${[31, 37, 43][k]}s;--a:3px;animation-delay:-${k * 9}s"><g class="dy" style="--d:${[41, 29, 35][k]}s;--a:2px">${l}</g></g>`).join("")}</g></g>`;
  }

  const RIB = [smooth(loop(0, -1.6, 6.4, 4.8, 11, { n: 10, amt: 0.08 })), smooth(loop(1, 4.2, 4.5, 2.9, 12, { n: 9, amt: 0.1 }))];
  const ribosome = (x, y, rot, s = 1) =>
    `<g transform="translate(${f(x)},${f(y)}) rotate(${f(rot)}) scale(${s})"><path d="${RIB[0]}" fill="${INK.prot2}" ${LINE} stroke-width="${f(0.8 / s)}"/><path d="${RIB[1]}" fill="${INK.prot3}" ${LINE} stroke-width="${f(0.8 / s)}"/></g>`;

  // A polysome: several ribosomes reading one mRNA strand.
  function polysome(x, y, angDeg, len, count, seed) {
    const r = rng(seed), a = (angDeg * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a);
    const pts = Array.from({ length: 6 }, (_, i) => { const w = (r() - 0.5) * 14; return [x + ux * len * (i / 5 - 0.5) - uy * w, y + uy * len * (i / 5 - 0.5) + ux * w]; });
    let ribs = "";
    for (let k = 0; k < count; k++) {
      const t = ((k + 0.5) / count) * 5, i = Math.min(4, Math.floor(t)), u = t - i;
      const px = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u, py = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u;
      ribs += ribosome(px - uy * 4, py + ux * 4, angDeg + 90 + (r() - 0.5) * 50, 0.9 + r() * 0.2);
    }
    return `<path d="${smooth(pts, false)}" fill="none" stroke="${INK.nuc}" stroke-width="1.3" stroke-linecap="round"/>${ribs}`;
  }

  // Synthetic biology: a plasmid with gene arrows and a promoter.
  function plasmid(x, y, R, seed) {
    const r = rng(seed);
    const ring = smooth(loop(x, y, R, R * 0.96, seed, { n: 20, amt: 0.02 }));
    const inner = smooth(loop(x, y, R - 3.4, R * 0.96 - 3.4, seed, { n: 20, amt: 0.02 }));
    const arc = (a0, a1, col) => {
      const p = []; for (let a = a0; a <= a1; a += 0.08) p.push([x + (R - 1.7) * Math.cos(a), y + (R - 1.7) * Math.sin(a)]);
      const [ex, ey] = [x + (R - 1.7) * Math.cos(a1 + 0.22), y + (R - 1.7) * Math.sin(a1 + 0.22)];
      const nx = Math.cos(a1), ny = Math.sin(a1);
      return `<path d="${poly(p, false)}" fill="none" stroke="${INK.line}" stroke-width="7.6" stroke-linecap="butt"/><path d="${poly(p, false)}" fill="none" stroke="${col}" stroke-width="5.8" stroke-linecap="butt"/>
        <path d="M${f(p[p.length - 1][0] + nx * 5.5)},${f(p[p.length - 1][1] + ny * 5.5)}L${f(ex)},${f(ey)}L${f(p[p.length - 1][0] - nx * 5.5)},${f(p[p.length - 1][1] - ny * 5.5)}Z" fill="${col}" ${LINE} stroke-width=".9"/>`;
    };
    const o = r() * TAU, pa = o - 0.35, px = x + R * Math.cos(pa), py = y + R * Math.sin(pa);
    return `<path d="${ring}" fill="none" stroke="${INK.nuc}" stroke-width="1.6"/><path d="${inner}" fill="none" stroke="${INK.nuc}" stroke-width="1"/>
      ${arc(o, o + 1.5, INK.prot2)}${arc(o + 2.0, o + 3.3, INK.nuc2)}${arc(o + 3.8, o + 5.3, INK.mem2)}
      <path d="M${f(px)},${f(py)}l${f(Math.cos(pa) * 8)},${f(Math.sin(pa) * 8)}l${f(-Math.sin(pa) * 7)},${f(Math.cos(pa) * 7)}" fill="none" ${LINE} stroke-width="1.1"/>`;
  }

  // Stress: a chaperone barrel with misfolded protein squiggles.
  function stress(x, y, seed) {
    const r = rng(seed);
    let s = `<rect x="${x - 9}" y="${y - 11}" width="18" height="10" rx="4" fill="${INK.prot2}" ${LINE} stroke-width="1.1"/><rect x="${x - 9}" y="${y + 1}" width="18" height="10" rx="4" fill="${INK.prot2}" ${LINE} stroke-width="1.1"/>
      <path d="M${x - 7},${y - 13}Q${x},${y - 20} ${x + 7},${y - 13}Z" fill="${INK.nuc2}" ${LINE} stroke-width="1"/>`;
    for (let k = 0; k < 3; k++) {
      const sx = x + 16 + k * 7 - (k === 2 ? 34 : 0), sy = y - 8 + k * 9;
      s += `<path d="${smooth(walk(sx, sy, 16, 2.4, seed + k, (a, b) => Math.hypot(a - sx, b - sy) < 6, { turn: 2.2 }), false)}" fill="none" stroke="${INK.nuc}" stroke-width="1.2"/>`;
    }
    for (let k = 0; k < 3; k++) { const a = -2.2 + k * 0.5 + r() * 0.2; s += `<path d="M${f(x + Math.cos(a) * 22)},${f(y + Math.sin(a) * 22)}l${f(Math.cos(a) * 6)},${f(Math.sin(a) * 6)}" ${LINE} stroke-width=".9"/>`; }
    return s;
  }

  // Metabolism: a ring of enzymes passing metabolites round a cycle.
  function enzymeRing(mcx, mcy) {
    let enz = "";
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + 0.3, r = rng(90 + i); enz += inked(smooth(loop(mcx + 33 * Math.cos(a), mcy + 33 * Math.sin(a), 8 + r() * 3, 7 + r() * 2, 90 + i, { n: 12, amt: 0.08 })), i % 2 ? INK.prot3 : INK.prot2, 1, 1.2); }
    const cyc = []; for (let a = 0.5; a < TAU - 0.4; a += 0.2) cyc.push([mcx + 17 * Math.cos(a), mcy + 17 * Math.sin(a)]);
    const tip = `${f(mcx + 17 * Math.cos(TAU - 0.4))},${f(mcy + 17 * Math.sin(TAU - 0.4))}`;
    return drift(`<circle cx="${mcx}" cy="${mcy}" r="50" class="hit"/>${enz}<path d="${smooth(cyc, false)}" fill="none" ${LINE} stroke-width=".9"/><path d="M${tip}l-5,-4M${tip}l1,-6" ${LINE} stroke-width=".9"/>`, 9, 2);
  }

  // Multiomics: a small annotated heatmap.
  function heatmap(x, y, seed) {
    const r = rng(seed), tints = [INK.mem3, INK.prot2, INK.nuc2, INK.mem2, INK.prot3, INK.nuc3, INK.lime2];
    let s = "";
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) s += `<rect x="${x + i * 9}" y="${y + j * 9}" width="9" height="9" fill="${tints[Math.floor(r() * tints.length)]}"/>`;
    s += `<rect x="${x}" y="${y}" width="45" height="27" fill="none" ${LINE} stroke-width=".9"/>`;
    for (let i = 0; i <= 5; i++) s += `<path d="M${x + i * 9},${y + 27}v3" ${LINE} stroke-width=".7"/>`;
    return s;
  }

  // Modelling & methods: the lime "model overlay" of grid, phase-plane spiral and an equation.
  function overlay(x, y, w, h, eqY) {
    let g = "";
    for (let i = 0; i <= w; i += 12) g += `M${x + i},${y}v${h}`;
    for (let j = 0; j <= h; j += 12) g += `M${x},${y + j}h${w}`;
    const cx = x + w * 0.55, cy = y + h * 0.5, sp = [];
    for (let t = 0; t < 4.2 * Math.PI; t += 0.15) { const rr = 26 * Math.exp(-0.13 * t); sp.push([cx + rr * 1.25 * Math.cos(t), cy + rr * Math.sin(t)]); }
    return `<path d="${g}" stroke="${INK.limeD}" stroke-width=".5" opacity=".45"/>
      <path d="M${x},${y + h}h${w}M${x},${y + h}v${-h}" stroke="${INK.limeD}" stroke-width="1"/>
      <path d="${smooth(sp, false)}" fill="none" stroke="${INK.limeD}" stroke-width="1.2"/><circle cx="${f(cx)}" cy="${f(cy)}" r="1.8" fill="${INK.limeD}"/>
      <text class="eq" x="${x}" y="${eqY}">dx/dt = S·v(x, θ)</text>
      <rect x="${x - 4}" y="${y - 4}" width="${w + 8}" height="${eqY - y + 10}" class="hit"/>`;
  }

  // Signal molecules: small lime shapes clustered loosely.
  function signals(list, seed) {
    const r = rng(seed);
    return list.map(([x, y, s], i) => drift(`<path d="${smooth(loop(x, y, s, s * 0.85, seed + i, { n: 6, amt: 0.12, rot: r() * 3 }))}" fill="${INK.lime2}" ${LINE} stroke-width=".9"/><circle cx="${x}" cy="${y}" r="${s + 8}" class="hit"/>`, seed + i, 6)).join("");
  }

  /* -------------------------------------------------------------- bacterium */

  function drawBacterium(P) {
    const cy = 262, x0 = 112, x1 = 788, rL = 142, rR = 132, cLx = x0 + rL, cRx = x1 - rR, L1 = cRx - cLx;
    const bend = (x) => 5 * Math.sin((Math.PI * (x - x0)) / (x1 - x0));
    const pinch = (x) => 7 * Math.exp(-(((x - 455) / 28) ** 2));
    const rad = (x) => rL + ((rR - rL) * (x - cLx)) / L1 - pinch(x);
    const noise = (s, ph = 0) => 1.4 * Math.sin(TAU * 3 * s + 1.1) + 0.9 * Math.sin(TAU * 7 * s + 2.3) + 2.2 * Math.sin(TAU * 2 * s + ph);
    const N = 200, Lp = Math.PI * 137, total = 2 * L1 + 2 * Lp;
    // The rod outline, pushed inwards by `inset`: slightly fatter left pole, a gentle bend, a pinch at mid-cell.
    const rod = (inset, ph = 0) => Array.from({ length: N }, (_, i) => {
      const s = i / N; let d = s * total;
      if (d < L1) { const x = cLx + d; return [x, cy + bend(x) - (rad(x) - inset + noise(s, ph))]; }
      if ((d -= L1) < Lp) { const a = -Math.PI / 2 + (Math.PI * d) / Lp, r = rR - inset + noise(s, ph); return [cRx + r * Math.cos(a), cy + bend(cRx) + r * Math.sin(a)]; }
      if ((d -= Lp) < L1) { const x = cRx - d; return [x, cy + bend(x) + (rad(x) - inset + noise(s, ph))]; }
      d -= L1; const a = Math.PI / 2 + (Math.PI * d) / Lp, r = rL - inset + noise(s, ph); return [cLx + r * Math.cos(a), cy + bend(cLx) + r * Math.sin(a)];
    });
    const edge = (x, inset, top) => cy + bend(x) + (top ? -1 : 1) * (rad(x) - inset);
    const inside = (x, y, inset) => {
      if (x >= cLx && x <= cRx) return Math.abs(y - cy - bend(x)) < rad(x) - inset;
      const [px, r] = x < cLx ? [cLx, rL] : [cRx, rR];
      return Math.hypot(x - px, y - cy - bend(px)) < r - inset;
    };
    const band = (a, b) => (ph) => `${poly(rod(a, ph))} ${poly(rod(b, ph))}`, edgeLine = (inset) => (ph) => smooth(rod(inset, ph));
    const ticks = (a, b, ph) => { const A1 = rod(a, ph), B1 = rod(b, ph); return A1.map((p, i) => `M${f(p[0])},${f(p[1])}L${f(B1[i][0])},${f(B1[i][1])}`).join(""); };
    let s = defs();

    // ---- Communication: flagellum (tapering helix with basal body), pili, quorum-sensing signals
    const flag = (ph) => {
      const c = []; for (let x = 0; x <= 120; x += 4) c.push([786 + x, cy + bend(cRx) + 13 * Math.sin(x / 16 + ph) * Math.min(1, x / 30)]);
      const L = [], R = [];
      c.forEach(([x, y], i) => { const j = Math.min(i + 1, c.length - 1), k = Math.max(i - 1, 0), dx = c[j][0] - c[k][0], dy = c[j][1] - c[k][1], l = Math.hypot(dx, dy), w = 1.6 - (i / c.length) * 0.9; L.push([x - (dy / l) * w, y + (dx / l) * w]); R.unshift([x + (dy / l) * w, y - (dx / l) * w]); });
      return poly([...L, ...R]);
    };
    const fv = [0, 1.6, 3.2, 4.8, 6.28].map(flag);
    const morph = (vals, dur) => `<animate attributeName="d" dur="${dur}s" repeatCount="indefinite" values="${vals.join(";")}"/>`;
    const fy = cy + bend(cRx);
    const pili = [[300, 1, -14, 26], [520, 1, 10, 20], [640, 1, 22, 30], [380, 0, -10, 22], [700, 0, 18, 18], [200, 0, -25, 24]].map(([x, top, ang, len]) => {
      const y = edge(x, 0, top) + (top ? -1 : 1), a = ((top ? -90 : 90) + ang) * Math.PI / 180;
      return `M${x},${f(y)}q${f(Math.cos(a) * len * 0.5 + 3)},${f(Math.sin(a) * len * 0.5)} ${f(Math.cos(a) * len)},${f(Math.sin(a) * len)}`;
    }).join("");
    s += part("communication", `
      <path d="${fv[0]}" fill="${INK.prot}" stroke="${INK.line}" stroke-width=".6">${morph(fv, 9)}</path>
      <path d="${smooth(fv[0].slice(1, -1).split("L").slice(0, 31).map((p) => p.split(",").map(Number)), false)}" class="hit" stroke-width="22"/>
      <path d="${pili}" fill="none" stroke="${INK.prot}" stroke-width="1.1" stroke-linecap="round"/>
      ${[0, 1, 2].map((k) => `<rect x="${762 + k * 8}" y="${f(fy - 7 + k)}" width="6" height="${14 - 2 * k}" rx="2" fill="${INK.prot2}" ${LINE} stroke-width=".8"/>`).join("")}
      ${signals([[38, 300, 5], [70, 330, 7], [44, 352, 4], [92, 365, 6], [60, 392, 5], [112, 405, 4], [25, 334, 4], [84, 300, 4]], 61)}
    `, { aria: P.communication, label: label("Flagellum", [858, fy - 9], [912, 214], "end") });

    // ---- Cytoplasm (belongs to metabolism) and crowding
    s += part("metabolism", wavy((ph) => poly(rod(29, ph)), `class="wash" fill="${INK.cyt}" transform="translate(2,1.5)"`), { focus: false });
    const avoid = [[240, 250, 54], [615, 262, 92], [395, 320, 30], [270, 172, 28], [455, 262, 16]];
    s += crowd(scatter(5, 330, [130, 140, 780, 390], (x, y) => inside(x, y, 34) && !avoid.some(([ax, ay, ar]) => Math.hypot(x - ax, y - ay) < ar)), 6);

    // ---- Envelope: outer membrane, peptidoglycan in the periplasm, inner membrane
    s += part("envelope", `
      <g transform="translate(2,1.5)">${wavy(band(0, 9), `class="wash" fill-rule="evenodd" fill="${INK.mem2}"`)}${wavy(band(9, 20), `class="wash" fill-rule="evenodd" fill="${INK.mem3}"`)}${wavy(band(20, 29), `class="wash" fill-rule="evenodd" fill="${INK.mem2}"`)}</g>
      ${wavy(band(9, 20), `fill-rule="evenodd" fill="url(#pg)"`)}
      ${wavy((ph) => ticks(1.8, 7.2, ph) + ticks(21.8, 27.2, ph), `stroke="${INK.line}" stroke-width=".6" opacity=".4"`)}
      ${wavy(edgeLine(0), `class="ln" data-body fill="none" ${LINE} stroke-width="2.4" ${BROKEN}`)}${wavy(edgeLine(9), `class="ln" fill="none" ${LINE} stroke-width="1.2"`)}
      ${wavy(edgeLine(20), `class="ln" fill="none" ${LINE} stroke-width="1.2"`)}${wavy(edgeLine(29), `class="ln" fill="none" ${LINE} stroke-width="1.5" ${BROKEN}`)}
      <path class="hit" d="${band(-4, 31)(0)}" fill-rule="evenodd"/>
    `, { aria: P.envelope, label: label("Envelope", [722, 150], [862, 128]) });

    // ---- Division ring: overlapping FtsZ filaments at the pinch
    let ring = "";
    const ry0 = rad(455) - 31, rr = rng(71);
    for (let k = 0; k < 26; k++) {
      const a0 = rr() * TAU, len = 0.25 + rr() * 0.3, rx = 6 + rr() * 6, p = [];
      for (let a = a0; a <= a0 + len; a += 0.06) p.push([455 + rx * Math.cos(a), cy + bend(455) + ry0 * Math.sin(a)]);
      ring += `<path d="${poly(p, false)}" fill="none" stroke="${INK.prot}" stroke-width="${Math.cos(a0) > 0 ? 2.2 : 1.2}" opacity="${Math.cos(a0) > 0 ? 0.95 : 0.5}" stroke-linecap="round"/>`;
    }
    s += part("division", ring + `<ellipse cx="455" cy="${f(cy + bend(455))}" rx="12" ry="${f(ry0)}" class="hit" stroke-width="14"/>`,
      { aria: P.division, label: label("Division", [457, edge(455, 30, true)], [468, 92]) });

    // ---- Cytoskeleton: short helical MreB filaments under the inner membrane
    const mre = [[330, 1, 70], [560, 1, 60], [300, 0, 80], [500, 0, 55], [690, 0, 40]].map(([x, top, len], i) => {
      const r = rng(80 + i), p = [];
      for (let t = 0; t <= 1; t += 0.2) { const xx = x + len * t; p.push([xx, edge(xx, 36 + 6 * t + r() * 2, top)]); }
      return smooth(p, false);
    });
    s += part("cytoskeleton", mre.map((d) => `<path d="${d}" fill="none" stroke="${INK.prot}" stroke-width="1.3" stroke-linecap="round"/><path d="${d}" class="hit" stroke-width="12"/>`).join(""),
      { aria: P.cytoskeleton, label: label("Struct. proteins", [330, edge(330, 38, false)], [330, 448]) });

    // ---- Metabolism: a ring of enzymes passing metabolites round a cycle
    s += part("metabolism", enzymeRing(240, 250),
      { aria: P.metabolism, label: label("Metabolism", [204, 252], [100, 256], "end") });

    // ---- Nucleoid: one long chromosome wandering through a lobed region
    const inNuc = (x, y) => { const t = Math.atan2(y - 262, x - 615); return ((x - 615) / 78) ** 2 + ((y - 262) / 56) ** 2 < (1 + 0.12 * Math.sin(3 * t + 1)) ** 2; };
    const dna = walk(615, 262, 900, 3.2, 17, inNuc, { turn: 0.9, loops: 7 });
    s += part("nucleoid", drift(`<path class="wash" d="${smooth(loop(615, 262, 86, 64, 23, { n: 18, amt: 0.08 }))}" fill="${INK.nuc3}"/>
      <path d="${smooth(dna, false)}" fill="none" stroke="${INK.nuc}" stroke-width="1.3" stroke-linejoin="round"/>`, 13, 2),
      { aria: P.nucleoid, label: label("Nucleoid (DNA)", [622, 320], [620, 448]) });

    // ---- Ribosomes: clustered as polysomes on mRNA, plus a few singles
    const polys = [[575, 178, 8, 62, 6], [700, 332, -30, 46, 4], [330, 245, 75, 56, 5], [505, 305, -20, 52, 5], [372, 182, 5, 40, 4], [178, 325, 45, 44, 4], [530, 215, 80, 30, 3]];
    s += part("ribosomes", polys.map(([x, y, a, l, n], i) => drift(`<circle cx="${x}" cy="${y}" r="${l / 2 + 6}" class="hit"/>` + polysome(x, y, a, l, n, 30 + i), 30 + i, 3)).join("") +
      [[700, 205], [430, 345], [160, 280], [740, 280]].map(([x, y], i) => drift(ribosome(x, y, i * 70), 50 + i, 3)).join(""),
      { aria: P.ribosomes, label: label("Ribosomes", [700, 338], [764, 448]) });

    // ---- Porins (outer membrane) and transporters (inner membrane)
    const porin = (x) => { const y = edge(x, 4.5, true); return `<rect x="${x - 7}" y="${f(y - 9)}" width="14" height="18" rx="5" fill="${INK.prot2}" ${LINE} stroke-width="1.2"/><path d="M${x},${f(y - 6)}v12" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><rect x="${x - 13}" y="${f(y - 15)}" width="26" height="30" class="hit"/>`; };
    const transporter = (x) => { const y = edge(x, 24.5, false); return `<rect x="${x - 10}" y="${f(y - 10)}" width="10" height="20" rx="4" fill="${INK.prot2}" ${LINE} stroke-width="1.1"/><rect x="${x}" y="${f(y - 10)}" width="10" height="20" rx="4" fill="${INK.prot3}" ${LINE} stroke-width="1.1"/><rect x="${x - 15}" y="${f(y - 15)}" width="30" height="30" class="hit"/>`; };
    s += part("transport", porin(375) + porin(610) + transporter(420) + transporter(640), { aria: P.transport, label: label("Transporters", [375, edge(375, 0, true) - 10], [375, 92]) });

    // ---- Sensors: two-component systems spanning the inner membrane
    const sensor = (x) => {
      const yi = edge(x, 24.5, false);
      return tube(`M${x - 3},${f(yi - 16)}V${f(yi + 8)}M${x + 3},${f(yi - 16)}V${f(yi + 8)}`, INK.prot2, 2.6) +
        inked(smooth(loop(x, yi - 17, 9, 5.5, x, { n: 10, amt: 0.06 })), INK.prot3, 1, 1) +
        inked(smooth(loop(x - 6, yi + 13, 6, 5, x + 1, { n: 10, amt: 0.08 })), INK.prot2, 1, 1) + inked(smooth(loop(x + 6, yi + 13, 6, 5, x + 2, { n: 10, amt: 0.08 })), INK.prot2, 1, 1) +
        `<rect x="${x - 16}" y="${f(yi - 26)}" width="32" height="48" class="hit"/>`;
    };
    s += part("signaling", sensor(262) + sensor(545), { aria: P.signaling, label: label("Sensor", [262, edge(262, 0, false) + 2], [214, 448]) });

    // ---- Cross-cutting motifs
    const xa = Object.fromEntries(XCUT.map((x) => [x.id, P[x.id]]));
    s += part("synbio", drift(plasmid(395, 320, 20, 7) + `<circle cx="395" cy="320" r="28" class="hit"/>`, 7, 3), { aria: xa.synbio, label: label("Synthetic biology", [395, 342], [462, 448]) });
    s += part("stress", stress(270, 174, 5) + `<circle cx="270" cy="174" r="26" class="hit"/>`, { aria: xa.stress, label: label("Stress response", [262, 162], [262, 92]) });
    s += part("omics", heatmap(560, 72, 3) + `<path d="M582,104L577,170" class="lead" stroke="${INK.line}" stroke-width=".8" stroke-dasharray="2 3"/><rect x="552" y="66" width="140" height="40" class="hit"/>`,
      { aria: xa.omics, label: `<g class="lbl"><text x="614" y="92" text-anchor="start">Multiomics</text></g>` });
    s += part("methods", overlay(16, 96, 96, 54, 174), { aria: xa.methods, label: `<g class="lbl"><text x="16" y="86" text-anchor="start">Modelling &amp; methods</text></g>` });
    return s;
  }

  /* -------------------------------------------------------------- eukaryote */

  function drawEukaryote(P) {
    const cx = 450, cy = 262, rx = 330, ry = 225, N = 240;
    const bump = (t, c, w) => { const d = Math.atan2(Math.sin(t - c), Math.cos(t - c)); return Math.exp(-((d / w) ** 2)); };
    const m = (t, ph = 0) => 1 + 0.02 * Math.sin(3 * t + 0.7) + 0.014 * Math.sin(5 * t + 2.1) + 0.012 * Math.sin(16 * t) * (bump(t, -2.3, 0.35) + bump(t, 0.9, 0.3) + bump(t, 2.6, 0.3)) + 0.008 * Math.sin(4 * t + ph) + 0.004 * Math.sin(7 * t - 2 * ph);
    const pt = (t, inset = 0, ph = 0) => [cx + (rx * m(t, ph) - inset) * Math.cos(t), cy + (ry * m(t, ph) - inset) * Math.sin(t)];
    const ring = (inset, ph = 0) => Array.from({ length: N }, (_, i) => pt((i / N) * TAU, inset, ph));
    const at = (deg, inset = 4.5) => pt((deg * Math.PI) / 180, inset);
    const nrm = (deg) => { const t = (deg * Math.PI) / 180; return (Math.atan2(Math.sin(t) / ry, Math.cos(t) / rx) * 180) / Math.PI; };
    const insideCell = (x, y, inset) => ((x - cx) / (rx - inset)) ** 2 + ((y - cy) / (ry - inset)) ** 2 < 1;
    let s = defs();

    // ---- Communication: a junction in the membrane and secreted signals drifting toward a receptor
    const [jx, jy] = at(190), jn = nrm(190);
    s += part("communication",
      `<g transform="translate(${f(jx)},${f(jy)}) rotate(${f(jn + 90)})">${[-9, 0, 9].map((d) => tube(`M${d},-11V11`, INK.prot2, 5)).join("")}<rect x="-18" y="-18" width="36" height="36" class="hit"/></g>` +
      signals([[34, 300, 6], [62, 280, 4], [52, 332, 7], [88, 316, 5], [24, 360, 5], [74, 368, 4], [40, 262, 4], [104, 350, 4]], 41),
      { aria: P.communication, label: label("Cell-cell communication", [52, 342], [60, 410]) });

    // ---- Cytosol, crowding
    const avoidE = [[218, 284, 54], [410, 272, 118], [232, 190, 58], [250, 388, 58], [612, 402, 58], [690, 250, 62], [604, 130, 26], [318, 150, 30], [520, 444, 26]];
    s += wavy((ph) => poly(ring(9, ph)), `class="wash" fill="${INK.cyt}" transform="translate(2,1.5)" pointer-events="none"`);
    s += crowd(scatter(9, 380, [120, 40, 780, 490], (x, y) => insideCell(x, y, 24) && !avoidE.some(([ax, ay, ar]) => Math.hypot(x - ax, y - ay) < ar)), 10);

    // ---- Cytoskeleton: microtubules radiating from the centrosome, gently curved, a few branching
    const cs = [604, 130], mr = rng(33);
    const mts = [-100, -128, -150, -172, -20, 18, 48, 70, 112, 150, 200].map((deg, i) => {
      const [ex, ey] = at(deg, 22 + mr() * 14), mx = (cs[0] + ex) / 2 + (mr() - 0.5) * 60, my = (cs[1] + ey) / 2 + (mr() - 0.5) * 60;
      let d = `M${cs[0]},${cs[1]}Q${f(mx)},${f(my)} ${f(ex)},${f(ey)}`;
      if (i % 4 === 1) d += `M${f((cs[0] + 2 * mx + ex) / 4)},${f((cs[1] + 2 * my + ey) / 4)}q${f((mr() - 0.5) * 40)},${f((mr() - 0.5) * 40)} ${f((ex - cs[0]) * 0.3)},${f((ey - cs[1]) * 0.3 + 20)}`;
      return [d, 0.8 + mr() * 0.5];
    });
    s += part("cytoskeleton", mts.map(([d, w]) => `<path d="${d}" fill="none" stroke="${INK.prot}" stroke-width="${f(w)}" stroke-linecap="round" opacity=".85"/><path d="${d}" class="hit" stroke-width="10"/>`).join(""),
      { aria: P.cytoskeleton, label: label("Struct. proteins", [744, 186], [852, 196]) });

    // ---- Plasma membrane: a lipid band with bilayer ticks
    const tk = (ph) => { const A1 = ring(1.8, ph), B1 = ring(7.2, ph); return A1.map((p, i) => `M${f(p[0])},${f(p[1])}L${f(B1[i][0])},${f(B1[i][1])}`).join(""); };
    s += part("membrane", `${wavy((ph) => `${poly(ring(0, ph))} ${poly(ring(9, ph))}`, `class="wash" fill-rule="evenodd" fill="${INK.mem2}" transform="translate(2,1.5)"`)}
      ${wavy(tk, `stroke="${INK.line}" stroke-width=".6" opacity=".4"`)}
      ${wavy((ph) => smooth(ring(0, ph)), `class="ln" data-body fill="none" ${LINE} stroke-width="2.4" ${BROKEN}`)}${wavy((ph) => smooth(ring(9, ph)), `class="ln" fill="none" ${LINE} stroke-width="1.3"`)}
      <path class="hit" d="${poly(ring(-6))} ${poly(ring(14))}" fill-rule="evenodd"/>`,
      { aria: P.membrane, label: label("Membrane", at(-150, 0), [58, 118]) });

    // ---- Mitochondria: beans of different sizes with finger-like cristae
    const mito = (x, y, len, wid, rot, bend, seed) => {
      const r = rng(seed), rad = (rot * Math.PI) / 180;
      const out = smooth(loop(0, 0, len / 2, wid / 2, seed, { n: 26, amt: 0.04, bend }));
      const inn = smooth(loop(0, 0, len / 2 - 4, wid / 2 - 4, seed, { n: 26, amt: 0.04, bend }));
      let cr = "";
      for (let k = 0; k < 6; k++) {
        const xx = (-0.68 + k * 0.27) * (len / 2 - 4) + (r() - 0.5) * 3, top = k % 2 === 0, hw = wid / 2 - 4;
        const yEdge = (top ? -1 : 1) * hw * Math.sqrt(Math.max(0, 1 - (xx / (len / 2 - 4)) ** 2)) + bend * (xx / (len / 2)) ** 2 * (wid / 2);
        const depth = hw * (0.7 + r() * 0.7);
        cr += `M${f(xx)},${f(yEdge)}q${f((r() - 0.5) * 6)},${f((top ? 1 : -1) * depth * 0.6)} ${f((r() - 0.5) * 4)},${f((top ? 1 : -1) * depth)}`;
      }
      return `<g transform="translate(${x},${y}) rotate(${rot})">${drift(`${inked(out, INK.mem2, 1.5, 1.5)}<path d="${inn}" fill="${INK.prot3}" ${LINE} stroke-width="1"/>
        <path d="${cr}" fill="none" stroke="${INK.mem2}" stroke-width="3.6" stroke-linecap="round"/><path d="${cr}" fill="none" ${LINE} stroke-width=".9"/>
        ${hatchShade(out, "mh" + seed, 4, 5)}<path d="${out}" class="hit" stroke-width="8"/>`, seed, 3)}</g>`;
    };
    s += `<g class="deco" pointer-events="none">${mito(232, 190, 104, 44, 22, 0.25, 51) + mito(250, 388, 86, 40, -18, -0.3, 52) + mito(612, 402, 96, 38, 8, 0.18, 53)}</g>`; // decoration only
    s += part("metabolism", enzymeRing(218, 284), { aria: P.metabolism, label: label("Metabolism", [218, 330], [214, 510]) });

    // ---- ER: folded ribbons wrapping the nucleus, studded with ribosomes; free polysomes in the cytosol
    let er = "", stud = "";
    [0, 1].forEach((j) => {
      const c = [];
      for (let a = -76; a <= 80; a += 2) { const t = (a * Math.PI) / 180, R = 120 + j * 26 + 7 * Math.sin(a / 7 + j * 1.7) - (j === 0 ? 20 * Math.max(0, 1 - (a + 76) / 12) : 0); c.push([410 + R * Math.cos(t), 272 + R * Math.sin(t), t]); }
      const outer = c.map(([x, y, t]) => [x + 4.5 * Math.cos(t), y + 4.5 * Math.sin(t)]), inner = c.map(([x, y, t]) => [x - 4.5 * Math.cos(t), y - 4.5 * Math.sin(t)]).reverse();
      er += inked(smooth([...outer, ...inner]), INK.mem3, 1.2, 1.5);
      outer.forEach(([x, y], k) => { if (k % 4 === 2) stud += ribosome(x + 4 * Math.cos(c[k][2]), y + 4 * Math.sin(c[k][2]), (c[k][2] * 180) / Math.PI + 90, 0.55); });
    });
    const freeP = [[300, 240, 70, 40, 4], [312, 430, 10, 44, 4], [510, 96, -10, 46, 5], [700, 410, 40, 36, 3]];
    s += part("er", `<path d="${smooth(Array.from({ length: 79 }, (_, i) => { const a = (-76 + i * 2) * Math.PI / 180; return [410 + 133 * Math.cos(a), 272 + 133 * Math.sin(a)]; }), false)}" class="hit" stroke-width="64"/>` + er + stud +
      freeP.map(([x, y, a, l, n], i) => drift(`<circle cx="${x}" cy="${y}" r="${l / 2 + 6}" class="hit"/>` + polysome(x, y, a, l, n, 60 + i), 60 + i, 3)).join(""),
      { aria: P.er, label: label("ER & ribosomes", [562, 336], [852, 346]) });

    // ---- Nucleus: double envelope with pores, chromatin, nucleolus
    const nO = loop(410, 272, 98, 92, 77, { n: 30, amt: 0.025 }), nI = loop(410, 272, 92, 86, 77, { n: 30, amt: 0.025 });
    const chrom = walk(460, 272, 1100, 2.6, 19, (x, y) => { const d = Math.hypot(x - 410, y - 272); return d < 80 && d > 22; }, { turn: 1.1, loops: 5 });
    let pores = "";
    for (let i = 0; i < 13; i++) { const k = Math.floor((i / 13) * 30), a = nO[k], b = nI[k]; pores += `<path d="M${f(a[0])},${f(a[1])}L${f(b[0])},${f(b[1])}" stroke="${INK.mem3}" stroke-width="5"/><path d="M${f(a[0])},${f(a[1])}L${f(b[0])},${f(b[1])}" stroke="${INK.prot}" stroke-width="1.6" stroke-linecap="round"/>`; }
    const nucleolus = smooth(loop(438, 298, 26, 21, 78, { n: 16, amt: 0.06 }));
    const nr = rng(79);
    s += part("nucleus", `${inked(smooth(nO), INK.mem3, 1.5)}<path d="${smooth(nI)}" fill="${INK.nuc3}" ${LINE} stroke-width="1.1"/>${pores}
      <path d="${smooth(chrom, false)}" fill="none" stroke="${INK.nuc}" stroke-width=".9" opacity=".8"/>
      ${inked(nucleolus, INK.nuc2, 1.1, 1.5)}${Array.from({ length: 22 }, () => `<circle cx="${f(438 + (nr() - 0.5) * 36)}" cy="${f(298 + (nr() - 0.5) * 28)}" r=".8" fill="${INK.line}" opacity=".45"/>`).join("")}
      ${hatchShade(smooth(nO), "nh", 8, 8)}`,
      { aria: P.nucleus, label: label("Nucleus", [404, 366], [404, 510]) });

    // ---- Golgi stack with swollen rims, budding vesicles and membrane channels
    const gr = rng(55);
    let golgi = "";
    for (let k = 0; k < 5; k++) {
      const c = []; for (let t = 0; t <= 1.0001; t += 0.1) c.push([664 + k * 10 + 22 * Math.sin(Math.PI * t), 200 + k * 5 + (104 - k * 10) * t]);
      const w = (t) => 1.8 + 3.4 * Math.abs(2 * t - 1) ** 3 + gr() * 0.4;
      const L = c.map(([x, y], i) => [x - w(i / 10), y]), R = c.map(([x, y], i) => [x + w(i / 10), y]).reverse();
      golgi += inked(smooth([...L, ...R]), INK.mem3, 1.1, 1.2);
    }
    const ves = [[728, 196, 4], [740, 300, 5], [708, 186, 3], [748, 250, 6]].map(([x, y, r], i) => inked(smooth(loop(x, y, r, r, 200 + i, { n: 10, amt: 0.05 })), INK.mem2, 0.9, 1)).join("");
    const moving = [["M738,232 Q756,220 770,214", 0, 17], ["M742,266 Q758,268 776,270", 6, 19], ["M736,296 Q752,310 764,324", 11, 16]].map(([d, b, dur]) =>
      `<g><circle r="5" fill="${INK.mem2}" ${LINE} stroke-width=".9"/><animateMotion dur="${dur}s" begin="-${b}s" repeatCount="indefinite" path="${d}"/><animate attributeName="opacity" dur="${dur}s" begin="-${b}s" repeatCount="indefinite" values="0;1;1;0" keyTimes="0;.2;.8;1"/></g>`).join("");
    const chan = [-140, 140, 36].map((deg) => { const [x, y] = at(deg), n = nrm(deg); return `<g transform="translate(${f(x)},${f(y)}) rotate(${f(n + 90)})"><rect x="-7" y="-10" width="14" height="20" rx="5" fill="${INK.prot2}" ${LINE} stroke-width="1.2"/><path d="M0,-7v14" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><rect x="-14" y="-16" width="28" height="32" class="hit"/></g>`; }).join("");
    s += part("transport", `<rect x="652" y="190" width="104" height="124" class="hit"/>${golgi}${ves}${moving}${chan}`,
      { aria: P.transport, label: label("Transport", [722, 252], [852, 256]) });

    // ---- Receptors: Y-shaped dimers spanning the membrane
    s += part("signaling", [-72, 100, 164].map((deg) => {
      const [x, y] = at(deg), n = nrm(deg);
      return `<g transform="translate(${f(x)},${f(y)}) rotate(${f(n + 90)})">${tube("M-3,14V-8L-9,-22M3,14V-8L9,-22", INK.prot2, 3.2)}${inked(smooth(loop(0, 17, 9, 5, deg + 500, { n: 10, amt: 0.08 })), INK.prot2, 1, 1)}<rect x="-16" y="-28" width="32" height="54" class="hit"/></g>`;
    }).join(""), { aria: P.signaling, label: label("Receptor", at(-72, -24), [604, 24], "start") });

    // ---- Centrosome: two orthogonal hatched barrels in a pale cloud
    s += part("division", `<g transform="translate(${cs[0]},${cs[1]})"><path class="wash" d="${smooth(loop(0, 0, 18, 15, 88, { n: 12, amt: 0.1 }))}" fill="${INK.prot3}"/>
      <rect x="-11" y="-4" width="17" height="8" rx="2" fill="url(#hatch)" ${LINE} stroke-width="1"/><rect x="2" y="-3" width="8" height="17" rx="2" fill="${INK.prot2}" ${LINE} stroke-width="1"/>
      <circle r="22" class="hit"/></g>`, { aria: P.division, label: label("Cell division", [616, 120], [852, 134]) });

    // ---- Cross-cutting motifs
    s += part("synbio", drift(plasmid(318, 150, 18, 11) + `<circle cx="318" cy="150" r="26" class="hit"/>`, 11, 3), { aria: P.synbio, label: label("Synthetic biology", [318, 130], [300, 24]) });
    s += part("stress", stress(520, 444, 9) + `<circle cx="520" cy="444" r="26" class="hit"/>`, { aria: P.stress, label: label("Stress response", [536, 462], [590, 510]) });
    s += part("omics", heatmap(122, 434, 4) + `<path d="M167,440L296,428" class="lead" stroke="${INK.line}" stroke-width=".8" stroke-dasharray="2 3"/><rect x="12" y="428" width="160" height="40" class="hit"/>`,
      { aria: P.omics, label: `<g class="lbl"><text x="18" y="456" text-anchor="start">Multiomics</text></g>` });
    s += part("methods", overlay(806, 30, 96, 48, 96), { aria: P.methods, label: `<g class="lbl"><text x="912" y="18" text-anchor="end">Modelling &amp; methods</text></g>` });
    return s;
  }

  /* ------------------------------------------------------------------ styles */

  const CSS = `
  :host{display:block;font-family:inherit;color:#303133;--mc-accent:#0096ff;--mc-ink:#303133;--mc-line-ink:#17405a;--mc-muted:#5f6670;--mc-rule:#e4e7eb;--mc-soft:#f3f8fc;--mc-teal:#267591;--mc-link:#1e87de;--mc-swap:.9s}
  *{box-sizing:border-box}
  .wrap{position:relative;max-width:1200px;margin:0 auto}

  /* stage: one large cell, one small cell in a bottom corner */
  .stage{position:relative;aspect-ratio:920/640}
  .cellbox{position:absolute;inset:0;transform-origin:0 0;transition:transform var(--mc-swap) cubic-bezier(.65,0,.35,1)}
  .cellbox.is-main{transform:none;z-index:1}
  .cellbox.is-mini{z-index:2;cursor:pointer;outline:none}
  .cellbox.is-mini[data-cell="bacteria"]{transform:translate(78%,78%) scale(.22)}
  .cellbox.is-mini[data-cell="eukaryote"]{transform:translate(0%,75%) scale(.22)}
  .cellbox .inner{width:100%;height:100%;transition:transform .45s cubic-bezier(.3,.8,.2,1)}
  .cellbox.is-mini:hover .inner{transform:scale(1.05)}
  .cellbox.is-mini:focus-visible .inner{outline:14px solid var(--mc-accent);outline-offset:20px;border-radius:90px}
  .cellbox.is-mini svg{pointer-events:none}
  .float{width:100%;height:100%;animation:cellfloat 28s ease-in-out infinite}
  @keyframes cellfloat{0%,100%{transform:translate(0,0) rotate(0)}30%{transform:translate(3px,-2px) rotate(.4deg)}65%{transform:translate(-2px,3px) rotate(-.3deg)}}
  .cellbox svg{display:block;width:100%;height:100%;overflow:visible}
  .lbl,.crowd{transition:opacity .3s ease calc(var(--mc-swap) * .9)}
  .cellbox.is-mini .lbl,.cellbox.is-mini .crowd{opacity:0;transition:opacity .25s ease}
  .minilabel{position:absolute;bottom:0;width:22%;height:6%;font:inherit;font-size:13px;font-weight:600;color:var(--mc-line-ink);background:none;border:0;padding:0;cursor:pointer;opacity:0;pointer-events:none;transition:opacity .3s;z-index:3;text-align:center;line-height:1.25}
  .minilabel[data-cell="bacteria"]{right:0}
  .minilabel[data-cell="eukaryote"]{left:0}
  .minilabel.on{opacity:1;pointer-events:auto;transition-delay:calc(var(--mc-swap) * .8)}
  .minilabel span{display:block;font-weight:400;color:var(--mc-muted)}
  .minilabel:hover{color:var(--mc-link)}

  /* drawing: labels, hover, selection */
  .part{cursor:pointer;outline:none}
  .hit{fill:transparent;stroke:transparent}
  .wash{transition:opacity .5s ease}
  .ln{transition:stroke .3s ease}
  .lbl text{font-size:17px;font-weight:600;fill:var(--mc-line-ink);paint-order:stroke;stroke:#fff;stroke-width:4px;stroke-linejoin:round;transition:fill .3s}
  .lbl path,.lbl circle{transition:stroke .3s,fill .3s}
  [data-cell="eukaryote"] .lbl text{font-size:18px}
  .eq{font-size:15px;font-style:italic;fill:#8a8a00;font-family:Georgia,"Times New Roman",serif}
  svg.dim .part:not(.hot):not(.sel) .wash,svg.dim .deco .wash{opacity:.45}
  .part.hot .ln,.part.sel .ln{stroke:var(--mc-accent)}
  .part.hot .lbl text,.part.sel .lbl text{fill:var(--mc-accent);text-decoration:underline}
  .part.hot .lbl path,.part.sel .lbl path{stroke:var(--mc-accent)}
  .part.hot .lbl circle,.part.sel .lbl circle{fill:var(--mc-accent)}
  .part:focus-visible .lbl text{fill:var(--mc-accent);text-decoration:underline}
  .selring{fill:none;stroke:var(--mc-accent);stroke-width:2;stroke-linecap:round;pointer-events:none;transition:stroke-dashoffset .5s ease}
  .tip{position:absolute;pointer-events:none;background:var(--mc-line-ink);color:#fff;font-size:14px;line-height:1.3;padding:6px 10px;border-radius:6px;white-space:nowrap;transform:translate(-50%,calc(-100% - 14px));opacity:0;transition:opacity .2s;z-index:4}
  .tip.on{opacity:1}.tip span{opacity:.8}
  .empty{padding:24px;border:1px dashed var(--mc-rule);border-radius:12px;color:var(--mc-muted)}

  /* slow floating: max ~1px/s */
  .dx{animation:mcdx var(--d) ease-in-out infinite alternate}
  .dy{animation:mcdy var(--d) ease-in-out infinite alternate}
  @keyframes mcdx{from{transform:translateX(calc(var(--a) * -1))}to{transform:translateX(var(--a))}}
  @keyframes mcdy{from{transform:translateY(calc(var(--a) * -1))}to{transform:translateY(var(--a))}}
  @media (prefers-reduced-motion:reduce){*{animation:none!important}.cellbox,.minilabel{transition:opacity .15s!important}}

  /* popover: opens beside the part that was clicked */
  .pop{position:absolute;z-index:6;top:0;left:0;width:360px;max-width:calc(100% - 8px);display:flex;flex-direction:column;background:#fff;border:1px solid var(--mc-rule);border-radius:16px;box-shadow:0 18px 44px rgba(23,64,90,.16),0 2px 6px rgba(23,64,90,.06);opacity:0;visibility:hidden;transform:translateY(6px) scale(.98);transform-origin:var(--ox,0) var(--oy,0);transition:opacity .2s ease,transform .2s ease,visibility 0s .2s}
  .pop.open{opacity:1;visibility:visible;transform:none;transition:opacity .2s ease,transform .2s ease}
  .caret{position:absolute;width:14px;height:14px;background:#fff;border:1px solid var(--mc-rule);transform:rotate(45deg);pointer-events:none}
  .pop[data-side="right"] .caret{left:-8px;top:calc(var(--cy) - 7px);border-top:0;border-right:0}
  .pop[data-side="left"] .caret{right:-8px;top:calc(var(--cy) - 7px);border-bottom:0;border-left:0}
  .pop[data-side="below"] .caret{top:-8px;left:calc(var(--cx) - 7px);border-bottom:0;border-right:0}
  .pop[data-side="above"] .caret{bottom:-8px;left:calc(var(--cx) - 7px);border-top:0;border-left:0}
  /* thin line from a side card to a far-off label (top labels); drawn in the SVG under the labels */
  .tether path{fill:none;stroke:var(--mc-accent);stroke-linecap:round;animation:tether .3s cubic-bezier(.3,.8,.2,1) .1s both}
  .tether circle{fill:var(--mc-accent)}
  @keyframes tether{from{stroke-dashoffset:var(--len)}to{stroke-dashoffset:0}}
  .pop .caret{background:var(--mc-accent);border-color:var(--mc-accent)}
  .pop[data-side="right"] .caret{clip-path:polygon(0 0,0 100%,100% 100%)}
  .pop[data-side="left"] .caret{clip-path:polygon(0 0,100% 0,100% 100%)}
  .pop[data-side="below"] .caret{clip-path:polygon(0 0,100% 0,0 100%)}
  .pop .head{display:flex;align-items:flex-start;gap:12px;padding:18px 16px 0 22px;flex:none}
  .pop .t{flex:1;min-width:0}
  .eyebrow{margin:0 0 6px;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--mc-muted);font-weight:600}
  .pop h2{margin:0;font-size:24px;line-height:1.15;color:var(--mc-ink);font-weight:700;outline:none}
  .x{flex:none;width:32px;height:32px;margin:-4px 0 0;border:0;border-radius:8px;background:none;color:var(--mc-ink);font:inherit;font-size:24px;line-height:1;cursor:pointer}
  .x:hover,.x:focus-visible{background:var(--mc-soft);outline:none}
  .pop .body{overflow:auto;overscroll-behavior:contain;padding:0 22px 18px;scrollbar-width:thin}
  .count{margin:4px 0 0;font-size:14px;color:var(--mc-muted)}
  .tabbar{flex:none;padding:0 16px}
  .tabbar:empty{display:none}
  /* areas as a vertical carousel: the chosen one grows and gets underlined, the rest shrink and fade */
  .tabs{position:relative;margin:12px 0 0 2px;height:var(--h,0);transition:height .28s cubic-bezier(.3,.8,.2,1);outline:none}
  .tabs.wheel{-webkit-mask-image:linear-gradient(180deg,transparent 0,#000 24%,#000 76%,transparent 100%);mask-image:linear-gradient(180deg,transparent 0,#000 24%,#000 76%,transparent 100%)}
  [role=tab]{position:absolute;left:0;top:0;display:flex;align-items:baseline;gap:9px;max-width:100%;font:inherit;font-size:16px;line-height:1.25;font-weight:600;white-space:nowrap;color:var(--mc-line-ink);background:none;border:0;padding:2px 0 5px;cursor:pointer;transition:transform .28s cubic-bezier(.3,.8,.2,1),font-size .28s cubic-bezier(.3,.8,.2,1),opacity .28s ease,color .2s}
  [role=tab][aria-selected=false]{color:var(--mc-muted)}
  [role=tab][aria-selected=false]:hover{color:var(--mc-ink)}
  [role=tab]:focus-visible{outline:2px solid var(--mc-accent);outline-offset:3px;border-radius:4px}
  .nm{position:relative}
  .nm::after{content:"";position:absolute;left:0;bottom:-3px;width:0;height:2px;border-radius:2px;background:var(--mc-accent);transition:width .15s ease}
  [role=tab][aria-selected=true] .nm::after{width:100%;transition:width .3s cubic-bezier(.3,.8,.2,1) .08s}
  .ct{font-size:13px;font-weight:500;color:var(--mc-muted)}
  [role=tabpanel]{animation:paneIn .16s ease both}
  @keyframes paneIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
  .full{margin:12px 0 6px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--mc-teal);font-weight:600}
  .pop .body > .people{margin-top:12px}
  .people{list-style:none;margin:0;padding:0;border-top:1px solid var(--mc-rule)}
  .person{display:flex;gap:12px;align-items:flex-start;padding:9px 6px;border-bottom:1px solid var(--mc-rule);text-decoration:none;color:inherit;border-radius:6px;transition:background .25s}
  .person:hover,.person:focus-visible{background:var(--mc-soft);outline:none}
  .av{position:relative;flex:none;width:38px;height:38px;border-radius:50%;background:var(--nc,#64748b);color:#fff;display:grid;place-items:center;font-weight:600;font-size:13px;overflow:hidden}
  .av img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
  .pi{min-width:0;flex:1}
  .pn{display:block;font-weight:600;font-size:15.5px;line-height:1.25;color:var(--mc-link)}
  .person:hover .pn{text-decoration:underline}
  .pm{display:block;font-size:13.5px;color:var(--mc-muted);margin-top:1px}
  .tags{display:block;font-size:12.5px;color:var(--mc-teal);margin-top:2px}
  .meth{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:12.5px;color:var(--mc-muted);margin-top:2px;line-height:1.35}
  .none{color:var(--mc-muted);font-size:14px;margin:6px 0 0}
  .chips{display:none;flex-wrap:wrap;gap:6px;list-style:none;margin:10px 0 0;padding:0}
  .chips button{font:inherit;font-size:14px;border:1px solid var(--mc-rule);background:#fff;color:var(--mc-ink);border-radius:999px;padding:5px 11px;cursor:pointer}
  .chips button[aria-pressed="true"]{border-color:var(--mc-accent);color:var(--mc-accent)}

  @media (max-width:720px){
    .lbl{display:none}
    .minilabel span{display:none}
    .minilabel{font-size:12px;width:30%}
    .chips{display:flex}
    .caret{display:none}
    .pop{position:relative;width:auto;max-width:none;margin-top:14px;display:none;transform:none!important}
    .pop.open{display:flex}
    .pop .body{max-height:none!important;height:auto!important;overflow:visible}
  }`;

  /* --------------------------------------------------------------- component */

  const OTHER = { bacteria: "eukaryote", eukaryote: "bacteria" };

  class MacsysCell extends HTMLElement {
    connectedCallback() {
      if (this._ready) return this.listen(true); // moved within the page: built already, just re-listen
      this._ready = true;
      const data = window.MACSYS_CELL_DATA;
      this.attachShadow({ mode: "open" });
      if (!data || !Array.isArray(data.people)) {
        this.shadowRoot.innerHTML = `<style>${CSS}</style><div class="empty">Cell diagram: researcher data didn't load. Include macsys-cell-data.js before macsys-cell.js.</div>`;
        return;
      }
      this.people = data.people;
      this.view = this.getAttribute("cell") === "bacteria" ? "bacteria" : "eukaryote";
      this.sel = null;
      this.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

      const box = (k) => {
        const L = {};
        this.topics(k).forEach((t) => (L[t.id] = `${t.label}: ${this.count(t, k)} researchers`));
        return `<div class="cellbox" data-cell="${k}"><div class="inner"><div class="float"><svg viewBox="${k === "bacteria" ? "0 8 920 454" : "0 0 920 520"}" preserveAspectRatio="xMidYMin meet" role="group" aria-label="${CELLS[k].label} diagram">${k === "bacteria" ? drawBacterium(L) : drawEukaryote(L)}</svg></div></div></div>`;
      };
      const label = (k) => `<button type="button" class="minilabel" data-cell="${k}" data-swap="${k}">${CELLS[k].label}<span>${this.inView(k).length} researchers</span></button>`;
      this.shadowRoot.innerHTML = `<style>${CSS}</style>
        <div class="wrap">
          <div class="stage">${box("eukaryote")}${box("bacteria")}${label("eukaryote")}${label("bacteria")}<div class="tip" role="presentation"></div></div>
          <ul class="chips" aria-label="Parts of the cell"></ul>
          <div class="pop" role="dialog" aria-labelledby="mc-title"><span class="caret" aria-hidden="true"></span><div class="head"><div class="t"><p class="eyebrow"></p><h2 id="mc-title" tabindex="-1"></h2><p class="count"></p></div><button type="button" class="x" aria-label="Close">×</button></div><div class="tabbar"></div><div class="body"></div></div>
        </div>`;
      const $ = (s) => this.shadowRoot.querySelector(s);
      this.$wrap = $(".wrap"); this.$stage = $(".stage"); this.$tip = $(".tip"); this.$pop = $(".pop"); this.$body = $(".pop .body"); this.$tabs = $(".tabbar"); this.$chips = $(".chips");
      if (this.reduced) this.shadowRoot.querySelectorAll("svg").forEach((s) => s.pauseAnimations?.());

      // Stage: hover/click parts of the big cell; click the small cell to swap; click empty space to close.
      const mainPart = (e) => (e.target.closest(".cellbox.is-main") ? e.target.closest("[data-part]") : null);
      this.$stage.addEventListener("pointerover", (e) => this.hover(mainPart(e)?.dataset.part, e));
      this.$stage.addEventListener("pointermove", (e) => this.moveTip(e));
      this.$stage.addEventListener("pointerleave", () => this.hover(null));
      this.$stage.addEventListener("focusin", (e) => this.hover(mainPart(e)?.dataset.part));
      this.$stage.addEventListener("focusout", () => this.hover(null));
      this.$stage.addEventListener("click", (e) => {
        const sw = e.target.closest(".cellbox.is-mini, [data-swap]");
        if (sw) return this.setView(sw.dataset.swap || sw.dataset.cell, true);
        const p = mainPart(e);
        if (p) this.select(p.dataset.part);
        else this.select(null);
      });
      this.$stage.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        const mini = e.target.closest(".cellbox.is-mini");
        const p = mainPart(e);
        if (mini || p) e.preventDefault();
        if (mini) this.setView(mini.dataset.cell, true);
        else if (p) this.select(p.dataset.part, true);
      });
      this.$chips.addEventListener("click", (e) => { const b = e.target.closest("button[data-part]"); if (b) this.select(b.dataset.part === this.sel ? null : b.dataset.part, true); });

      // Popover: close button, tabs, people.
      $(".x").addEventListener("click", () => this.select(null, true));
      this.$pop.addEventListener("click", (e) => {
        const tb = e.target.closest("[role=tab]");
        if (tb) return this.tab(+tb.dataset.tab);
        this.onPerson(e);
      });
      this.$body.addEventListener("error", (e) => { if (e.target.tagName === "IMG") e.target.remove(); }, true);
      this.$tabs.addEventListener("keydown", (e) => {
        const n = this.$tabs.querySelectorAll("[role=tab]").length, cur = +(this.$tabs.querySelector("[aria-selected=true]")?.dataset.tab || 0);
        const next = { ArrowDown: cur + 1, ArrowUp: cur - 1, ArrowRight: cur + 1, ArrowLeft: cur - 1, Home: 0, End: n - 1 }[e.key];
        if (next === undefined) return;
        e.preventDefault();
        this.tab(Math.max(0, Math.min(n - 1, next)), true);
      });
      let spin = 0, spinT = 0;
      this.$tabs.addEventListener("wheel", (e) => {
        if (!e.target.closest(".tabs.wheel")) return;
        e.preventDefault();
        spin += e.deltaY;
        const n = this.$tabs.querySelectorAll("[role=tab]").length;
        if (Math.abs(spin) < 40 || performance.now() - spinT < 120) return;
        spinT = performance.now();
        this.tab(Math.max(0, Math.min(n - 1, (this._tab || 0) + Math.sign(spin))));
        spin = 0;
      }, { passive: false });
      this.addEventListener("keydown", (e) => { if (e.key === "Escape" && this.sel) this.select(null, true); });
      this._outside = (e) => { if (this.sel && !e.composedPath().includes(this)) this.select(null); };
      this._resize = () => { if (!this.sel) return; this.place(); const cur = this.$tabs.querySelector("[aria-selected=true]"); if (cur) this.tab(+cur.dataset.tab); };
      this.listen(true);

      this.setView(this.view, false);
    }

    disconnectedCallback() { this.listen(false); }

    // Page-level listeners: click-outside closes the card, resizing re-places it.
    listen(on) {
      if (!this._outside) return;
      const m = on ? "addEventListener" : "removeEventListener";
      document[m]("pointerdown", this._outside);
      window[m]("resize", this._resize);
    }

    inView(view) { return this.people.filter((p) => (p.organisms || []).includes(view)); }
    topics(view) { return [...CELLS[view].parts, ...XCUT]; }

    // Sections for a part: one per survey area (or per method for the methods overlay).
    sections(topic, view) {
      const pool = this.inView(view);
      const byName = (a, b) => surname(a.name).localeCompare(surname(b.name)) || a.name.localeCompare(b.name);
      if (topic.methods) {
        const secs = METHODS.map((m) => ({ title: m, people: pool.filter((p) => p.methods.includes(m)) })).filter((s) => s.people.length).sort((a, b) => b.people.length - a.people.length);
        const other = pool.filter((p) => p.methods.some((m) => !METHODS.includes(m)));
        if (other.length) secs.push({ title: "Other approaches", people: other });
        secs.forEach((s) => s.people.sort(byName));
        return secs;
      }
      return topic.areas.map((a) => ({ title: a, people: pool.filter((p) => p.areas.includes(a)).sort(byName) }));
    }
    count(topic, view) { return new Set(this.sections(topic, view).flatMap((s) => s.people.map((p) => p.id))).size; }

    setView(view, user) {
      this.select(null);
      this.view = view;
      this.hover(null);
      this.shadowRoot.querySelectorAll(".cellbox").forEach((b) => {
        const main = b.dataset.cell === view;
        b.classList.toggle("is-main", main);
        b.classList.toggle("is-mini", !main);
        const svg = b.querySelector("svg");
        svg.toggleAttribute("inert", !main);
        if (main) { b.removeAttribute("tabindex"); b.removeAttribute("role"); b.removeAttribute("aria-label"); this.$svg = svg; }
        else { b.querySelector(".inner").style.transformOrigin = ""; b.tabIndex = 0; b.setAttribute("role", "button"); b.setAttribute("aria-label", `Switch to the ${CELLS[b.dataset.cell].label.toLowerCase()}`); }
      });
      this.shadowRoot.querySelectorAll(".minilabel").forEach((l) => l.classList.toggle("on", l.dataset.cell === OTHER[view]));
      this.$chips.innerHTML = this.topics(view).map((t) => `<li><button type="button" data-part="${t.id}" aria-pressed="false">${esc(t.short || t.label)}</button></li>`).join("");
      if (user) this.shadowRoot.querySelector(`.cellbox[data-cell="${OTHER[view]}"]`).focus({ preventScroll: true });
    }

    hover(id, e) {
      if (!this.$svg) return;
      this.$svg.classList.toggle("dim", !!(id || this.sel));
      this.$svg.querySelectorAll(".part").forEach((g) => g.classList.toggle("hot", g.dataset.part === id));
      const t = id && this.topics(this.view).find((x) => x.id === id);
      this.$tip.classList.toggle("on", !!(t && e && e.target.closest?.(".cellbox") && id !== this.sel));
      if (t) this.$tip.innerHTML = `<b>${esc(t.label)}</b> <span>· ${this.count(t, this.view)} researchers</span>`;
      if (e) this.moveTip(e);
    }
    moveTip(e) {
      const r = this.$stage.getBoundingClientRect();
      const x = Math.min(Math.max(e.clientX - r.left, 90), r.width - 90);
      this.$tip.style.left = x + "px"; this.$tip.style.top = e.clientY - r.top + "px";
    }

    // Open (or close, with id = null) the popover for a part.
    select(id, focus) {
      const prev = this.sel;
      this.sel = id;
      if (this.$svg) {
        this.$svg.classList.toggle("dim", !!id);
        this.$svg.querySelectorAll(".part").forEach((g) => g.classList.toggle("sel", g.dataset.part === id));
        this.ring(id);
      }
      this.$chips?.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.part === id)));
      if (!id) {
        this.$pop?.classList.remove("open");
        this.$svg?.querySelector(".tether")?.remove();
        this.squeeze(1);
        if (focus && prev) this.$svg?.querySelector(`.part[data-part="${prev}"][tabindex]`)?.focus({ preventScroll: true });
        return;
      }
      this.$tip.classList.remove("on");
      const t = this.topics(this.view).find((x) => x.id === id);
      const secs = this.sections(t, this.view);
      const n = this.count(t, this.view);
      this.$pop.querySelector(".eyebrow").textContent = t.xcut ? "Across the whole cell" : CELLS[this.view].label;
      this.$pop.querySelector("h2").textContent = t.label;
      this.$pop.querySelector(".count").textContent = `${n} researcher${n === 1 ? "" : "s"}`;
      const list = (sec) => (sec.people.length ? `<ul class="people">${sec.people.map((p) => `<li>${this.card(p)}</li>`).join("")}</ul>` : `<p class="none">No researchers listed yet.</p>`);
      const multi = secs.length > 1;
      this.$tabs.innerHTML = multi ? `<div class="tabs${secs.length > 5 ? " wheel" : ""}" role="tablist" aria-orientation="vertical" aria-label="Research areas">${secs.map((sec, i) =>
        `<button type="button" role="tab" id="mc-tab-${i}" data-tab="${i}" aria-controls="mc-pane-${i}" title="${esc(sec.title)}"><span class="nm">${esc(TAB[sec.title] || sec.title)}</span><span class="ct">${sec.people.length}</span></button>`).join("")}</div>` : "";
      this.$body.innerHTML = (multi
        ? secs.map((sec, i) => `<section role="tabpanel" id="mc-pane-${i}" aria-labelledby="mc-tab-${i}" data-pane="${i}"><p class="full">${esc(sec.title)}</p>${list(sec)}</section>`).join("")
        : list(secs[0]));
      if (multi) this.tab(0);
      this.$body.scrollTop = 0;
      this.place();
      this.$pop.classList.add("open");
      if (focus) this.$pop.querySelector("h2").focus({ preventScroll: true });
      this.$pop.scrollIntoView({ behavior: this.reduced ? "auto" : "smooth", block: "nearest", inline: "nearest" });
    }

    docked() { return getComputedStyle(this.$pop).position !== "absolute"; }

    // Open the card beside the cell, never over it: left-half labels open to the left of the cell,
    // right-half labels to the right, labels under the cell open downwards. The card may run into
    // the page margin; if even that is too narrow, it slims down and the cell shrinks away from it.
    place() {
      const pop = this.$pop;
      pop.style.left = pop.style.top = pop.style.width = "";
      this.squeeze(1);
      this.$svg.querySelector(".tether")?.remove();
      if (this.docked()) return;
      const W = this.$wrap.getBoundingClientRect(), S = this.$stage.getBoundingClientRect();
      const gap = 16, edge = 8, minW = 280, vw = document.documentElement.clientWidth, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
      // Measure in the drawing's own units so in-flight animations (glide, swap, float) can't skew it.
      const svg = this.$svg, vb = svg.viewBox.baseVal, k = S.width / vb.width;
      const px = (b) => ({ l: S.left + (b.x - vb.x) * k, r: S.left + (b.x + b.width - vb.x) * k, t: S.top + (b.y - vb.y) * k, b: S.top + (b.y + b.height - vb.y) * k });
      const cell = px(svg.querySelector("[data-body]").getBBox());
      const txt = svg.querySelector(`.part[data-part="${this.sel}"] .lbl text`);
      const lb = txt ? px(txt.getBBox()) : { l: cell.l, r: cell.l, t: cell.t, b: cell.t };
      const lcx = (lb.l + lb.r) / 2, lcy = (lb.t + lb.b) / 2, want = pop.offsetWidth;
      let side, x, short = 0, anchor = 0;
      if (lb.t > cell.b - 4) {
        side = "below"; x = clamp(lcx - want / 2, edge, vw - edge - want);
      } else if (lcx < (cell.l + cell.r) / 2) {
        side = "left";
        const right = Math.min(lb.l, cell.l) - gap, room = right - edge, w = clamp(room, minW, want);
        short = Math.max(0, w - room); anchor = right + gap - S.left;
        pop.style.width = w + "px"; x = right + short - w;
      } else {
        side = "right";
        const left = Math.max(lb.r, cell.r) + gap, room = vw - edge - left, w = clamp(room, minW, want);
        short = Math.max(0, w - room); anchor = left - gap - S.left;
        pop.style.width = w + "px"; x = left - short;
      }
      // Not enough margin: shrink the cell towards its far side, pivoting on the label's height,
      // so the near edge moves in by `short` and nothing leaves the screen.
      const sc = !short ? 1 : side === "left" ? 1 - short / (S.width - anchor) : 1 - short / anchor;
      if (short) this.squeeze(sc, side === "left" ? S.width : 0, lcy - S.top);
      const maxH = Math.max(200, Math.min(400, S.height - 160));
      this.$body.style.maxHeight = maxH + "px";
      // With tabs, size the list area to its tallest tab so the card doesn't jump around when switching.
      const panes = [...this.$body.querySelectorAll("[data-pane]")];
      if (panes.length) {
        const shown = panes.find((p) => !p.hidden);
        let tallest = 0;
        panes.forEach((p) => { panes.forEach((q) => (q.hidden = q !== p)); tallest = Math.max(tallest, this.$body.scrollHeight); });
        panes.forEach((q) => (q.hidden = q !== shown));
        this.$body.style.height = Math.min(maxH, tallest) + "px";
      } else this.$body.style.height = "";
      const pw = pop.offsetWidth, ph = pop.offsetHeight;
      const y = side === "below" ? lb.b + gap : clamp(lcy - 46, S.top - 40, S.bottom + 160 - ph);
      if (side === "below") {
        pop.style.setProperty("--cx", clamp(lcx - x, 22, pw - 22) + "px");
        pop.style.setProperty("--ox", lcx - x + "px"); pop.style.setProperty("--oy", "0");
      } else {
        pop.style.setProperty("--cy", clamp(lcy - y, 22, ph - 22) + "px");
        pop.style.setProperty("--ox", side === "right" ? "0" : "100%"); pop.style.setProperty("--oy", lcy - y + "px");
      }
      // Labels along the top sit well away from a side card: draw a line from the word to the caret,
      // inside the drawing and under the labels, so it passes behind any label in between.
      const reach = side === "left" ? S.right - (S.right - lb.l) * sc - 4 - (x + pw) : side === "right" ? x - (S.left + (lb.r - S.left) * sc + 4) : 0;
      if (reach > 24 && txt) {
        const pv = side === "left" ? S.right : S.left, toU = (X) => vb.x + ((X - pv) / sc + pv - S.left) / k;
        // A bridge from the word to the caret's tip that steers around the other labels.
        const u = 1 / (k * sc), dir = side === "left" ? -1 : 1, tb = txt.getBBox(), yU = tb.y + tb.height / 2;
        const from = side === "left" ? tb.x - 3 * u : tb.x + tb.width + 3 * u, tip = toU(side === "left" ? x + pw + 9 : x - 9);
        const R = Math.min(16 * u, Math.abs(tip - from) / 3), lo = Math.min(from, tip), hi = Math.max(from, tip);
        // Clear the other labels in the row: arch over them, unless one sits where the line would drop
        // into the caret; then run underneath the row instead and move the caret down to meet it.
        const row = [...svg.querySelectorAll(".lbl text")].filter((t) => t !== txt).map((t) => t.getBBox())
          .filter((b) => b.x < hi + 4 * u && b.x + b.width > lo - 4 * u && b.y < tb.y + tb.height && b.y + b.height > tb.y - 30 * u);
        const over = Math.min(tb.y, ...row.map((b) => b.y)) - 7 * u;
        const under = row.some((b) => b.x < tip + 4 * u && b.x + b.width > tip - 2 * R - 4 * u);
        const run = under ? Math.max(tb.y + tb.height, ...row.map((b) => b.y + b.height)) + 7 * u : over, end = under ? run : yU;
        if (under) pop.style.setProperty("--cy", clamp(lcy + (S.top + (end - vb.y) * k - lcy) * sc - y, 22, ph - 22) + "px");
        const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
        g.setAttribute("class", "tether");
        g.innerHTML = `<path d="M${f(from)},${f(yU)}Q${f(from)},${f(run)} ${f(from + dir * R)},${f(run)}${under ? "" : `L${f(tip - dir * 2 * R)},${f(run)}C${f(tip - dir * R)},${f(run)} ${f(tip - dir * R)},${f(end)} `}${under ? "L" : ""}${f(tip)},${f(end)}" stroke-width="${f(1.5 * u)}"/><circle cx="${f(from)}" cy="${f(yU)}" r="${f(3 * u)}"/>`;
        svg.querySelector("defs").after(g);
        const path = g.firstChild, len = path.getTotalLength();
        path.setAttribute("stroke-dasharray", f(len)); path.style.setProperty("--len", f(len));
      }
      pop.dataset.side = side === "left" ? "left" : side === "right" ? "right" : "below";
      pop.style.left = x - W.left + "px"; pop.style.top = y - W.top + "px";
    }

    // Shrink the big cell around a pivot (stage px) to make room for the card; squeeze(1) restores it.
    squeeze(sc, ox, oy) {
      const inner = this.$svg?.closest(".cellbox")?.querySelector(".inner");
      if (!inner) return;
      if (ox !== undefined) inner.style.transformOrigin = `${ox}px ${oy}px`;
      inner.style.transform = sc === 1 ? "" : `scale(${sc})`;
    }

    // Loose hand-drawn rings around the selected part, drawn on like a pen stroke: one per cluster of
    // its pieces (e.g. each porin). Pieces as wide as the cell (membrane, cytoplasm) are skipped, and
    // parts scattered everywhere (more than 6 clusters) get no rings.
    ring(id) {
      this.$svg.querySelectorAll(".selring").forEach((r) => r.remove());
      if (!id) return;
      const svg = this.$svg, inv = svg.getScreenCTM().inverse(), BIG = 420, NEAR = 16;
      let boxes = [...svg.querySelectorAll(`.part[data-part="${id}"] > .art :is(path,rect,circle,ellipse):not(.hit):not(.lead)`)].map((e) => {
        const b = e.getBoundingClientRect(), p = new DOMPoint(b.left, b.top).matrixTransform(inv), q = new DOMPoint(b.right, b.bottom).matrixTransform(inv);
        return { x0: p.x, y0: p.y, x1: q.x, y1: q.y };
      }).filter((b) => b.x1 > b.x0 && b.x1 - b.x0 < BIG);
      for (let merged = true; merged; ) {
        merged = false;
        for (let a = 0; a < boxes.length && !merged; a++) for (let c = a + 1; c < boxes.length; c++) {
          const A = boxes[a], B = boxes[c];
          if (A.x0 - NEAR < B.x1 && B.x0 - NEAR < A.x1 && A.y0 - NEAR < B.y1 && B.y0 - NEAR < A.y1) {
            boxes[a] = { x0: Math.min(A.x0, B.x0), y0: Math.min(A.y0, B.y0), x1: Math.max(A.x1, B.x1), y1: Math.max(A.y1, B.y1) };
            boxes.splice(c, 1); merged = true; break;
          }
        }
      }
      boxes = boxes.filter((b) => b.x1 - b.x0 < BIG);
      if (boxes.length > 6) return;
      boxes.forEach((b, i) => {
        const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
        p.setAttribute("class", "selring");
        p.setAttribute("d", smooth(loop((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, Math.max(12, (b.x1 - b.x0) / 2 + 12), Math.max(12, (b.y1 - b.y0) / 2 + 10), id.length * 13 + i, { n: 22, amt: 0.05 })));
        svg.appendChild(p);
        const len = p.getTotalLength();
        p.style.strokeDasharray = len; p.style.strokeDashoffset = len;
        p.getBoundingClientRect();
        p.style.strokeDashoffset = 0;
      });
    }

    // Show one area's researchers. The area list is a vertical carousel: the chosen item is full size
    // and underlined, the others shrink and fade with distance. Long lists (6+) become a wheel that
    // keeps the chosen item in the middle with two neighbours visible on each side.
    tab(i, focus) {
      const tabs = [...this.$tabs.querySelectorAll("[role=tab]")], bar = this.$tabs.querySelector(".tabs");
      if (!tabs[i]) return;
      this._tab = i;
      tabs.forEach((b, k) => { b.setAttribute("aria-selected", String(k === i)); b.tabIndex = k === i ? 0 : -1; });
      this.$body.querySelectorAll("[data-pane]").forEach((p) => (p.hidden = +p.dataset.pane !== i));
      this.$body.scrollTop = 0;
      const wheel = bar.classList.contains("wheel"), BIG = 30, ROW = 24;
      const rowH = (k) => (k === i ? BIG : ROW), ys = [];
      if (wheel) {
        ys[i] = 2 * ROW;
        for (let k = i + 1; k < tabs.length; k++) ys[k] = ys[k - 1] + rowH(k - 1);
        for (let k = i - 1; k >= 0; k--) ys[k] = ys[k + 1] - rowH(k);
        bar.style.setProperty("--h", BIG + 4 * ROW + "px");
      } else {
        tabs.forEach((_, k) => (ys[k] = k ? ys[k - 1] + rowH(k - 1) : 0));
        bar.style.setProperty("--h", ys[tabs.length - 1] + rowH(tabs.length - 1) + "px");
      }
      tabs.forEach((b, k) => {
        const d = Math.abs(k - i), sc = d === 0 ? 1 : Math.max(0.8, 0.88 - 0.04 * (d - 1));
        b.style.fontSize = 16 * sc + "px"; // real text size, not a stretched picture of it
        b.style.transform = `translateY(${ys[k]}px)`;
        b.style.opacity = wheel ? (d > 2 ? 0 : 1 - 0.22 * d) : d === 0 ? 1 : 0.8;
        b.style.pointerEvents = wheel && d > 2 ? "none" : "";
      });
      if (focus) tabs[i].focus({ preventScroll: true });
    }

    photoUrl(p) {
      if (p.photo) return p.photo;
      const tpl = this.getAttribute("photo-url-template");
      return tpl ? tpl.replace("{id}", encodeURIComponent(p.id)) : null;
    }

    profileUrl(p) {
      if (p.profileUrl) return p.profileUrl;
      const tpl = this.getAttribute("profile-url-template");
      return tpl ? tpl.replace("{id}", encodeURIComponent(p.id)) : null;
    }

    card(p) {
      const url = this.profileUrl(p);
      const photo = this.photoUrl(p), av = esc(initials(p.name)) + (photo ? `<img src="${esc(photo)}" alt="" loading="lazy">` : "");
      const themes = (p.themes || []).map((t) => t.replace(/^Theme\s*\d+\s*-\s*/i, "")).join(", ");
      const meta = [p.role, p.node].filter(Boolean).map(esc).join(" · ");
      const methods = p.methods?.length ? `<span class="meth" title="${esc(p.methods.join("; "))}">Methods: ${esc(p.methods.join(", "))}</span>` : "";
      return `<a class="person" href="${esc(url || "#")}" data-id="${esc(p.id)}">
        <span class="av" style="--nc:${NODE_COLORS[p.node] || "#64748b"}">${av}</span>
        <span class="pi"><span class="pn">${esc(p.name)}</span><span class="pm">${meta}</span>${themes ? `<span class="tags">Research Themes: ${esc(themes)}</span>` : ""}${methods}</span></a>`;
    }

    onPerson(e) {
      const a = e.target.closest("a.person");
      if (!a) return;
      const person = this.people.find((p) => p.id === a.dataset.id);
      const ok = this.dispatchEvent(new CustomEvent("macsys-person-select", { detail: { person }, bubbles: true, composed: true, cancelable: true }));
      if (!ok || !this.profileUrl(person)) e.preventDefault(); // no profile link yet: stay put
    }
  }

  customElements.define("macsys-cell", MacsysCell);
})();
