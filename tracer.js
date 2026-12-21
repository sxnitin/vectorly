
/* Vectorly local tracer — original implementation, MIT. */
(function(root){
'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const hex=c=>'#'+c.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
const dist=(a,b)=> (a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
function paletteFor(hist,k){
 let boxes=[hist];
 function info(b){let lo=[255,255,255],hi=[0,0,0],n=0;for(const p of b){n+=p[3];for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],p[j]);hi[j]=Math.max(hi[j],p[j]);}}let r=hi.map((v,j)=>v-lo[j]);let axis=r.indexOf(Math.max(...r));return {axis,score:r[axis]*Math.sqrt(n)};}
 while(boxes.length<k){let best=-1,score=-1,axis=0;boxes.forEach((b,i)=>{if(b.length>1){let x=info(b);if(x.score>score){best=i;score=x.score;axis=x.axis;}}});if(best<0)break;let b=boxes[best].sort((a,b)=>a[axis]-b[axis]);let half=b.reduce((s,p)=>s+p[3],0)/2,sum=0,i=0;while(i<b.length-1&&sum<half)sum+=b[i++][3];i=clamp(i,1,b.length-1);boxes.splice(best,1,b.slice(0,i),b.slice(i));}
 let colors=boxes.map(b=>{let n=b.reduce((s,p)=>s+p[3],0);return [0,1,2].map(j=>b.reduce((s,p)=>s+p[j]*p[3],0)/n);});
 for(let t=0;t<3;t++){let sums=colors.map(()=>[0,0,0,0]);for(const p of hist){let i=nearest(p,colors);for(let j=0;j<3;j++)sums[i][j]+=p[j]*p[3];sums[i][3]+=p[3];}colors=colors.map((c,i)=>sums[i][3]?sums[i].slice(0,3).map(v=>v/sums[i][3]):c);}
 return colors.map(c=>c.map(Math.round));
}
function nearest(p,colors){let best=0,d=Infinity;for(let i=0;i<colors.length;i++){let x=dist(p,colors[i]);if(x<d){best=i;d=x;}}return best;}
function pointDist(p,a,b){let dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy,t=l?clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/l,0,1):0;return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);}
function rdp(a,t){if(a.length<3)return a;let keep=new Uint8Array(a.length);keep[0]=keep[a.length-1]=1;let stack=[[0,a.length-1]];while(stack.length){let [s,e]=stack.pop(),max=t,idx=-1;for(let i=s+1;i<e;i++){let d=pointDist(a[i],a[s],a[e]);if(d>max){max=d;idx=i;}}if(idx>=0){keep[idx]=1;stack.push([s,idx],[idx,e]);}}return a.filter((_,i)=>keep[i]);}
function simplifyLoop(a,t){if(a.length<5)return a;let far=1,d=0;for(let i=1;i<a.length;i++){let x=(a[i][0]-a[0][0])**2+(a[i][1]-a[0][1])**2;if(x>d){d=x;far=i;}}let b=rdp(a.slice(0,far+1),t).slice(0,-1).concat(rdp(a.slice(far).concat([a[0]]),t).slice(0,-1));return b.length>=3?b:a;}
function area(a){let s=0;for(let i=0;i<a.length;i++){let p=a[i],q=a[(i+1)%a.length];s+=p[0]*q[1]-q[0]*p[1];}return s/2;}

function flatPalette(histogram, maxColors) {
  const total = histogram.reduce((sum, bucket) => sum + bucket[3], 0);
  const ranked = histogram.slice().sort((a, b) => b[3] - a[3]);
  const colors = [];
  const mergeDistance = 27 ** 2;
  let covered = 0;

  for (const bucket of ranked) {
    if (colors.some(color => dist(color, bucket) <= mergeDistance)) {
      covered += bucket[3];
    } else if (colors.length < maxColors && bucket[3] >= Math.max(4, total * .009)) {
      colors.push(bucket.slice(0, 3));
      covered += bucket[3];
    }
  }

  // Small captions can occupy less than 1% of a large, solid canvas.
  if (colors.length === 1) {
    const ink = ranked.find(bucket => bucket[3] >= 4 && dist(bucket, colors[0]) > 65 ** 2);
    if (ink) colors.push(ink.slice(0, 3));
  }

  // Anti-aliased and compressed edge pixels are assigned to the solid inks.
  // Images with broader tonal variation continue through full quantization.
  return covered >= total * .91 ? colors : null;
}

function averagedPoint(points, index, radius) {
  let x = 0, y = 0, weight = 0;
  const count = points.length;
  for (let offset = -radius; offset <= radius; offset++) {
    const point = points[(index + offset + count) % count];
    const sampleWeight = radius + 1 - Math.abs(offset);
    x += point[0] * sampleWeight;
    y += point[1] * sampleWeight;
    weight += sampleWeight;
  }
  return [x / weight, y / weight];
}

function direction(from, to) {
  const x = to[0] - from[0], y = to[1] - from[1];
  const length = Math.hypot(x, y) || 1;
  return [x / length, y / length];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1];
}


function cubicPoint(curve, t) {
  const s = 1 - t;
  const weights = [s ** 3, 3 * s * s * t, 3 * s * t * t, t ** 3];
  return curve.reduce(([x, y], point, i) => [x + weights[i] * point[0], y + weights[i] * point[1]], [0, 0]);
}

function fitSpan(points, first, last, start, end, tolerance, output) {
  const a = points[first], b = points[last];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const chord = direction(a, b);
  const parameters = [0];
  let perimeter = 0;
  let linear = true;

  for (let i = first + 1; i <= last; i++) {
    const p = points[i - 1], q = points[i];
    perimeter += Math.hypot(q[0] - p[0], q[1] - p[1]);
    parameters.push(perimeter);
    if (linear && pointDist(q, a, b) > tolerance * .62) linear = false;
  }

  if (last - first <= 1 || (linear && dot(start, chord) > .96 && dot(end, chord) > .96)) {
    output.push({ line: b });
    return;
  }

  let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
  for (let i = first + 1; i < last; i++) {
    const t = parameters[i - first] / perimeter;
    const s = 1 - t;
    const weightA = 3 * s * s * t, weightB = 3 * s * t * t;
    const u = [start[0] * weightA, start[1] * weightA];
    const v = [-end[0] * weightB, -end[1] * weightB];
    const base = cubicPoint([a, a, b, b], t);
    const residual = [points[i][0] - base[0], points[i][1] - base[1]];
    c00 += dot(u, u);
    c01 += dot(u, v);
    c11 += dot(v, v);
    x0 += dot(u, residual);
    x1 += dot(v, residual);
  }

  const determinant = c00 * c11 - c01 * c01;
  let lead = determinant > 1e-9 ? (x0 * c11 - x1 * c01) / determinant : -1;
  let trail = determinant > 1e-9 ? (c00 * x1 - c01 * x0) / determinant : -1;
  if (lead <= 0 || trail <= 0 || lead > perimeter || trail > perimeter) lead = trail = length / 3;
  const curve = [
    a, [a[0] + start[0] * lead, a[1] + start[1] * lead],
    [b[0] - end[0] * trail, b[1] - end[1] * trail], b
  ];

  let largest = tolerance ** 2;
  let split = -1;
  for (let i = first + 1; i < last; i++) {
    const t = parameters[i - first] / perimeter;
    // Nearby parameters prevent harmless changes in sampling speed from
    // making an otherwise accurate curve split into extra anchors.
    const error = Math.min(...[-.035, 0, .035].map(offset => {
      const sample = cubicPoint(curve, clamp(t + offset, 0, 1));
      return (points[i][0] - sample[0]) ** 2 + (points[i][1] - sample[1]) ** 2;
    }));
    if (error > largest) {
      largest = error;
      split = i;
    }
  }
  if (split < 0) {
    output.push({ curve });
    return;
  }

  const stride = Math.max(1, Math.min(5, split - first, last - split));
  const tangent = direction(points[split - stride], points[split + stride]);
  fitSpan(points, first, split, start, tangent, tolerance, output);
  fitSpan(points, split, last, tangent, end, tolerance, output);
}

function fitContour(points, detail, smooth, preserve, flat, illustration = false) {
  const count = points.length;
  const amount = smooth / 100;
  const size = Math.sqrt(Math.abs(area(points)));
  const adaptiveRadius = illustration ? Math.min(10, 3 + count / 100) : flat ? Math.min(24, 1 + size * .10) : Math.min(12, 1 + size * .05);
  const radius = Math.min(Math.floor((count - 1) / 5), Math.round(amount * adaptiveRadius));
  const filtered = radius ? points.map((_, i) => averagedPoint(points, i, radius)) : points;
  const pointText = point => point.map(value => Number(value.toFixed(2))).join(' ');

  if (!smooth || count < 12) {
    const vertices = simplifyLoop(filtered, .32 + (100 - detail) * .014);
    return { d: 'M' + vertices.map(pointText).join('L') + 'Z', anchors: vertices.length };
  }

  const window = Math.max(2, Math.min(14, radius + 3, Math.floor(count / 8)));
  const at = index => points[(index + count) % count];
  const isCorner = (i, span) => dot(direction(at(i - span), at(i)), direction(at(i), at(i + span)));
  const scores = points.map((_, i) => preserve ? Math.max(isCorner(i, window), isCorner(i, window * 2)) : 1);
  const corners = [];
  for (let i = 0; i < count; i++) {
    if (scores[i] > .39) continue;
    let strongest = true;
    for (let j = -window; j <= window; j++) {
      const neighbor = (i + j + count) % count;
      if (scores[neighbor] < scores[i] || (scores[neighbor] === scores[i] && neighbor < i)) {
        strongest = false;
        break;
      }
    }
    if (strongest) corners.push(i);
  }

  // Use actual corner vertices and blend out toward the denoised contour.
  for (const i of corners) {
    for (let j = -radius; j <= radius; j++) {
      const index = (i + j + count) % count;
      const weight = 1 - Math.abs(j) / Math.max(1, radius);
      filtered[index] = filtered[index].map((value, axis) => value + (points[index][axis] - value) * weight);
    }
  }

  const start = corners[0] ?? 0;
  const offsets = new Set(corners.map(index => (index - start + count) % count));
  const breaks = [...new Set([0, ...offsets, Math.floor(count / 3), Math.floor(count * 2 / 3), count])].sort((a, b) => a - b);
  const closed = filtered.slice(start).concat(filtered.slice(0, start), [filtered[start]]);
  const tolerance = illustration ? .28 + (100 - detail) * .01 + amount * .32 : .32 + (100 - detail) * .011 + amount ** 2 * Math.min(flat ? 2.2 : 1.35, size * .018);
  const commands = [];
  const sampleSpan = Math.max(2, Math.min(14, radius + 2));

  for (let i = 1; i < breaks.length; i++) {
    const first = breaks[i - 1], last = breaks[i];
    const step = Math.min(sampleSpan, last - first);
    const sample = index => closed[(index + count) % count];
    const incoming = offsets.has(first) ? direction(sample(first), sample(first + step))
      : direction(sample(first - sampleSpan), sample(first + sampleSpan));
    const outgoing = offsets.has(last % count) ? direction(sample(last - step), sample(last))
      : direction(sample(last - sampleSpan), sample(last + sampleSpan));
    fitSpan(closed, first, last, incoming, outgoing, tolerance, commands);
  }

  return {
    d: 'M' + pointText(closed[0]) + commands.map(command => command.line
      ? 'L' + pointText(command.line) : 'C' + command.curve.slice(1).map(pointText).join(' ')).join('') + 'Z',
    anchors: commands.length
  };
}

function detectBackground(data, width, height, tolerance) {
  const corners = [0, width - 1, width * (height - 1), width * height - 1]
    .filter(index => data[index * 4 + 3] >= 128)
    .map(index => Array.from(data.subarray(index * 4, index * 4 + 3)));
  const limit = tolerance ** 2 * 3;
  const background = corners.find(color => corners.filter(other => dist(color, other) <= limit).length >= 3);
  return background ?? null;
}

function edgeBackground(data, width, height, background, tolerance) {
  const count = width * height;
  const blocked = new Uint8Array(count);
  const seen = new Uint8Array(count);
  const queue = new Int32Array(count);
  const limit = tolerance ** 2 * 3;
  let head = 0, tail = 0;

  function visit(index) {
    if (seen[index]) return;
    seen[index] = 1;
    const offset = index * 4;
    const difference = (data[offset] - background[0]) ** 2
      + (data[offset + 1] - background[1]) ** 2
      + (data[offset + 2] - background[2]) ** 2;
    if (data[offset + 3] < 128 || difference <= limit) {
      blocked[index] = 1;
      queue[tail++] = index;
    }
  }

  for (let x = 0; x < width; x++) {
    visit(x);
    visit((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    visit(y * width);
    visit(y * width + width - 1);
  }
  while (head < tail) {
    const index = queue[head++];
    const x = index % width;
    if (x > 0) visit(index - 1);
    if (x + 1 < width) visit(index + 1);
    if (index >= width) visit(index - width);
    if (index + width < count) visit(index + width);
  }

  return blocked;
}

function colorKey(r, g, b) {
  return ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
}

function histogramFor(data, blocked) {
  const buckets = new Map();
  for (let i = 0; i < data.length / 4; i++) {
    const offset = i * 4;
    if (data[offset + 3] < 128 || blocked?.[i]) continue;
    const r = data[offset], g = data[offset + 1], b = data[offset + 2];
    const key = colorKey(r, g, b);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket[0] += r;
      bucket[1] += g;
      bucket[2] += b;
      bucket[3]++;
    } else {
      buckets.set(key, [r, g, b, 1]);
    }
  }
  return Array.from(buckets.values(), ([r, g, b, count]) => [r / count, g / count, b / count, count]);
}

// Weight distance as well as coverage. A small dark line on a saturated
// fill needs its own ink even when most of the canvas is white.
// Learn paint colors from uniform interiors. A resampled edge can contain
// dozens of frequent shades without any of them being a separate fill.
function interiorInks(data, width, height, blocked, histogram, limit) {
  const skip = new Uint8Array(width * height).fill(1);
  let count = 0, visible = 0;
  const offsets = [-2, 2, -2 * width, 2 * width];
  for (let i = 0; i < skip.length; i++) {
    const p = i * 4;
    if (blocked?.[i] || data[p+3] < 128) continue;
    visible++;
    if (i < 2*width || i >= skip.length-2*width || i%width < 2 || i%width >= width-2) continue;
    let flat = true;
    for (const d of offsets) {
      const q = p + d*4;
      if (blocked?.[i+d] || data[q+3] < 128 ||
          Math.abs(data[p]-data[q]) + Math.abs(data[p+1]-data[q+1]) + Math.abs(data[p+2]-data[q+2]) > 15) {
        flat = false;
        break;
      }
    }
    if (flat) { skip[i] = 0; count++; }
  }
  if (count < visible * .65) return null;
  const solids = histogramFor(data, skip).filter(c => c[3] >= 6);
  if (solids.length < 2 || solids.length > limit*2) return null;
  const inks = illustrationPalette(solids, limit);
  // A straight, uniform line between matching fills is also a paint sample.
  const lines = new Uint8Array(skip.length).fill(1);
  for (let y=5; y<height-5; y++) {
    for (let i=y*width+5; i<(y+1)*width-5; i++) {
      if (!skip[i] || blocked?.[i] || data[4*i+3]<128) continue;
      for (const d of [1,width]) {
        const n = d === 1 ? width : 1;
        const a = 4*(i-4*n), b = 4*(i+4*n), p = 4*i;
        if (Math.abs(data[a]-data[b])+Math.abs(data[a+1]-data[b+1])+Math.abs(data[a+2]-data[b+2])>12 ||
            Math.abs(data[p]-data[a])+Math.abs(data[p+1]-data[a+1])+Math.abs(data[p+2]-data[a+2])<90) continue;
        // Reject smooth intensity ramps along a resampled contour.
        if (Math.abs(data[p-4*n]-data[a])+Math.abs(data[p+4*n]-data[b])>12) continue;
        let steady = true;
        for (let k=-5; k<=5; k++) {
          const q = p+4*k*d;
          if (data[q]!==data[p] || data[q+1]!==data[p+1] || data[q+2]!==data[p+2] || data[q+3]<128) {
            steady = false;
            break;
          }
        }
        if (steady) { lines[i]=0; break; }
      }
    }
  }
  const lineColors = histogramFor(data,lines).filter(c=>c[3]>=16).sort((a,b)=>b[3]-a[3]);
  for (const color of lineColors) {
    if (inks.length >= limit) break;
    if (inks.every(c=>dist(c,color)>35**2)) inks.push(color.slice(0,3));
  }
  // Retain a midtone for fine neutral outlines with no broad interior.
  const gray = histogram.filter(c => c[0] >= 62 && c[0] <= 98 &&
    Math.max(c[0],c[1],c[2])-Math.min(c[0],c[1],c[2]) < 8).sort((a,b)=>b[3]-a[3])[0];
  if (lineColors.every(c => c[0] > 120) && gray && gray[3] >= 20 && inks.length < limit && inks.every(c=>dist(c, gray)>40**2))
    inks.push(gray.slice(0,3));
  // Keep accent colors that cannot be explained by blending two fills.
  for (const sample of histogram.slice().sort((a,b)=>b[3]-a[3])) {
    if (inks.length >= limit || sample[3] < 12) break;
    if (inks.some(a => dist(a,sample) < 32**2 || inks.some(b => {
      const span = dist(a,b);
      if (!span) return false;
      const t = (span + dist(a,sample) - dist(b,sample)) / (2*span);
      return t > 0 && t < 1 && dist(a,sample) - t*t*span < 36**2;
    }))) continue;
    inks.push(sample.slice(0,3));
  }
  return inks;
}

function reduceFringes(labels, width, height, palette, data) {
  const result = labels.slice();
  const offsets = [-3,3,-3*width,3*width];
  for (let y=3; y<height-3; y++) {
    for (let i=y*width+3; i<(y+1)*width-3; i++) {
      const c = labels[i];
      if (c < 0 || labels[i-1] === c && labels[i+1] === c &&
          labels[i-width] === c && labels[i+width] === c) continue;
      const p = i*4, rgb = [data[p],data[p+1],data[p+2]];
      if (dist(rgb,palette[c]) < 14**2) continue;
      for (const d of offsets) {
        const a = labels[i-d], b = labels[i+d];
        if (a < 0 || b < 0 || a === b || c === a || c === b) continue;
        const span = dist(palette[a],palette[b]);
        const da = dist(rgb,palette[a]), db = dist(rgb,palette[b]);
        const t = (span + da - db)/(2*span);
        if (t > 0 && t < 1 && da-t*t*span < 19**2) {
          result[i] = da < db ? a : b;
          break;
        }
      }
    }
  }
  return result;
}

function illustrationPalette(histogram, limit) {
  const ranked = histogram.slice().sort((a, b) => b[3] - a[3]);
  const centers = [ranked[0].slice(0, 3)];
  const distances = new Float64Array(ranked.length).fill(Infinity);
  while (centers.length < limit) {
    const last = centers[centers.length - 1];
    let best = -1, score = 0;
    for (let i = 0; i < ranked.length; i++) {
      const bucket = ranked[i];
      const distance = Math.min(distances[i], dist(last, bucket));
      distances[i] = distance;
      // Avoid allocating inks to tiny compression shifts around solid colors.
      if (distance < 21 ** 2 || (bucket[3] < 3 && distance < 64 ** 2)) continue;
      const priority = distance * Math.sqrt(bucket[3]);
      if (priority > score) {
        best = i;
        score = priority;
      }
    }
    if (best < 0) break;
    centers.push(ranked[best].slice(0, 3));
  }
  return centers;
}

function illustrationInk(sample, palette) {
  const neutral = Math.max(...sample) - Math.min(...sample) < 10;
  let best = 0, minimum = Infinity;
  for (let i = 0; i < palette.length; i++) {
    const color = palette[i];
    const chroma = Math.max(...color) - Math.min(...color);
    const error = dist(sample, color) + (neutral ? 16 * chroma * chroma : 0);
    if (error < minimum) {
      minimum = error;
      best = i;
    }
  }
  return best;
}

// At a boundary between two solid colors, antialiasing creates intermediate
// shades. Collapse those shades only when both endpoint colors are present
// on opposite sides. A thin stroke has similar colors on both sides.
function resolveIllustrationEdges(labels, width, height, palette) {
  const resolved = labels.slice();
  const steps = [1, width, width + 1, width - 1];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const current = labels[i];
      if (current < 0) continue;
      if (labels[i - 1] === current && labels[i + 1] === current &&
          labels[i - width] === current && labels[i + width] === current) continue;
      // Keep the end of a one-pixel stroke that meets a different fill.
      const horizontal = labels[i - 1] === current || labels[i + 1] === current;
      const vertical = labels[i - width] === current || labels[i + width] === current;
      if (horizontal && labels[i - width] === labels[i + width]) continue;
      if (vertical && labels[i - 1] === labels[i + 1]) continue;
      let widest = 0, replacement = current;
      for (const step of steps) {
        // Compare opposite samples at one and two pixels. On diagonal
        // strokes the edge pixel may be separated from the core by a shade.
        for (let left = 1; left <= 2; left++) {
          for (let right = 1; right <= 2; right++) {
            if ((left === 2 || right === 2) && (x < 2 || y < 2 || x + 2 >= width || y + 2 >= height)) continue;
            const a = labels[i - left * step], b = labels[i + right * step];
            if (left === 2 && labels[i - step] === current) continue;
            if (right === 2 && labels[i + step] === current) continue;
            if (a < 0 || b < 0 || a === b || current === a || current === b) continue;
            const span = dist(palette[a], palette[b]);
            if (span <= widest || span < 42 ** 2) continue;
            const da = dist(palette[current], palette[a]);
            const db = dist(palette[current], palette[b]);
            const t = (span + da - db) / (2 * span);
            if (t <= 0 || t >= 1 || da - t * t * span > 18 ** 2) continue;
            widest = span;
            replacement = da < db ? a : b;
          }
        }
      }
      resolved[i] = replacement;
    }
  }
  return resolved;
}

// Use nearby solid areas to distinguish blended edge pixels from ink.
// Pixels along a hairline have only one surrounding fill, while a silhouette
// has two. Use the strongest local contrast to recover the hairline.
function consolidateInk(labels, width, height, palette) {
  const solid = new Uint8Array(labels.length);
  const thin = new Uint8Array(labels.length);
  const result = labels.slice();
  const distance = palette.map(a => palette.map(b => dist(a, b)));
  let support = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let i = y * width + 1; i < (y + 1) * width - 1; i++) {
      const c = labels[i];
      if (c < 0) continue;
      if (labels[i - 1] === c && labels[i + 1] === c &&
          labels[i - width] === c && labels[i + width] === c) {
        solid[i] = 1;
        support++;
      }
    }
  }
  if (support < labels.length * .45) return labels;
  for (let y = 3; y < height - 3; y++) {
    for (let i = y * width + 3; i < (y + 1) * width - 3; i++) {
      const c = labels[i];
      if (solid[i] || c < 0) continue;
      let fill = -1, nearest = Infinity;
      for (let row = i - 3 * width; row <= i + 3 * width; row += width) {
        for (let j = row - 3; j <= row + 3; j++) {
          if (!solid[j]) continue;
          const error = distance[c][labels[j]];
          if (error < nearest) {
            fill = labels[j];
            nearest = error;
          }
        }
      }
      if (fill < 0) continue;
      if (nearest < 24 ** 2) {
        result[i] = fill;
        continue;
      }
      let contrast = nearest, blended = false;
      for (let row = i - 3 * width; row <= i + 3 * width; row += width) {
        for (let j = row - 3; j <= row + 3; j++) {
          const other = labels[j];
          if (other < 0 || other === fill) continue;
          const span = distance[fill][other];
          if (span < nearest) continue;
          const t = (span + nearest - distance[c][other]) / (2 * span);
          if (t <= 0 || t > 1 || nearest - t * t * span > 29 ** 2) continue;
          if (solid[j]) blended = true;
          contrast = Math.max(contrast, span);
        }
      }
      // A steady run terminating at a different fill is a real stroke.
      const horizontal = labels[i - width] === labels[i + width] &&
        ((labels[i - 1] === c && labels[i - 2] === c) || (labels[i + 1] === c && labels[i + 2] === c));
      const vertical = labels[i - 1] === labels[i + 1] &&
        ((labels[i - width] === c && labels[i - 2 * width] === c) ||
         (labels[i + width] === c && labels[i + 2 * width] === c));
      if (!horizontal && !vertical && (blended || nearest < .16 * contrast)) result[i] = fill;
      else thin[i] = 1;
    }
  }

  // Give each connected thin stroke a consistent ink. A lower luminance
  // percentile keeps the core shade on dark strokes with pale edge pixels.
  const queue = new Int32Array(labels.length);
  const histogram = new Uint32Array(palette.length);
  const order = palette.map((_, i) => i).sort((a,b) =>
    palette[a][0] + 2 * palette[a][1] + palette[a][2] -
    palette[b][0] - 2 * palette[b][1] - palette[b][2]);
  const steps = [-width-1, -width, -width+1, -1, 1, width-1, width, width+1];
  for (let i = 0; i < thin.length; i++) {
    if (!thin[i]) continue;
    let size = 1;
    queue[0] = i;
    thin[i] = 0;
    histogram.fill(0);
    for (let k = 0; k < size; k++) {
      const index = queue[k];
      histogram[labels[index]]++;
      for (const step of steps) {
        const j = index + step;
        if (!thin[j] || distance[labels[index]][labels[j]] > 190 ** 2) continue;
        thin[j] = 0;
        queue[size++] = j;
      }
    }
    if (size < 3) continue;
    let rank = Math.ceil(size * .23);
    const ink = order.find(label => (rank -= histogram[label]) <= 0);
    for (let k = 0; k < size; k++) result[queue[k]] = ink;
  }
  return result;
}

// WebP and JPEG can shift hue along a boundary even when there are
// just two flat fills. Identify those fills from pixels inside each region.
function refineIllustration(labels, width, height, palette) {
  const area = new Uint32Array(palette.length);
  const interior = new Uint32Array(palette.length);
  const offsets = [-width - 1, -width, -width + 1, -1, 1, width - 1, width, width + 1];
  for (let i = 0; i < labels.length; i++) {
    const c = labels[i];
    if (c < 0) continue;
    area[c]++;
    if (labels[i - 1] === c && labels[i + 1] === c &&
        labels[i - width] === c && labels[i + width] === c) interior[c]++;
  }
  const fills = palette.map((_, i) => i).filter(i => interior[i] >= 6 && interior[i] > area[i] * .12);
  if (!fills.length) return labels;
  const result = labels.slice();
  const distances = palette.map(a => palette.map(b => dist(a, b)));
  const strong = new Set(fills);
  const counts = new Uint8Array(palette.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x, c = labels[i];
      if (c < 0 || strong.has(c)) continue;
      counts.fill(0);
      let first = -1, second = -1;
      for (let row = Math.max(0, y - 2); row <= Math.min(height - 1, y + 2); row++) {
        for (let col = Math.max(0, x - 2); col <= Math.min(width - 1, x + 2); col++) {
          const value = labels[row * width + col];
          if (value < 0) continue;
          counts[value]++;
          if (!strong.has(value) || first === value) continue;
          if (first < 0 || counts[value] > counts[first]) {
            second = first;
            first = value;
          } else if (second < 0 || counts[value] > counts[second]) second = value;
        }
      }
      if (first < 0) continue;
      const nearest = second >= 0 && distances[c][second] < distances[c][first] ? second : first;
      const straight = [1, -1, width, -width].some(step =>
        labels[i + step] === c && labels[i + 2 * step] === c && labels[i + 3 * step] === c);
      if (straight && counts[c] >= 3 && counts[second] >= 2 && distances[c][nearest] > 58 ** 2) continue;
      const chroma = Math.max(...palette[c]) - Math.min(...palette[c]);
      const fringe = chroma > 20 && distances[c][nearest] < 58 ** 2;
      if (fringe || (distances[c][nearest] < 42 ** 2 && counts[c] < 5)) {
        result[i] = nearest;
        continue;
      }
      if (second < 0 || counts[second] < 2 || (counts[c] >= 5 && chroma < 20)) continue;
      const span = distances[first][second];
      const a = distances[c][first], b = distances[c][second];
      const mix = (a + span - b) / (2 * span);
      if (mix >= -.08 && mix <= 1.08 && a - mix * mix * span < 80 ** 2) result[i] = nearest;
    }
  }

  // Remove tiny fragments before fitting. A diagonal run has support on
  // opposite sides and stays intact even when it's only one pixel wide.
  const cleaned = result.slice();
  for (let y = 1; y < height - 1; y++) {
    for (let i = y * width + 1; i < (y + 1) * width - 1; i++) {
      const c = result[i];
      if (c < 0 || (result[i-1] === c && result[i+1] === c)) continue;
      counts.fill(0);
      let majority = c;
      for (const offset of offsets) {
        const neighbor = result[i + offset];
        if (neighbor < 0) continue;
        counts[neighbor]++;
        if (counts[neighbor] > counts[majority]) majority = neighbor;
      }
      if (counts[c] <= 1 && counts[majority] >= 6) {
        const end = offsets.some(step => result[i + step] === c && result[i + 2 * step] === c);
        if (!end) cleaned[i] = majority;
      }
    }
  }
  unifyLineInks(cleaned, width, height, palette);
  // Absorb residual islands into the closest neighboring ink. Keep
  // isolated dots with clear contrast, including eyes and punctuation.
  const seen = new Uint8Array(labels.length);
  const island = new Int32Array(labels.length);
  for (let i = 0; i < cleaned.length; i++) {
    const c = cleaned[i];
    if (c < 0 || seen[i]) continue;
    let size = 1, target = c, error = Infinity;
    island[0] = i;
    seen[i] = 1;
    for (let k = 0; k < size; k++) {
      const index = island[k];
      for (const step of offsets) {
        const j = index + step;
        if (j < 0 || j >= cleaned.length || Math.abs(index % width - j % width) > 1) continue;
        const other = cleaned[j];
        if (other < 0) continue;
        if (other === c) {
          if (!seen[j]) {
            seen[j] = 1;
            island[size++] = j;
          }
        } else if (distances[c][other] < error) {
          target = other;
          error = distances[c][other];
        }
      }
    }
    if (size <= 6 && error < 125 ** 2) {
      for (let k = 0; k < size; k++) cleaned[island[k]] = target;
    }
  }
  return cleaned;
}

// Fit the two sides of a narrow, open contour together. Closed rings,
// branching outlines and tapered shapes stay on the filled-path route.
// Recover straight rules and right-angle connectors from their center
// samples. Ignore the end cap pixels when finding the line's position.
function alignedStroke(axis, weight) {
  if (axis.length < 22) return null;
  const last = axis.length - 1;
  const start = axis[0], end = axis[last];
  const round = value => Number(value.toFixed(2));
  const stroke = points => ({
    d: 'M' + points.map(point => point.map(round).join(' ')).join('L'),
    weight: round(weight), anchors: points.length
  });
  for (const fixed of [0, 1]) {
    const along = 1 - fixed;
    if (Math.abs(start[along] - end[along]) < 18) continue;
    let sum = 0;
    for (let i = 3; i <= last - 3; i++) sum += axis[i][fixed];
    const mean = sum / (axis.length - 6);
    if (axis.every((p, i) => Math.abs(p[fixed] - mean) <= (i < 3 || last - i < 3 ? 2.2 : 1.15))) {
      const a = start.slice(), b = end.slice();
      a[fixed] = b[fixed] = mean;
      return stroke([a, b]);
    }
    if (Math.abs(start[fixed] - end[fixed]) < 12) continue;
    const a = axis[6][fixed], b = axis[last - 6][along];
    if (!axis.every(p => Math.min(Math.abs(p[fixed] - a), Math.abs(p[along] - b)) <= 2)) continue;
    const from = start.slice(), to = end.slice();
    from[fixed] = a;
    to[along] = b;
    const corner = from.slice();
    corner[along] = b;
    return stroke([from, corner, to]);
  }
  return null;
}

function connectCap(line, end, neighbor, ink, raster) {
  const { labels, width, height, base } = raster;
  const origin = line[end];
  const tangent = direction(line[neighbor], origin);
  let best = 2.25;
  for (let y = Math.max(0, origin[1] - 2); y <= Math.min(height - 1, origin[1] + 1); y++) {
    for (let x = Math.max(0, origin[0] - 2); x <= Math.min(width - 1, origin[0] + 1); x++) {
      const other = labels[y * width + x];
      if (other < 0 || other === ink || other === base) continue;
      const dx = x + .5 - origin[0], dy = y + .5 - origin[1];
      const along = dx * tangent[0] + dy * tangent[1];
      const across = Math.abs(dx * tangent[1] - dy * tangent[0]);
      if (along < -.25 || along + across >= best || across > 1.35) continue;
      best = along + across;
      line[end] = [x + .5, y + .5];
    }
  }
}

function centerStroke(points, smooth, detail, ink, raster) {
  const count = points.length;
  if (count < 40 || !smooth) return null;
  const coverage = area(points);
  if (coverage <= 0 || coverage > count * 1.5) return null;
  function farthest(start) {
    const [x, y] = points[start];
    let best = start, distance = 0;
    for (let i = 0; i < count; i++) {
      const d = (points[i][0] - x) ** 2 + (points[i][1] - y) ** 2;
      if (d > distance) {
        best = i;
        distance = d;
      }
    }
    return best;
  }
  // On a hooked line the tip can lie closer than the bend. Locate caps
  // where both sides of the contour run back in the same direction.
  function capScore(i) {
    let score = 0;
    for (const span of [3, 6, 9]) {
      const p = points[(i + span) % count], q = points[(i + count - span) % count];
      score += Math.hypot(p[0] - q[0], p[1] - q[1]);
    }
    return score;
  }
  let a = farthest(0), b = farthest(a);
  if (Math.abs(Math.abs(a - b) - count / 2) > 3) {
    let lowest = Infinity;
    for (let i = 0; i < count / 2; i++) {
      const score = capScore(i) + capScore(i + count / 2);
      if (score < lowest) {
        lowest = score;
        a = i;
        b = i + count / 2;
      }
    }
  }
  const forward = (b - a + count) % count;
  const backward = count - forward;
  if (Math.abs(forward - backward) > Math.max(6, count * .045)) return null;
  const steps = count / 2;
  const axis = [];
  let wideSamples = 0;
  for (let i = 0; i <= steps; i++) {
    const p = points[(a + Math.round(i * forward / steps)) % count];
    const q = points[(a - Math.round(i * backward / steps) + count) % count];
    const gap = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (gap > 5) wideSamples++;
    if (gap > 8 || wideSamples > steps * .08) return null;
    axis.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]);
  }
  const span = Math.abs(points[a][0] - points[b][0]) + Math.abs(points[a][1] - points[b][1]);
  if (span > 0 && coverage / span <= 2.8 && coverage / span >= .6) {
    const aligned = alignedStroke(axis, coverage / span);
    if (aligned) return aligned;
  }
  const radius = Math.min(Math.round(smooth * .135), Math.floor(steps / 6));
  const line = axis.map((p, i) => averagedPoint(axis, i, Math.min(i, steps - i, radius)));
  let length = 0;
  for (let i = 1; i < steps; i++) {
    length += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    if (i >= 5 && i <= steps - 5 && dot(direction(line[i - 5], line[i]), direction(line[i], line[i + 5])) < .48) return null;
  }
  const weight = coverage / length;
  if (weight < .6 || weight > 2.8) return null;
  const first = 0, last = steps;
  connectCap(line, first, 5, ink, raster);
  connectCap(line, last, steps - 5, ink, raster);
  const commands = [];
  fitSpan(line, first, last, direction(line[first], line[first + 5]),
    direction(line[last - 5], line[last]), .42 + (100 - detail) * .01, commands);
  const pair = p => p.map(v => Number(v.toFixed(2))).join(' ');
  const d = 'M' + pair(line[first]) + commands.map(command => command.line
    ? 'L' + pair(command.line) : 'C' + command.curve.slice(1).map(pair).join(' ')).join('');
  return { d, weight: Number(weight.toFixed(2)), anchors: commands.length + 1 };
}

// At a T junction the neighboring stroke shrinks back to its centerline.
// Carry the straight segment to the middle of that stroke.
function junctionDepth(x, y, dx, dy, ink, raster) {
  const { labels, width, height, base } = raster;
  const maxDepth = 8;
  let depth = 0;
  while (x >= 0 && y >= 0 && x < width && y < height && depth <= maxDepth) {
    const c = labels[y * width + x];
    if (c === base || c < 0 || c === ink) break;
    depth++;
    x += dx;
    y += dy;
  }
  return depth <= maxDepth ? depth / 2 : 0;
}

// Assign contours to their connected region, so holes stay with their
// outer path while disjoint objects of the same color remain editable.
function illustrationRegions(labels, width, height, base, diagonal) {
  const ids = new Uint32Array(labels.length);
  const queue = new Int32Array(labels.length);
  const steps = [-1, 1, -width, width];
  if (diagonal) steps.push(-width-1, -width+1, width-1, width+1);
  let id = 0;
  for (let i = 0; i < labels.length; i++) {
    const c = labels[i];
    if (c < 0 || c === base || ids[i]) continue;
    ids[i] = ++id;
    queue[0] = i;
    let size = 1;
    for (let k = 0; k < size; k++) {
      const index = queue[k];
      for (const step of steps) {
        const j = index + step;
        if (labels[j] !== c || ids[j] || Math.abs(index % width - j % width) > 1) continue;
        ids[j] = id;
        queue[size++] = j;
      }
    }
  }
  return ids;
}

// Join adjacent shades on narrow lines only. Broad fills keep their
// own colors, including light backgrounds and low-contrast details.
function unifyLineInks(labels, width, height, palette) {
  const neutral = palette.map(rgb => Math.max(...rgb) - Math.min(...rgb) < 14);
  const thin = new Uint8Array(labels.length);
  const steps = [1, -1, width, -width, width+1, width-1, -width+1, -width-1];
  const light = index => labels[index] >= 0 && palette[labels[index]][0] > 190;
  for (let y = 1; y < height - 1; y++) {
    for (let i = y * width + 1; i < (y+1) * width - 1; i++) {
      const c = labels[i];
      if (!neutral[c] || palette[c][0] > 160) continue;
      const vertical = light(i - 3 * width) && light(i + 3 * width);
      const horizontal = i % width >= 3 && i % width < width - 3 && light(i - 3) && light(i + 3);
      if (vertical || horizontal) thin[i] = 1;
    }
  }
  const queue = new Int32Array(labels.length);
  const counts = new Uint32Array(palette.length);
  for (let i = 0; i < labels.length; i++) {
    if (!thin[i]) continue;
    thin[i] = 0;
    let size = 1;
    queue[0] = i;
    counts.fill(0);
    for (let k = 0; k < size; k++) {
      const index = queue[k];
      counts[labels[index]]++;
      for (const step of steps) {
        const j = index + step;
        if (!thin[j] || Math.abs(palette[labels[j]][0] - palette[labels[i]][0]) > 48) continue;
        thin[j] = 0;
        queue[size++] = j;
      }
    }
    if (size < 12) continue;
    const ink = counts.indexOf(Math.max(...counts));
    for (let k = 0; k < size; k++) labels[queue[k]] = ink;
  }
}

// Recover light, thin rules on white. Require a sustained neutral ridge
// between two white margins to avoid darkening pale blue fills or edges.
function recoverRules(labels, data, w, h, palette, limit) {
  const paper = palette.findIndex(c=>Math.min(...c)>246);
  if (paper<0 || w<12 || h<12) return;
  let ink = palette.findIndex(c=>c[0]>=145 && c[0]<=185 && Math.max(...c)-Math.min(...c)<10);
  if (ink<0 && palette.length>=limit) return;
  const neutral = i => {
    const p=i*4, g=data[p+1];
    return data[p+3]>=128 && g>=145 && g<=190 && Math.abs(data[p]-g)+Math.abs(data[p+2]-g)<9;
  };
  for (let y=5;y<h-5;y++) for (let i=y*w+5;i<(y+1)*w-5;i++) {
    if (labels[i]<0 || !neutral(i)) continue;
    for (const step of [w,1]) {
      const along=step===1?w:1;
      if (labels[i-5*step]!==paper || labels[i+5*step]!==paper ||
          !neutral(i-along) || !neutral(i+along) ||
          !neutral(i-3*along) || !neutral(i+3*along) || Math.abs(data[(i-3*along)*4+1]-data[(i+3*along)*4+1])>9) continue;
      const g=data[4*i+1];
      if (Math.min(...[-3,-2,2,3].map(k=>data[(i+step*k)*4+1]))<g-12) continue;
      if (g>Math.min(data[(i-step)*4+1],data[(i+step)*4+1])+12) continue;
      if (ink<0) ink=palette.push([g,g,g])-1;
      if (labels[i]===paper || palette[labels[i]][0]>140) labels[i]=ink;
      break;
    }
  }
}

function circularContour(points, left, top, right, bottom) {
  const cx=(left+right)/2, cy=(top+bottom)/2;
  const r=(right-left+bottom-top)/4;
  if (r<6 || Math.abs(right-left-bottom+top)>1) return null;
  let sum=0;
  for (const [x,y] of points) {
    const diff=Math.abs(Math.hypot(x-cx,y-cy)-r);
    if (diff>1.3) return null;
    sum+=diff;
  }
  if (sum>points.length*.48) return null;
  const k=+(r*.55228475).toFixed(3);
  return {anchors:4,d:`M${cx+r} ${cy}c0 ${k} ${k-r} ${r} ${-r} ${r}c${-k} 0 ${-r} ${k-r} ${-r} ${-r}c0 ${-k} ${r-k} ${-r} ${r} ${-r}c${k} 0 ${r} ${r-k} ${r} ${r}Z`};
}
function fitIllustration(points, detail, smooth, preserve, ink, raster) {
  let left = Infinity, top = Infinity, right = 0, bottom = 0;
  for (const [x, y] of points) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  if (smooth) {
    const circle = circularContour(points,left,top,right,bottom);
    if (circle) return circle;
  }
  // The contour encloses the full bounding box only for a rectangle.
  if (Math.abs(area(points)) === (right - left) * (bottom - top)) {
    if (smooth && area(points) > 0) {
      if (bottom - top <= 3 && right - left > 16) {
        const y = Math.floor((top + bottom) / 2);
        left -= junctionDepth(left - 1, y, -1, 0, ink, raster);
        right += junctionDepth(right, y, 1, 0, ink, raster);
      } else if (right - left <= 3 && bottom - top > 16) {
        const x = Math.floor((left + right) / 2);
        top -= junctionDepth(x, top - 1, 0, -1, ink, raster);
        bottom += junctionDepth(x, bottom, 0, 1, ink, raster);
      }
    }
    return { d: 'M' + left + ' ' + top + 'H' + right + 'V' + bottom + 'H' + left + 'Z', anchors: 4 };
  }
  // A diagonal hairline has two stair-stepped sides. Fit a single
  // constant-width strip when the entire contour follows the same axis.
  const dx = right - left, dy = bottom - top;
  if (smooth && area(points) > 0 && Math.min(dx, dy) >= 4 && Math.max(dx, dy) >= 16) {
    const cx = (left + right) / 2, cy = (top + bottom) / 2;
    const sign = points.reduce((sum, [x, y]) => sum + (x - cx) * (y - cy), 0) < 0 ? -1 : 1;
    const length = Math.hypot(dx - 1, dy - 1);
    const ux = (dx - 1) / length, uy = sign * (dy - 1) / length;
    const thickness = Math.abs(area(points)) / (length + 1);
    const deviation = thickness / 2 + .82;
    if (thickness <= 3 && points.every(([x, y]) => Math.abs((x - cx) * uy - (y - cy) * ux) <= deviation)) {
      const corners = [[-1,-1], [1,-1], [1,1], [-1,1]].map(([along, across]) => {
        const a = along * (length + 1) / 2, b = across * thickness / 2;
        return (cx + a * ux - b * uy).toFixed(2) + ' ' + (cy + a * uy + b * ux).toFixed(2);
      });
      return { d: 'M' + corners.join('L') + 'Z', anchors: 4 };
    }
  }
  return centerStroke(points, smooth, detail, ink, raster) || fitContour(points, detail, smooth, preserve, false, true);
}

function labelPixels(data, width, height, options) {
  const { remove, backgroundTolerance, colors, mono, threshold, preset } = options;
  const background = remove ? detectBackground(data, width, height, backgroundTolerance) : null;
  let histogram = histogramFor(data);
  if (!histogram.length) throw Error('This image contains no visible pixels.');

  const textInks = options.text && !mono
    ? textPalette(histogram, background || detectBackground(data, width, height, backgroundTolerance))
    : null;
  const flat = textInks || (preset === 'art' ? null : flatPalette(histogram, colors));
  const backgroundLabel = background && flat ? nearest(background, flat) : -1;
  const removeFlat = backgroundLabel >= 0 && dist(background, flat[backgroundLabel]) <= backgroundTolerance ** 2 * 3;
  const blocked = !mono && background && !removeFlat ? edgeBackground(data, width, height, background, backgroundTolerance) : null;
  if (blocked) histogram = histogramFor(data, blocked);
  if (!histogram.length) throw Error('No visible pixels remain. Try turning off background removal.');

  const illustration = preset === 'art' && !mono && !options.text;
  let palette;
  const interiors = illustration && options.smooth && interiorInks(data, width, height, blocked, histogram, colors);
  if (mono) palette = [[0, 0, 0], [255, 255, 255]];
  else if (illustration) palette = interiors || illustrationPalette(histogram, colors);
  else palette = flat && !blocked ? flat : paletteFor(histogram, colors);
  const labels = new Int16Array(width * height);
  labels.fill(-1);
  const lookup = new Map();
  for (let i = 0; i < labels.length; i++) {
    const offset = i * 4;
    if (data[offset + 3] < 128 || blocked?.[i]) continue;
    const r = data[offset], g = data[offset + 1], b = data[offset + 2];
    const key = mono ? (r<<16)|(g<<8)|b : colorKey(r, g, b);
    if (!lookup.has(key)) {
      const sample = [r, g, b];
      const label = mono ? (.2126 * r + .7152 * g + .0722 * b < threshold ? 0 : 1)
        : illustration ? illustrationInk(sample, palette) : nearest(sample, palette);
      const isBackground = mono
        ? background && label === (.2126*background[0]+.7152*background[1]+.0722*background[2]<threshold ? 0 : 1)
        : removeFlat && label === backgroundLabel;
      lookup.set(key, isBackground ? -1 : label);
    }
    labels[i] = lookup.get(key);
  }
  if (illustration) {
    const source = interiors ? reduceFringes(labels, width, height, palette, data) : labels;
    const edges = resolveIllustrationEdges(source, width, height, palette);
    const inks = options.smooth ? consolidateInk(edges, width, height, palette) : edges;
    const cleaned = options.smooth ? refineIllustration(inks, width, height, palette) : inks;
    if (interiors) recoverRules(cleaned,data,width,height,palette,colors);
    return { palette, labels: cleaned, illustration, interiors, flat: false };
  }
  return { palette, labels, flat: !!flat && !blocked };
}

// Sample ink coverage in a common grid so font size and position can vary.
function inkGrid(indices, stride, box) {
  const grid = new Float32Array(16 * 20);
  const sx = 16 / box.width, sy = 20 / box.height;
  for (const index of indices) {
    const left = (index % stride - box.x) * sx;
    const top = (Math.floor(index / stride) - box.y) * sy;
    const right = Math.min(16, left + sx), bottom = Math.min(20, top + sy);
    for (let y = Math.floor(top); y < bottom; y++) {
      for (let x = Math.floor(left); x < right; x++) {
        grid[y * 16 + x] += (Math.min(x + 1, right) - Math.max(x, left))
          * (Math.min(y + 1, bottom) - Math.max(y, top));
      }
    }
  }
  return grid;
}

function inkBounds(indices, stride) {
  let x = stride, y = Infinity, right = 0, bottom = 0;
  for (const index of indices) {
    const col = index % stride, row = Math.floor(index / stride);
    x = Math.min(x, col);
    y = Math.min(y, row);
    right = Math.max(right, col);
    bottom = Math.max(bottom, row);
  }
  return { x, y, width: right - x + 1, height: bottom - y + 1 };
}

function glyphCanvas() {
  const canvas = typeof OffscreenCanvas === 'function'
    ? new OffscreenCanvas(192, 192) : document.createElement('canvas');
  canvas.width = canvas.height = 192;
  return canvas.getContext('2d', { willReadFrequently: true });
}

const extraFonts = ["Roboto","Poppins","Sora","Playfair Display","Montserrat"];

function visibleInk(image) {
  const ink = [];
  for (let i = 3; i < image.data.length; i += 4) {
    if (image.data[i] >= 128) ink.push((i - 3) / 4);
  }
  return ink;
}

function bounds(image) {
  const ink = visibleInk(image);
  return ink.length ? inkBounds(ink, image.width) : null;
}

function template(image, letter, family, bold) {
  const ink = visibleInk(image);
  if (!ink.length) return null;
  const box = inkBounds(ink, image.width);
  return { family, bold, letter, height: box.height, ratio: box.width / box.height,
    grid: inkGrid(ink, image.width, box) };
}

function localAlphabet(ctx, samples) {
  const styles = [...samples];
  const families = ['Arial', 'Segoe UI', 'Times New Roman', 'Verdana', 'Georgia', ...extraFonts];
  for (const family of families) {
    for (const weight of [400, 700]) {
      const bold = weight === 700;
      if (samples.some(style => style[0].family === family && style[0].bold === bold)) continue;
      if (extraFonts.includes(family) && ctx.measureText) {
        const widths = ['serif', 'monospace'].map(fallback => {
          ctx.font = weight + ' 48px "' + family + '", ' + fallback;
          return ctx.measureText('Wim09').width;
        });
        if (widths[0] !== widths[1]) continue;
      }
      ctx.font = weight + ' 48px "' + family + '"';
      const alphabet = [];
      for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789') {
        ctx.clearRect(0, 0, 96, 96);
        ctx.fillText(letter, 12, 56);
        const glyph = template(ctx.getImageData(0, 0, 96, 96), letter, family, bold);
        if (glyph) alphabet.push(glyph);
      }
      if (alphabet.length) styles.push(alphabet);
    }
  }
  return styles;
}

// Estimate one font size per line. A small o and a capital O can have
// nearly identical normalized bitmaps but different heights on the baseline.
function matchLine(run, alphabet) {
  const candidates = run.map(part => {
    const choices = [];
    for (const glyph of alphabet) {
      if (part.dotted && !'ij'.includes(glyph.letter)) continue;
      const ratio = Math.abs(Math.log(part.width / part.height / glyph.ratio));
      if (ratio > .58) continue;
      let error = 0;
      for (let i = 0; i < glyph.grid.length; i++) error += Math.abs(part.grid[i] - glyph.grid[i]);
      const descender = 'gjpqy'.includes(glyph.letter);
      const baselinePenalty = part.descender === descender ? 0 : part.descender ? .11 : .045;
      const score = error / glyph.grid.length + ratio * .16 + baselinePenalty;
      choices.push({ match: glyph, score, scale: part.height / glyph.height });
    }
    return choices.sort((a, b) => a.score - b.score);
  });
  const scales = candidates.filter(c => c.length && c[0].score < .2)
    .map(c => c[0].scale).sort((a, b) => a - b);
  const scale = scales[Math.floor(scales.length / 2)];
  return candidates.map(choices => {
    let best = { score: 1 };
    for (const choice of choices) {
      const heightError = scale ? Math.abs(Math.log(choice.scale / scale)) : 0;
      const score = choice.score + .28 * Math.max(0, heightError - .055);
      if (score < best.score) best = { match: choice.match, score };
    }
    return best;
  });
}

// A pair of touching letters can be one connected region. Try cuts
// through thin joins and accept only if both halves fit the line's font.
function readJoined(part, width, alphabet, baseline, single) {
  if (part.width < 10 || part.width < part.height * .53 || single.score < .125) return single;
  const columns = new Uint32Array(part.width);
  for (const index of part.ink) columns[index % width - part.x]++;
  const cuts = [];
  const margin = Math.max(2, Math.floor(part.width * .19));
  for (let x = margin; x < part.width - margin; x++) {
    const count = columns[x] + columns[x - 1];
    if (count <= Math.max(6, part.height * .24)) cuts.push({ x, count });
  }
  cuts.sort((a, b) => a.count - b.count);
  let best = single;
  for (const cut of cuts.slice(0, 5)) {
    const halves = [[], []];
    for (const index of part.ink) halves[index % width < part.x + cut.x ? 0 : 1].push(index);
    if (halves.some(ink => ink.length < 6)) continue;
    const pair = halves.map(ink => {
      const box = inkBounds(ink, width);
      return { ...box, grid: inkGrid(ink, width, box), descender: box.y + box.height > baseline + part.height * .12 };
    });
    if (pair.some(box => box.height < part.height * .48)) continue;
    const [left, right] = matchLine(pair, alphabet);
    if (left.score > .18 || right.score > .18) continue;
    const score = (left.score + right.score) / 2 + .035;
    if (score < best.score) best = { score, match: { ...left.match, letter: left.match.letter + right.match.letter } };
  }
  return best;
}

// If almost all colors lie on one ink-to-paper gradient, treat shades
// along that gradient as coverage instead of separate contour layers.
function textPalette(histogram, background) {
  if (!background) return null;
  let ink, furthest = 0;
  for (const bucket of histogram) {
    const distance = dist(bucket, background);
    if (bucket[3] >= 3 && distance > furthest) {
      furthest = distance;
      ink = bucket.slice(0, 3);
    }
  }
  if (!ink || furthest < 900) return null;
  const delta = ink.map((value, i) => value - background[i]);
  let other = 0, total = 0;
  for (const bucket of histogram) {
    const t = clamp(delta.reduce((sum, d, i) => sum + d * (bucket[i] - background[i]), 0) / furthest, 0, 1);
    const projected = delta.map((d, i) => background[i] + d * t);
    if (dist(projected, bucket) > 24 ** 2) other += bucket[3];
    if (dist(bucket, background) > 24 ** 2) total += bucket[3];
  }
  return other <= total * .035 ? [background, ink] : null;
}

// Treat aligned components as one wordmark. Isolated shapes stay in the
// contour tracer, even when a symbol resembles a character.
function detectLines(parts, labels, width, palette, samples) {
  const lines = [];
  if (parts.length > 800) return lines;
  // Larger dots can be tall enough to pass the letter-size filter.
  for (const stem of parts) {
    if (stem.dotted || stem.width > stem.height * .45) continue;
    const dot = parts.find(p => !p.consumed && p.color === stem.color && p.bg === stem.bg &&
      p.height < stem.height * .42 && Math.abs(p.width - p.height) <= 3 &&
      Math.abs(p.x + p.width / 2 - stem.x - stem.width / 2) <= stem.width * .4 &&
      p.y + p.height < stem.y && stem.y - p.y - p.height <= stem.height * .4);
    if (!dot) continue;
    const ink = new Int32Array(stem.ink.length + dot.ink.length);
    ink.set(stem.ink);
    ink.set(dot.ink, stem.ink.length);
    Object.assign(stem, inkBounds(ink, width), { ink, dotted: true });
    dot.consumed = true;
  }
  const candidates = parts.filter(p => !p.consumed && p.width < p.height * 1.7);
  candidates.sort((a, b) => a.x - b.x);
  const used = new Set();
  let styles;
  for (const first of candidates) {
    if (used.has(first)) continue;
    const run = [first];
    for (const p of candidates) {
      const prev = run[run.length - 1];
      const gap = p.x - prev.x - prev.width;
      if (gap > first.height * .9) break;
      if (p === first || used.has(p) || p.x <= prev.x || gap < -first.height * .12) continue;
      if (p.color !== first.color || p.bg !== first.bg) continue;
      if (Math.abs(p.y + p.height - first.y - first.height) > first.height * .47) continue;
      if (p.height < first.height * .5 || p.height > first.height * 1.85) continue;
      run.push(p);
    }
    if (run.length < 2) continue;
    styles ??= localAlphabet(glyphCanvas(), samples);
    for (const p of run) p.grid ??= inkGrid(p.ink, width, p);
    const baseline = run.map(p => p.y + p.height).sort((a,b) => a-b)[Math.floor((run.length - 1) / 2)];
    for (const p of run) p.descender = p.y + p.height > baseline + first.height * .12;
    let best, bestAlphabet, lowest = Infinity;
    for (const alphabet of styles) {
      const matches = matchLine(run, alphabet);
      const cost = matches.reduce((sum, m) => sum + Math.min(.28, m.score), 0);
      if (cost < lowest) {
        lowest = cost;
        best = matches;
        bestAlphabet = alphabet;
      }
    }
    const limit = run.length === 2 ? .13 : .19;
    if (!best || lowest / run.length > limit + .06) continue;
    best = best.map((match, i) => readJoined(run[i], width, bestAlphabet, baseline, match));
    if (best.reduce((sum, m) => sum + Math.min(.28, m.score), 0) / run.length > limit) continue;
    const reliable = best.filter(m => m.match && m.score <= .21);
    if (reliable.length < Math.max(2, Math.ceil(run.length * .65))) continue;
    const left = first.x, top = Math.min(...run.map(p => p.y));
    const right = Math.max(...run.map(p => p.x + p.width));
    const bottom = Math.max(...run.map(p => p.y + p.height));
    let wording = '';
    for (let i = 0; i < run.length; i++) {
      const p = run[i], prev = run[i - 1];
      if (prev && p.x - prev.x - prev.width > first.height * .31) wording += ' ';
      let letter = best[i].match?.letter ?? '?';
      if (letter === 'I' || letter === 'l') {
        const mixed = best.some(m => /[a-km-z]/.test(m.match?.letter ?? ''));
        const followsCapital = i > 1 && /[A-Z]$/.test(wording);
        letter = mixed && i > 0 && !followsCapital ? 'l' : 'I';
      }
      wording += letter;
      used.add(p);
      for (const index of p.ink) labels[index] = p.bg;
    }
    const match = reliable[0].match;
    lines.push({ wording, family: match.family, bold: match.bold, color: hex(palette[first.color]),
      x: left, y: top, width: right - left, height: bottom - top });
  }
  return lines.sort((a, b) => a.y - b.y || a.x - b.x);
}

// Find connected ink before smoothing. Only replace shapes on a uniform
// surround, so removing the original strokes leaves a continuous background.
function cleanRegions(labels, width, height, palette, options) {
  const seen = new Uint8Array(labels.length);
  const queue = new Int32Array(labels.length);
  const parts = [];
  const dots = new Map();
  const noise = options.despeckle ? Math.round(9 * (options.smooth / 100) ** 2) : 0;
  const offsets = [-1, 1, -width, width];
  if (options.text) offsets.push(-width - 1, -width + 1, width - 1, width + 1);
  for (let start = 0; start < labels.length; start++) {
    const color = labels[start];
    if (seen[start] || color < 0) continue;
    let size = 1, bg, uniform = true, edge = false;
    queue[0] = start;
    seen[start] = 1;
    for (let j = 0; j < size; j++) {
      const index = queue[j], x = index % width;
      if (!x || x === width - 1 || index < width || index >= labels.length - width) edge = true;
      for (const step of offsets) {
        const next = index + step;
        if (next < 0 || next >= labels.length || Math.abs(next % width - x) > 1) continue;
        if (labels[next] !== color) {
          if (Math.abs(step) !== 1 && Math.abs(step) !== width) continue;
          bg ??= labels[next];
          if (bg !== labels[next]) uniform = false;
        } else if (!seen[next]) {
          seen[next] = 1;
          queue[size++] = next;
        }
      }
    }
    if (edge || !uniform || bg === undefined) continue;
    const ink = queue.subarray(0, size);
    if (options.text && parts.length <= 800) {
      const box = inkBounds(ink, width);
      if (box.height >= 7 && size >= 7) {
        const part = { ...box, ink: ink.slice(), color, bg };
        // A separate dot belongs to a narrow stem when its center, ink
        // and spacing agree. Keep it even when speckle removal is enabled.
        if (box.width <= box.height * .45) {
          const center = box.x + Math.floor(box.width / 2);
          for (let gap = 1; gap <= box.height * .32; gap++) {
            const dot = dots.get((box.y - gap - 1) * width + center);
            if (!dot || dot.color !== color || dot.bg !== bg || Math.abs(dot.width - box.width) > 1) continue;
            const combined = new Int32Array(size + dot.ink.length);
            combined.set(ink);
            combined.set(dot.ink, size);
            Object.assign(part, inkBounds(combined, width), { ink: combined, dotted: true });
            dots.delete(dot.key);
            break;
          }
        }
        parts.push(part);
        continue;
      }
      if (size >= 2 && box.width <= 16 && Math.abs(box.width - box.height) <= 1 && dots.size < 4096) {
        const key = (box.y + box.height - 1) * width + box.x + Math.floor(box.width / 2);
        dots.set(key, { key, width: box.width, ink: ink.slice(), color, bg });
        continue;
      }
    }
    if (size <= noise) {
      for (const index of ink) labels[index] = bg;
    }
  }
  for (const dot of dots.values()) {
    if (dot.ink.length <= noise) for (const index of dot.ink) labels[index] = dot.bg;
  }
  if (!parts.length || (typeof OffscreenCanvas !== 'function' && typeof document === 'undefined')) {
    return [];
  }
  return detectLines(parts, labels, width, palette, options.samples || []);
}

function smoothLabels(labels, width, height, passes) {
  for (let pass = 0; pass < passes; pass++) {
    const next = labels.slice();
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x, color = labels[i];
        const left = labels[i - 1], right = labels[i + 1], up = labels[i - width], down = labels[i + width];
        // Retain thin continuous strokes and corners.
        if ((left === color && right === color) || (up === color && down === color)) continue;
        const candidate = left === right || left === up || left === down ? left : right === up || right === down ? right : up;
        if (candidate === color) continue;
        let votes = 0;
        for (let row = i - width; row <= i + width; row += width) {
          for (let j = row - 1; j <= row + 1; j++) if (labels[j] === candidate) votes++;
        }
        if (votes >= 6) next[i] = candidate;
      }
    }
    labels = next;
  }
  return labels;
}

/* VECTORLY_WASM */

let wasmTrace;
// Fit whole connected inks before tracing. An outer silhouette alone is
// insufficient: counters and transparent cutouts must survive the fit.
// Find isolated rules and rings in the source before quantized shades can
// split the same hairline across several inks. Require a clean paper margin.
function isolatedStrokes(data, labels, w, h, pal, base) {
  const shapes=[];
  if (base<0 || Math.min(...pal[base])<235) return shapes;
  const mask=new Uint8Array(w*h), queue=new Int32Array(w*h);
  for(let i=0;i<mask.length;i++) {
    const j=i*4, r=data[j],g=data[j+1],b=data[j+2];
    if (Math.max(r,g,b)<203 && Math.max(r,g,b)-Math.min(r,g,b)<18) mask[i]=1;
  }
  for(let start=0;start<mask.length && shapes.length<500;start++) {
    if(!mask[start]) continue;
    let n=1,l=w,r=0,t=h,b=0;
    mask[start]=0;queue[0]=start;
    for(let k=0;k<n;k++) {
      const i=queue[k],x=i%w,y=Math.floor(i/w);
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
      for(let row=i-w;row<=i+w;row+=w) for(let j=row-1;j<=row+1;j++) {
        if(mask[j] && Math.abs(j%w-x)<=1) {queue[n++]=j;mask[j]=0;}
      }
    }
    const width=r-l+1,height=b-t+1,short=Math.min(width,height),long=Math.max(width,height);
    if(n<15 || l<3 || t<3 || r>=w-3 || b>=h-3) continue;
    const line=long>=20 && long>=short*7 && short<=6;
    if(!line && (short<10 || long-short>2 || n>width*height*.55 || n<2*long)) continue;
    let valid=true,total=0,lowest=255;
    const cx=(l+r+1)/2,cy=(t+b+1)/2,radius=(width+height)/4;
    const thickness=line?n/long:n/(Math.PI*radius*2);
    for(let y=t-2;y<=b+2 && valid;y++) for(let x=l-2;x<=r+2;x++) {
      const p=(y*w+x)*4, g=data[p+1];
      if(Math.abs(g-data[p])+Math.abs(g-data[p+2])>28 ||
         ((x===l-2||x===r+2||y===t-2||y===b+2) && g<222)) {valid=false;break;}
      const d=line?Math.abs(width>height?y+.5-cy:x+.5-cx):Math.abs(Math.hypot(x+.5-cx,y+.5-cy)-(radius-thickness/2));
      if((g<203 && d>thickness/2+1.1) || (g<236 && d>thickness/2+2)) {valid=false;break;}
      if(g<240) total+=255-g;
      lowest=Math.min(lowest,g);
    }
    if(!valid) continue;
    // Verify coverage along the entire centerline, rejecting arcs and dashes.
    const mid=radius-thickness/2,steps=line?long:Math.ceil(2*Math.PI*mid);
    for(let k=0;k<steps;k++) {
      const angle=k*2*Math.PI/steps;
      const x=line?(width>height?l+k:Math.floor(cx)):Math.floor(cx+mid*Math.cos(angle));
      const y=line?(width>height?Math.floor(cy):t+k):Math.floor(cy+mid*Math.sin(angle));
      if(data[4*(y*w+x)+1]>224) {valid=false;break;}
    }
    if(!valid) continue;
    const shade=Math.max(0,Math.round(lowest));
    const weight=Math.max(1,Math.min(short,Math.round(total/(255-shade)/steps*4)/4));
    const gray=[shade,shade,shade];
    const candidates=pal.filter(c=>Math.max(...c)-Math.min(...c)<15 && c[0]<210);
    const ink=candidates.length?candidates[nearest(gray,candidates)]:null;
    if (!ink) continue;
    const color=hex(ink);
    if(line) shapes.push({kind:'line',color,x:width>height?l:cx-weight/2,y:width>height?cy-weight/2:t,
      width:width>height?width:weight,height:width>height?weight:height,radius:0});
    else {
      const diameter=Math.round(2*mid+weight);
      shapes.push({kind:'ellipse',color,x:cx-diameter/2,y:cy-diameter/2,width:diameter,height:diameter,stroke:weight,radius:0});
    }
    for(let y=t-1;y<=b+1;y++) labels.fill(base,y*w+l-1,y*w+r+2);
  }
  return shapes;
}
function artworkShapes(labels,w,h,pal,base) {
  const seen=new Uint8Array(w*h), queue=new Int32Array(w*h), shapes=[];
  for (let start=0;start<labels.length;start++) {
    const c=labels[start];
    if (c<0 || c===base || seen[start]) continue;
    let n=1,l=w,r=0,t=h,b=0;
    queue[0]=start;
    seen[start]=1;
    for(let j=0;j<n;j++) {
      const i=queue[j],x=i%w,y=Math.floor(i/w);
      l=Math.min(l,x); r=Math.max(r,x); t=Math.min(t,y); b=Math.max(b,y);
      for(const next of [i-1,i+1,i-w,i+w]) {
        if(labels[next]!==c || seen[next] || Math.abs(next%w-x)>1) continue;
        seen[next]=1;
        queue[n++]=next;
      }
    }
    const width=r-l+1,height=b-t+1;
    if (n<24 || n<Math.max(width,height) || Math.max(width,height)<8 || shapes.length>=1000) continue;
    const left=new Int32Array(height).fill(width),right=new Int32Array(height).fill(-1);
    for(let j=0;j<n;j++) {
      const x=queue[j]%w-l, y=Math.floor(queue[j]/w)-t;
      left[y]=Math.min(left[y],x);
      right[y]=Math.max(right[y],x);
    }
    // Compare both sides of every scanline against a rounded rectangle.
    // Compare an elliptical model independently of the corner radius.
    const maxR=Math.min(width,height)/2;
    let radius=0,error=Infinity;
    function evaluate(rad) {
      let e=0;
      for(let y=0;y<height;y++) {
        const d=Math.max(0,rad-Math.min(y+.5,height-y-.5));
        const inset=Math.round(rad-Math.sqrt(Math.max(0,rad*rad-d*d)));
        e+=Math.abs(left[y]-inset)+Math.abs(width-1-right[y]-inset);
        if (e>=error) return;
      }
      error=e; radius=rad;
    }
    evaluate(0);
    if(error) {
      for(let rad=1;rad<=maxR;rad+=Math.max(1,Math.floor(maxR/40))) evaluate(rad);
      evaluate(maxR);
      const guess=radius,delta=Math.ceil(maxR/40);
      for(let rad=Math.max(1,guess-delta);rad<=Math.min(maxR,guess+delta);rad++) evaluate(rad);
    }
    let ellipseError=0;
    for(let y=0;y<height;y++) {
      const dy=(y+.5-height/2)/(height/2);
      const inset=Math.round(width/2*(1-Math.sqrt(1-dy*dy)));
      ellipseError+=Math.abs(left[y]-inset)+Math.abs(width-1-right[y]-inset);
    }
    const possibleRing=Math.abs(width-height)<=1 && n<width*height*.7;
    const ellipse=maxR>=4 && ellipseError<=error+1 &&
      ellipseError<=height*(possibleRing?1.3:.72);
    if(!ellipse && (error>Math.max(2,height*.38) || (height<5 && n!==width*height))) continue;
    const kind=ellipse?'ellipse':radius===0 && Math.min(width,height)<=4 &&
      Math.max(width,height)>=Math.min(width,height)*6?'line':'rect';
    const expected=ellipse?Math.PI*width*height/4:width*height-(4-Math.PI)*radius*radius;
    let stroke=0;
    if(Math.abs(expected-n)>Math.max(2,(width+height)*.25)) {
      if (!ellipse || Math.abs(width-height)>1 || expected<=n) continue;
      // Reconstruct a concentric ring only if the component fills the annulus.
      const outer=(width+height)/4, inner=Math.sqrt((expected-n)/Math.PI);
      if(inner<2 || outer-inner<.8) continue;
      let outside=0;
      for(let j=0;j<n;j++) {
        const dx=queue[j]%w-l+.5-width/2,dy=Math.floor(queue[j]/w)-t+.5-height/2;
        const d=Math.hypot(dx,dy);
        if(d<inner-.65 || d>outer+.65) outside++;
      }
      if(outside>n*.015) continue;
      // Reject open arcs, which would otherwise be closed across their gap.
      let complete=true;
      for(let y=t;complete && y<=b;y++) for(let x=l;x<=r;x++) {
        const d=Math.hypot(x-l+.5-width/2,y-t+.5-height/2);
        if(d>inner+.8 && d<outer-.8 && labels[y*w+x]!==c) { complete=false; break; }
      }
      if(!complete) continue;
      stroke=Math.round((outer-inner)*100)/100;
    }
    if (!stroke && n<width*height) {
      // Never paint over counters or an inset detail in a solid primitive.
      let missing=false;
      for(let y=0;y<height && !missing;y++) {
        for(let x=left[y];x<=right[y];x++) {
          if(labels[(t+y)*w+l+x]!==c) { missing=true; break; }
        }
      }
      if(missing) continue;
    }
    shapes.push({kind,x:l,y:t,width,height,radius,stroke,color:hex(pal[c])});
    for(let j=0;j<n;j++) labels[queue[j]]=-1;
  }
  // Keep matched rings consistent when rasterization varies by a few pixels.
  const rings=new Map();
  for(const shape of shapes) if(shape.stroke) {
    const key=[shape.width,shape.height,shape.color].join('/');
    if(!rings.has(key)) rings.set(key,[]);
    rings.get(key).push(shape);
  }
  for(const group of rings.values()) {
    const widths=group.map(s=>s.stroke).sort((a,b)=>a-b);
    if(widths[widths.length-1]-widths[0]<=.15) {
      for(const shape of group) shape.stroke=widths[Math.floor(widths.length/2)];
    }
  }
  return shapes.sort((a,b)=>b.width*b.height-a.width*a.height);
}
function shapeSvg(s) {
  const cx=s.x+s.width/2, cy=s.y+s.height/2;
  if(s.kind==='ellipse') {
    const paint=s.stroke ? 'fill="none" stroke="'+s.color+'" stroke-width="'+s.stroke+'"' : 'fill="'+s.color+'"';
    return `<ellipse cx="${cx}" cy="${cy}" rx="${(s.width-s.stroke)/2}" ry="${(s.height-s.stroke)/2}" ${paint}/>`;
  }
  if(s.kind==='line') {
    const dx=s.width>s.height?s.width/2:0,dy=dx?0:s.height/2;
    return `<line x1="${cx-dx}" y1="${cy-dy}" x2="${cx+dx}" y2="${cy+dy}" stroke="${s.color}" stroke-width="${Math.min(s.width,s.height)}"/>`;
  }
  return `<rect x="${s.x}" y="${s.y}" width="${s.width}" height="${s.height}" rx="${s.radius}" fill="${s.color}"/>`;
}
function automaticPreset(data, w, h) {
  // Look at stable interiors and edge density, ignoring transparent pixels.
  const bins = new Map();
  let seen = 0, transitions = 0;
  const stride = Math.max(1, Math.floor(w*h/50000));
  for (let i=0; i<w*h; i+=stride) {
    const p = 4*i;
    if (data[p+3] < 128) continue;
    seen++;
    const key = (data[p]>>4)*256 + (data[p+1]>>4)*16 + (data[p+2]>>4);
    bins.set(key,(bins.get(key)||0)+1);
    if (i%w && Math.abs(data[p]-data[p-4])+Math.abs(data[p+1]-data[p-3])+Math.abs(data[p+2]-data[p-2]) > 60) transitions++;
  }
  const counts = [...bins.values()].sort((a,b)=>b-a);
  const share = k => counts.slice(0,k).reduce((a,b)=>a+b,0)/Math.max(1,seen);
  if (share(2) > .96 || (share(4) > .975 && transitions < seen*.012)) return 'logo';
  return share(16) > .76 ? 'art' : 'poster';
}

function traceWithWasm(labels, pal, w, h, mode, settings, base, progress) {
  const { detail, smooth, preserve, despeckle } = settings;
  const opts = {
    mode: 'spline', pathPrecision: 2, optimize: 0,
    filterSpeckle: despeckle ? Math.round((100-detail)/20) : 0,
    cornerThreshold: preserve ? (mode === 'logo' ? 50 : 60) : 95,
    lengthThreshold: 3.5 + smooth*.032, maxIterations: 10,
    spliceThreshold: Math.round(30 + smooth*.28),
    simplify: Math.max(.05, (100-detail)*.017 + smooth*.003)
  };
  const rgba = new Uint8Array(w*h*4).fill(255);
  const paths = [];
  const replaced = new Set();
  const counts = new Uint32Array(pal.length);
  for (const c of labels) if (c>=0) counts[c]++;
  const add = (svg, color) => {
    const found = [...svg.matchAll(/<path d="([^"]+)" fill="(#[a-fA-F0-9]{6})"\s*\/>/g)];
    if (!found.length || found.length !== (svg.match(/<path/g)||[]).length) throw Error('Unsupported VTracer geometry');
    for (const [,d,fill] of found) {
      if (/NaN|Infinity/.test(d)) throw Error('Invalid spline');
      paths.push({d, color:color || fill.toLowerCase(), loops:(d.match(/[Mm]/g)||[]).length,
        anchors:(d.match(/[MmCcLlQqHhVvSs]/g)||[]).length});
    }
  };
  wasmTrace ||= createVTracer();
  if (mode === 'poster') {
    if (labels.includes(-1)) return null;
    for (let i=0; i<labels.length; i++) {
      const c = pal[labels[i]];
      for (let j=0; j<3; j++) rgba[i*4+j]=Math.round(c[j]);
    }
    add(wasmTrace(rgba,w,h,{...opts,preset:'poster',hierarchical:'stacked',colorPrecision:8,layerDifference:1}));
    pal.forEach((_,i)=>replaced.add(i));
  } else {
    // Binary masks preserve transparent holes and exact palette colors. Limit
    // work on large images and leave fine neutral linework to the stroke fitter.
    const inks = pal.map((_,i)=>i).filter(i => counts[i] && i!==base &&
      (mode!=='art' || (counts[i] > w*h*.005 && Math.max(...pal[i])-Math.min(...pal[i])>18)))
      .sort((a,b)=>counts[b]-counts[a]).slice(0,Math.min(12,Math.floor(20000000/(w*h))));
    for (const c of inks) {
      for (let i=0; i<labels.length; i++) {
        const p = i*4;
        rgba[p]=rgba[p+1]=rgba[p+2]=labels[i]===c ? 0 : 255;
      }
      add(wasmTrace(rgba,w,h,{...opts,preset:'bw',binaryThreshold:128}),hex(pal[c]));
      replaced.add(c);
      progress(30+Math.floor(14*replaced.size/inks.length));
    }
  }
  return {paths,replaced};
}

function trace(image,options={},progress=()=>{}){
 let {width:w,height:h,data}=image; if(!w||!h||data.length!==w*h*4)throw Error('Invalid image data');if(w*h>2048*2048)throw Error('Working image is too large');
 let {colors=16,detail=80,smooth=85,remove=true,threshold=128,preserve=true,despeckle=true,mono=false,backgroundTolerance=24}=options;colors=clamp(Number(colors)||16,2,48);detail=clamp(Number(detail),0,100);smooth=clamp(Number(smooth),0,100);

 const selected = options.preset || 'custom';
 const mode = mono ? 'sketch' : options.text ? 'text' : selected === 'auto' ? automaticPreset(data,w,h) : selected;
 progress(20, 'Finding colours');
 const classification = labelPixels(data, w, h, {
   remove, backgroundTolerance, colors, mono, threshold, smooth, preset: mode, text: options.text
 });
 const pal = classification.palette;
 let labels = classification.labels;
 const lines = options.text || despeckle
   ? cleanRegions(labels, w, h, pal, { text: options.text, samples: options.samples, smooth, despeckle }) : [];
 const opaque = mode!=='poster' && !labels.includes(-1);
 const corner = labels[0];
 const base = opaque && [w-1,w*(h-1),w*h-1].every(i=>labels[i]===corner)
   ? corner : opaque && classification.illustration ? 0 : -1;
 const shapes = mode==='art' && smooth ? isolatedStrokes(data,labels,w,h,pal,base) : [];
 if(mode!=='poster' && smooth) shapes.push(...artworkShapes(labels,w,h,pal,base));
 if(base>=0) shapes.unshift({kind:'rect',x:0,y:0,width:w,height:h,radius:0,color:hex(pal[base])});
 if (mode !== 'sketch' && mode !== 'art' && despeckle && smooth >= 30) labels = smoothLabels(labels, w, h, smooth >= 80 ? 3 : 1);
 let hybrid = null;
 let engine = mode === 'art' ? 'Bézier + strokes' : mode === 'text' ? 'Lettering + contours' : 'Contours';
 if (shapes.length && !labels.some(c=>c>=0 && c!==base)) engine = lines.length ? 'Geometry + lettering' : 'Geometry';
 else if (smooth && !classification.interiors && ['sketch','art','logo','text','poster'].includes(mode) && typeof WebAssembly !== 'undefined') {
   try {
     hybrid = traceWithWasm(labels,pal,w,h,mode,{detail,smooth,preserve,despeckle},base,progress);
     if (hybrid?.paths.length) engine = ({ sketch:'VTracer B/W',logo:'VTracer logo',text:'VTracer + lettering',
       art:'VTracer + strokes',poster:'VTracer stacked' })[mode];
   } catch (error) {
     console.warn('Using local contour fallback', error);
     wasmTrace = undefined;
   }
 }
 const raster = { labels, width: w, height: h, base: base };
 const regions = classification.illustration ? illustrationRegions(labels, w, h, raster.base, smooth) : null;
 progress(45,'Tracing contours');let stride=w+1,groups=pal.map(()=>new Map()),edgeCount=0;function add(c,x,y,dir){let p=y*stride+x,map=groups[c];map.set(p,(map.get(p)||0)|(1<<dir));if (++edgeCount > 1600000) throw Error('Image too complex. Reduce detail or colours.');}
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let i=y*w+x,c=labels[i];if(c<0 || c===base || hybrid?.replaced.has(c))continue;if(y===0||labels[i-w]!==c)add(c,x,y,0);if(x===w-1||labels[i+1]!==c)add(c,x+1,y,1);if(y===h-1||labels[i+w]!==c)add(c,x+1,y+1,2);if(x===0||labels[i-1]!==c)add(c,x,y+1,3);}
 let paths=[],anchors=0,loops=0,delta=[1,stride,-1,-stride],minArea=despeckle?Math.max(classification.flat ? 2 : 1,(100-detail)*.065):0;

 if (hybrid) for (const path of hybrid.paths) {
   paths.push(path);
   anchors+=path.anchors;
   loops+=path.loops;
 }
 for(let c=0;c<groups.length;c++){let map=groups[c],parts=new Map();while(map.size){let start=map.keys().next().value,p=start,mask=map.get(p),dir=[0,1,2,3].find(d=>mask&(1<<d)),points=[],guard=0,closed=false;
 // Edges are clockwise with the owning pixel to their right.
 const pixel = Math.floor(start / stride) * w + start % stride + [0, -1, -w-1, -w][dir];
 const region = regions ? regions[pixel] : 0;
 while(guard++<=edgeCount){points.push([p%stride,Math.floor(p/stride)]);mask=map.get(p)||0;mask&=~(1<<dir);if(mask)map.set(p,mask);else map.delete(p);p+=delta[dir];if(p===start){closed=true;break;}mask=map.get(p)||0;
 // Follow diagonal contact through the shared vertex for one-pixel lines.
 const turn = classification.illustration && smooth ? 3 : 1;
 let next=[(dir+turn)%4,dir,(dir+4-turn)%4,(dir+2)%4].find(d=>mask&(1<<d));if(next===undefined)break;dir=next;}
 if(!closed||points.length<4||Math.abs(area(points))<minArea)continue;
 const fitted = classification.illustration
   ? fitIllustration(points, detail, smooth, preserve, c, raster)
   : fitContour(points, detail, smooth, preserve, classification.flat);
 if (!fitted) continue;
 if (fitted.weight) paths.push({ ...fitted, color: hex(pal[c]) });
 else {
   if (!parts.has(region)) parts.set(region, []);
   parts.get(region).push(fitted.d);
 }
 anchors+=fitted.anchors;loops++;if(loops>25000)throw Error('Too many shapes. Reduce colours or detail.');}
 for (const contours of parts.values()) {
   paths.push({color:hex(pal[c]), d:contours.join(''), loops:contours.length});
 }
 progress(45+Math.round(45*(c+1)/groups.length),'Refining paths');}
 if(!paths.length && !lines.length && !shapes.length)throw Error('No paths found. Increase detail or disable speckle removal.');let outW=options.outputWidth||w,outH=options.outputHeight||h;

 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="0 0 ${w} ${h}">${shapes.map(shapeSvg).join('')}${paths.map(p => p.weight
   ? `<path fill="none" stroke="${p.color}" stroke-width="${p.weight}" stroke-linecap="round" stroke-linejoin="round" d="${p.d}"/>`
   : `<path fill="${p.color}" fill-rule="evenodd" d="${p.d}"/>`).join('')}</svg>`;progress(100,'Ready');return {svg,shapes,paths:paths.length,lines,anchors,loops,palette:[...new Set([...paths,...shapes].map(p=>p.color))],width:w,height:h,engine,mode};
}
root.VectorlyEngine={trace, template, bounds, extraFonts};if(typeof module!=='undefined')module.exports=root.VectorlyEngine;
})(typeof self!=='undefined'?self:globalThis);

