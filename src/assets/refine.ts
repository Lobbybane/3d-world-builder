/** Splits big triangles so that a model can be bent smoothly over uneven ground. */
import { BufferAttribute, BufferGeometry } from 'three';

const LONGEST = 2.6;
const done = new WeakMap<BufferGeometry, BufferGeometry>();

export function refined(source: BufferGeometry): BufferGeometry {
  const known = done.get(source);
  if (known) return known;
  const names = Object.keys(source.attributes);
  const sizes = names.map((n) => source.getAttribute(n).itemSize);
  const read = names.map((n) => source.getAttribute(n) as BufferAttribute);
  const at = names.indexOf('position');
  const vertices: number[][][] = [];
  for (let i = 0; i < read[at].count; i++) vertices.push(read.map((a, k) => Array.from({ length: sizes[k] }, (_, c) => a.array[i * sizes[k] + c])));
  const middles = new Map<string, number>();
  const middle = (a: number, b: number): number => {
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    let m = middles.get(key);
    if (m === undefined) {
      m = vertices.length;
      const whole = read.map((r) => !(r.array instanceof Float32Array));
      vertices.push(vertices[a].map((v, k) => v.map((x, c) => (whole[k] ? Math.round((x + vertices[b][k][c]) / 2) : (x + vertices[b][k][c]) / 2))));
      middles.set(key, m);
    }
    return m;
  };
  const span = (a: number, b: number): number => {
    const p = vertices[a][at];
    const q = vertices[b][at];
    return Math.hypot(p[0] - q[0], p[2] - q[2]);
  };
  const index: number[] = [];
  const list = source.index ? Array.from(source.index.array) : vertices.map((_, i) => i);
  const stack: [number, number, number][] = [];
  for (let i = 0; i < list.length; i += 3) stack.push([list[i], list[i + 1], list[i + 2]]);
  while (stack.length) {
    const [a, b, c] = stack.pop()!;
    const ab = span(a, b);
    const bc = span(b, c);
    const ca = span(c, a);
    const most = Math.max(ab, bc, ca);
    if (most <= LONGEST) index.push(a, b, c);
    else if (ab === most) stack.push([a, middle(a, b), c], [middle(a, b), b, c]);
    else if (bc === most) stack.push([a, b, middle(b, c)], [a, middle(b, c), c]);
    else stack.push([a, b, middle(c, a)], [middle(c, a), b, c]);
  }
  const result = new BufferGeometry();
  names.forEach((name, k) => {
    const from = read[k];
    const array = new (from.array.constructor as new (n: number) => Float32Array)(vertices.length * sizes[k]);
    vertices.forEach((v, i) => array.set(v[k], i * sizes[k]));
    result.setAttribute(name, new BufferAttribute(array, sizes[k], from.normalized));
  });
  result.setIndex(index);
  done.set(source, result);
  return result;
}
