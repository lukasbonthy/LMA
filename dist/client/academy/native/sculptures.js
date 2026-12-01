const { PI, sin, cos, hypot } = Math;

const add = (a, b) => a.map((value, index) => value + b[index]);
const subtract = (a, b) => a.map((value, index) => value - b[index]);
const scale = (vector, value) => vector.map(component => component * value);
const normalize = (vector) => scale(vector, 1 / Math.max(.00001, hypot(...vector)));
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0],
];

function rotate([x, y, z], [pitch, yaw, roll]) {
  const py = y * cos(pitch) - z * sin(pitch);
  const pz = y * sin(pitch) + z * cos(pitch);
  const yx = x * cos(yaw) + pz * sin(yaw);
  return [yx * cos(roll) - py * sin(roll), yx * sin(roll) + py * cos(roll), pz * cos(yaw) - x * sin(yaw)];
}

const amber = { color: '#ffca88', glow: .84, metal: .74 };
const honey = { color: '#f2a960', glow: .76, metal: .81 };
const ivory = { color: '#ffe4c1', glow: .84, metal: .44 };
const pearl = { color: '#fff3df', glow: .79, metal: .54 };
const celadon = { color: '#bce9d3', glow: .84, metal: .64 };
const silverMint = { color: '#c8e9df', glow: .82, metal: .70 };

function curve(knots, count = 13) {
  const points = [knots[0]];
  let begin = knots[0];
  for (let index = 1; index < knots.length; index++) {
    const [controlA, controlB, end] = knots[index];
    for (let step = 1; step <= count; step++) {
      const t = step / count;
      const remaining = 1 - t;
      points.push(begin.map((value, axis) => value * remaining ** 3
        + controlA[axis] * 3 * remaining ** 2 * t
        + controlB[axis] * 3 * remaining * t ** 2
        + end[axis] * t ** 3));
    }
    begin = end;
  }
  return points;
}

function orbit(count, sample) {
  return Array.from({ length: count + 1 }, (_, index) => sample(index / count));
}

function ribbon(points, width, depth, material, options = {}) {
  return { points, width, depth, material, twist: options.twist ?? (() => 0), pose: options.pose ?? [0, 0, 0] };
}

function profile(width, depth) {
  const edge = Math.min(width * .26, depth * .40);
  const result = [];
  for (const [corner, sign] of [[0, [1, 1]], [1, [-1, 1]], [2, [-1, -1]], [3, [1, -1]]]) {
    for (let step = 0; step <= 4; step++) {
      const angle = (corner + step / 4) * PI / 2;
      const direction = [cos(angle), sin(angle)];
      result.push([
        sign[0] * (width / 2 - edge) + edge * direction[0],
        sign[1] * (depth / 2 - edge) + edge * direction[1],
        ...direction,
      ]);
    }
  }
  return result;
}

function sweep(stroke, rotation, lesson) {
  const { points, width, depth, material, twist, pose } = stroke;
  const positions = [];
  const normals = [];
  const indices = [];
  const length = points.length - 1;
  const sections = [];

  for (let index = 0; index <= length; index++) {
    const t = index / length;
    const point = points[index];
    const tangent = normalize(subtract(points[Math.min(length, index + 1)], points[Math.max(0, index - 1)]));
    const side = normalize([-tangent[1], tangent[0], 0]);
    const front = normalize(cross(tangent, side));
    const rotation = twist(t) + ((lesson + 1) * .02 * sin(t * PI * 2));
    const across = add(scale(side, cos(rotation)), scale(front, sin(rotation)));
    const face = add(scale(front, cos(rotation)), scale(side, -sin(rotation)));
    const bandWidth = typeof width === 'function' ? width(t) : width;
    const section = { point, tangent, across, face, bandWidth, depth, cap: 0, direction: 0 };
    if (index === 0) {
      for (const angle of [PI / 2, PI * .375, PI / 4, PI / 8]) sections.push({ ...section, cap: angle, direction: -1 });
    }
    sections.push(section);
    if (index === length) {
      for (const angle of [PI / 8, PI / 4, PI * .375, PI / 2]) sections.push({ ...section, cap: angle, direction: 1 });
    }
  }

  let sides = 0;
  for (const [index, section] of sections.entries()) {
    const { point, tangent, across, face, bandWidth, depth, cap, direction } = section;
    const ring = profile(bandWidth, depth);
    sides = ring.length;
    const extent = bandWidth * .41 * sin(cap) * direction;
    const center = add(point, scale(tangent, extent));
    const size = cos(cap);

    for (const [side, [x, y, nx, ny]] of ring.entries()) {
      const p = add(center, add(scale(across, x * size), scale(face, y * size)));
      const n = normalize(add(add(scale(across, nx * size), scale(face, ny * size)), scale(tangent, direction * sin(cap))));
      positions.push(...rotate(rotate(p, pose), rotation));
      normals.push(...rotate(rotate(n, pose), rotation));

      if (index === sections.length - 1) continue;
      const here = index * sides + side;
      const next = index * sides + (side + 1) % sides;
      const onward = here + sides;
      if (index > 0) indices.push(here, next, onward);
      if (index < sections.length - 2) indices.push(next, next + sides, onward);
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint32Array(indices),
    ...material,
  };
}

function splitDie() {
  return [
    ribbon(curve([
      [1.48, .76, -.10],
      [[1.47, 1.12, -.17], [1.23, 1.32, -.20], [.75, 1.32, -.23]],
      [[.19, 1.34, -.24], [-.48, 1.33, -.20], [-1.04, 1.29, -.18]],
      [[-1.48, 1.26, -.16], [-1.72, .99, -.10], [-1.72, .55, -.08]],
      [[-1.73, .19, -.07], [-1.73, -.20, -.04], [-1.69, -.57, -.01]],
      [[-1.66, -.90, .04], [-1.41, -1.12, .14], [-1.02, -1.12, .20]],
      [[-.72, -1.12, .23], [-.45, -1.10, .27], [-.11, -1.08, .29]],
    ]), .49, .42, amber, { twist: t => -.09 + .23 * t }),
    ribbon(curve([
      [-.37, .75, .22],
      [[-.03, .73, .29], [.49, .70, .30], [.83, .70, .28]],
      [[1.16, .69, .24], [1.46, .44, .19], [1.50, .10, .15]],
      [[1.52, -.26, .09], [1.53, -.50, .03], [1.48, -.76, -.04]],
      [[1.42, -1.11, -.10], [1.13, -1.32, -.15], [.76, -1.34, -.20]],
      [[.49, -1.35, -.21], [.15, -1.35, -.22], [-.10, -1.34, -.23]],
    ]), .44, .38, amber, { twist: t => .13 - .18 * t }),
  ];
}

function exchangeRail() {
  return [
    ribbon(curve([
      [-.41, -.85, .29],
      [[-.95, -1.12, .20], [-1.45, -.97, .05], [-1.58, -.53, -.12]],
      [[-1.82, .18, -.26], [-1.56, .72, -.34], [-.91, .99, -.27]],
      [[-.30, 1.23, -.21], [.21, .68, -.21], [.67, .34, -.20]],
      [[1.00, .10, -.19], [1.27, .11, -.16], [1.51, .29, -.11]],
    ]), t => .48 - .068 * t, .41, amber, { twist: t => -.11 + .42 * sin(t * PI) }),
    ribbon(curve([
      [.30, 1.01, -.33],
      [[.83, 1.39, -.28], [1.55, 1.37, -.09], [1.71, .79, .07]],
      [[1.94, .06, .31], [1.52, -.69, .44], [.86, -.90, .41]],
      [[.13, -1.16, .38], [-.39, -.65, .38], [-.85, -.31, .36]],
      [[-1.07, -.14, .34], [-1.29, -.14, .29], [-1.44, -.33, .25]],
    ]), t => .46 + .055 * sin(PI * t), .4, honey, { twist: t => .36 - .44 * t }),
  ];
}

function stackedBands() {
  const layers = [
    { r: 1.73, h: 1.03, start: .22, extent: 4.62, depth: -.32, y: .31, zTurn: .53, width: .51, tone: amber },
    { r: 1.58, h: .97, start: 2.42, extent: 4.64, depth: .15, y: -.13, zTurn: -.57, width: .44, tone: amber },
    { r: 1.21, h: .69, start: .73, extent: 3.26, depth: .44, y: -.46, zTurn: -.24, width: .39, tone: honey },
  ];
  return layers.map(layer => {
    const points = orbit(70, (t) => {
      const angle = layer.start + layer.extent * t;
      return [
        layer.r * cos(angle),
        layer.y + layer.h * sin(angle) + .17 * cos(angle * 1.2),
        layer.depth + layer.zTurn * sin(angle + .31),
      ];
    });
    return ribbon(points, t => layer.width * (.88 + .12 * sin(t * PI)), .34, layer.tone, { twist: t => .16 * cos(t * PI) });
  });
}

function threshold() {
  return [
    ribbon(curve([
      [.69, -1.22, .07],
      [[.91, -1.22, .08], [1.20, -1.03, .10], [1.28, -.74, .13]],
      [[1.48, -.06, .15], [1.35, .67, .07], [.76, 1.18, -.08]],
      [[.48, 1.44, -.14], [.21, 1.62, -.23], [0, 1.60, -.25]],
      [[-.21, 1.58, -.22], [-.55, 1.31, -.13], [-.80, 1.09, -.05]],
      [[-1.36, .57, .04], [-1.54, -.12, .18], [-1.44, -.75, .27]],
      [[-1.39, -1.14, .31], [-1.18, -1.37, .34], [-.80, -1.39, .39]],
    ]), t => .47 + .12 * sin(t * PI) ** 2, .48, ivory, { twist: t => .13 - .24 * t }),
    ribbon(curve([
      [-.78, -1.36, .42],
      [[-.28, -1.38, .44], [.27, -1.33, .35], [.54, -1.07, .22]],
      [[.75, -.86, .13], [.73, -.58, -.04], [.53, -.38, -.17]],
    ]), t => .34 + .11 * sin(t * PI), .34, pearl, { twist: t => .18 + .19 * t }),
  ];
}

function folio() {
  return [
    ribbon(curve([
      [-.20, -1.16, .43],
      [[-.68, -1.02, .38], [-1.52, -.84, .12], [-1.70, -.56, -.10]],
      [[-1.89, -.22, -.30], [-1.87, .32, -.47], [-1.73, .72, -.46]],
      [[-1.57, 1.16, -.43], [-1.05, 1.12, -.24], [-.57, .95, -.06]],
      [[-.35, .87, .08], [-.18, .75, .22], [-.03, .65, .30]],
    ]), t => .49 + .13 * sin(PI * t), .39, ivory, { twist: t => -.30 + .66 * t }),
    ribbon(curve([
      [-.04, -1.23, .33],
      [[.49, -1.04, .30], [1.41, -.84, .19], [1.65, -.52, .10]],
      [[1.90, -.19, -.01], [1.88, .32, -.22], [1.77, .76, -.38]],
      [[1.65, 1.19, -.51], [1.24, 1.37, -.44], [.72, 1.31, -.20]],
      [[.55, 1.29, -.12], [.39, 1.20, .05], [.24, 1.08, .27]],
    ]), t => .45 + .117 * sin(PI * t), .38, pearl, { twist: t => .30 - .55 * t }),
  ];
}

function intercession() {
  const path = curve([
    [-1.06, -1.29, .22],
    [[-1.56, -1.05, .19], [-1.63, -.53, .10], [-1.53, .02, .04]],
    [[-1.42, .70, .01], [-.88, 1.18, -.08], [-.24, 1.52, -.12]],
    [[-.05, 1.62, -.13], [.17, 1.63, -.13], [.35, 1.49, -.11]],
    [[.88, 1.09, -.07], [1.36, .66, .01], [1.47, .07, .04]],
    [[1.58, -.51, .10], [1.45, -1.04, .20], [1.00, -1.22, .27]],
  ]);
  const second = path.map(([x, y, z]) => [x * .88 + .085, y * .94 - .13, z - .014]);
  return [
    ribbon(path, .52, .38, ivory, { pose: [0, -.47, -.16], twist: t => .15 * cos(PI * t) }),
    ribbon(second, .42, .35, pearl, { pose: [.045, .56, .16], twist: t => -.17 * cos(PI * t) }),
  ];
}

function flow() {
  return [
    ribbon(curve([
      [1.40, .83, .37],
      [[1.06, 1.21, .45], [.24, 1.39, .19], [-.44, 1.29, -.11]],
      [[-1.12, 1.19, -.47], [-1.78, .72, -.58], [-1.75, .14, -.40]],
      [[-1.71, -.42, -.21], [-1.22, -.86, -.02], [-.68, -1.10, .23]],
      [[-.00, -1.41, .54], [.81, -1.41, .57], [1.37, -.97, .40]],
      [[1.75, -.68, .29], [1.84, -.12, .16], [1.64, .23, .08]],
      [[1.46, .58, .00], [.92, .69, -.02], [.62, .51, .02]],
    ]), t => .56 + .18 * sin(PI * t) - .17 * t ** 6, .36, celadon, { twist: t => .62 * sin(t * 3.3 * PI - .45) + .77 * t }),
  ];
}

function aperture() {
  const offsets = [-.24, .02, .19];
  return offsets.map((depth, index) => {
    const angle = 2 * PI * index / 3 + .23;
    const points = curve([
      [-.45, 1.17, depth + .13],
      [[.03, 1.51, depth + .05], [.81, 1.59, depth -.05], [1.28, 1.24, depth - .15]],
      [[1.67, .95, depth - .24], [1.89, .49, depth - .10], [1.78, .02, depth + .13]],
      [[1.70, -.27, depth + .25], [1.37, -.43, depth + .35], [1.00, -.28, depth + .40]],
      [[.68, -.14, depth + .35], [.55, .12, depth + .20], [.51, .48, depth + .16]],
    ]);
    return ribbon(points, t => .52 + .19 * sin(t * PI) - .16 * t ** 4, .39, index === 1 ? silverMint : celadon,
      { pose: [0, 0, angle], twist: t => -.24 + t * 1.01 });
  });
}

function rejoin() {
  return [
    ribbon(curve([
      [-.51, -.72, .43],
      [[-1.02, -.61, .45], [-1.48, -.37, .20], [-1.63, .10, -.08]],
      [[-1.80, .71, -.44], [-1.34, 1.18, -.48], [-.75, 1.31, -.37]],
      [[-.33, 1.41, -.25], [.11, 1.43, -.05], [.57, 1.22, .15]],
      [[.89, 1.11, .29], [1.01, .89, .29], [1.14, .72, .24]],
    ]), t => .54 + .18 * sin(t * PI), .41, celadon, { twist: t => -.16 + .82 * t }),
    ribbon(curve([
      [.56, .67, -.44],
      [[.87, .85, -.41], [1.22, .80, -.25], [1.49, .50, -.13]],
      [[1.86, .08, .03], [1.70, -.57, .19], [1.20, -.97, .37]],
      [[.76, -1.34, .49], [.10, -1.47, .39], [-.40, -1.34, .06]],
      [[-.89, -1.22, -.13], [-1.27, -1.00, -.30], [-1.42, -.76, -.36]],
    ]), t => .51 + .155 * sin(t * PI) - .06 * t, .43, silverMint, { twist: t => .45 - 1.15 * t }),
  ];
}

const FORMS = new Map([
  ['money-foundations', splitDie],
  ['earn-with-value', exchangeRail],
  ['investing-basics', stackedBands],
  ['start-with-jesus', threshold],
  ['read-scripture-well', folio],
  ['prayer-and-discipleship', intercession],
  ['build-discipline', flow],
  ['focus-on-purpose', aperture],
  ['handle-setbacks', rejoin],
]);

const BY_TRACK = { wealth: splitDie, god: threshold, mindset: flow };
const TURN = [[.04, .052, -.075], [.04, -.23, -.10], [-.17, .20, .095], [.15, .33, -.025]];
const cache = new Map();

function fit(meshes) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const { positions } of meshes) {
    for (let index = 0; index < positions.length; index++) {
      const axis = index % 3;
      min[axis] = Math.min(min[axis], positions[index]);
      max[axis] = Math.max(max[axis], positions[index]);
    }
  }

  const center = min.map((value, index) => (value + max[index]) * .5);
  const size = max.map((value, index) => value - min[index]);
  const factor = Math.min(4.22 / size[0], 3.65 / size[1], 2.52 / size[2]);
  for (const { positions } of meshes) {
    for (let index = 0; index < positions.length; index++) {
      positions[index] = (positions[index] - center[index % 3]) * factor;
    }
  }
  return meshes;
}

export function buildNativeSculpture(courseId, track, lessonIndex = -1) {
  const construct = FORMS.get(courseId) ?? BY_TRACK[track] ?? flow;
  const lesson = Number.isInteger(lessonIndex) && lessonIndex >= 0 && lessonIndex <= 2 ? lessonIndex : -1;
  const key = (FORMS.has(courseId) ? courseId : track) + ':' + lesson;
  if (!cache.has(key)) {
    const turn = TURN[lesson + 1];
    const meshes = construct().map((stroke, index) => {
      const motion = lesson < 0 ? 0 : (index === 0 ? 1 : -.43) * (lesson - .7) * .063;
      return sweep(stroke, [turn[0], turn[1] + motion, turn[2] - .5 * motion], lesson);
    });
    cache.set(key, fit(meshes));
  }
  return cache.get(key);
}
