export type GraphemeRange = [number] | [number, number];

export const asciiAlphabetRanges: GraphemeRange[] = [[0x00, 0x7f]];

export const fullAlphabetRanges: GraphemeRange[] = [
  [0x0000, 0xd7ff], // d800-dfff being the range of surrogate pairs
  [0xe000, 0x10ffff],
];

/**
 * Decode ranges of code points stored in a compact form
 *
 * Ranges are separated by commas. Each range is written as the base-36 distance between its start and the
 * end of the previous range (minus one), optionally followed by a dot and the base-36 distance between its
 * end and its start. Single code point ranges (eg.: `[0x5be]`) have no dot part.
 *
 * The encoder producing this compact form can be found in the tests attached to this file.
 *
 * @internal
 */
export function decodeGraphemeRanges(encoded: string): GraphemeRange[] {
  const ranges: GraphemeRange[] = [];
  let previousEnd = -1;
  for (const chunk of encoded.split(',')) {
    const dotIndex = chunk.indexOf('.');
    const start = previousEnd + 1 + parseInt(dotIndex === -1 ? chunk : chunk.substring(0, dotIndex), 36);
    if (dotIndex === -1) {
      ranges.push([start]);
      previousEnd = start;
    } else {
      previousEnd = start + parseInt(chunk.substring(dotIndex + 1), 36);
      ranges.push([start, previousEnd]);
    }
  }
  return ranges;
}

/**
 * Ranges of Graphemes safe to be combined together without any risks to interract between each others.
 * 779 ranges, gathering 31828 code-points over the 34931 being declared by http://unicode.org/Public/UNIDATA/UnicodeData.txt on the 17th of August 2024
 *
 * Stored in a compact form to reduce the size of the bundles, see {@link decodeGraphemeRanges}
 */
export const autonomousGraphemeRanges: GraphemeRange[] = /*#__PURE__*/ decodeGraphemeRanges(
  'w.2m,x.c,1.gh,34.7,2.5,4.6,1,1.j,1.67,7.4l,1.11,2.1d,2.2,1a,1,2,2,9.q,4.5,h.9,b,1.19,l.f,1.2s,8,6.1,2,4.v,2,1.t,t.2g,b,e.16,9.6,3.n,4,9,3,7.e,1.o,5,1.a,5.u,h.15,1m.1h,3,i,7.9,2.s,4.7,2.1,2.l,1.6,1,3.3,3,g,d.1,1.2,4.n,7.5,4.1,2.l,1.6,1.1,1.1,1.1,v.3,1,7.9,2.2,1,e.8,1.2,1.l,1.6,1.1,1.4,3,i,f.1,4.b,7,b.7,2.1,2.l,1.6,1.1,1.4,3,u.1,1.2,4.h,b,1.5,3.2,1.3,3.1,1,1.1,3.1,3.2,3.b,m,l.k,a.7,1.2,1.m,1.f,3,q.2,2,2.1,4.9,7.9,3.8,1.2,1.m,1.9,1.4,3,v.1,1.1,4.9,1.1,h.8,1.2,1.14,2,h,4.2,1.9,4.p,5.h,3.n,1.8,1,2.6,v.9,4,c.1b,1,c.7,8.c,11.1,1,1.4,1.n,1,1.9,1,a,2.4,1,9.9,2.3,w.n,2.q,1,1,1.3,2.7,1.z,o,2.4,1d.7,1.5,1.c,11.16,k.m,4.3,3,3.1,7.2,4.c,c,1.9,4.13,1,5,2.1b,74.20,1.3,2.6,1,1.3,2.14,1.3,2.w,1.3,2.6,1,1.3,2.e,1.1k,1.3,2.1u,5.s,3.p,6.2d,2.5,2.ik,3.2g,7.h,d.i,3.1,9.h,e.c,1.2,f.1f,w.8,3.9,6.9,6.a,5.9,6.2g,7.4,2.x,1,5.1x,a.u,x,3.15,2.4,b.17,4.p,6.a,3.1k,7.1i,17.9,6.9,6.d,2f.1a,h.7,3.q,9.a,4.t,d.1j,m.13,n.e,3.1n,7.16,2.a,b,l.3,1.5,1.1,3,5.5b,1s.7p,2.5,2.11,2.5,2.7,1,1,1,1.u,2.1g,1.e,1.d,2.5,1.i,2.2,1.8,1.a,5.p,5.1c,g.1,2.q,1.c,3.w,1r.3v,4.ie,p.a,l.1eb,2.v,1.9j,3.1,5.18,1,5,2.1j,7.1,f.m,9.6,1.6,1.6,1.6,1.6,1.6,1.6,1.6,x.2l,y.p,1.2g,c.5x,q.1l,6.f,1.2d,4.2s,5.16,1.2l,1.2b,b.1b,1.dc,532.1t,g72.wd,3.1i,9.9n,k.1a,4,a.v,2.27,2.5,8.5m,5.1,1,1.4,o.f,1.2,1.3,1.m,5.3,4.9,6.1j,a.1d,q.b,o.c,1.11,8.o,o,10.1a,e.c,1.a,4.6,1.o,1.14,n.2,1.7,4.9,2.u,3.1d,1,3.1,2.4,2,1,o.f,5.4,c.5,2.5,2.5,9.6,1.6,1.1n,4.36,8,4.9,6,8ma,6l8.a5,2.2x,12.6,c.4,5,1.n,1.4,1,1.1,1.1,1.3g,g.cc,2.1h,7,w.f,g.9,m.y,1.i,1.3,4.4,1.3q,4.4c,2.u,3.5,2.5,2.5,2.2,3.6,1.6,d.1,2.b,1.p,1.i,1.1,1.e,2.d,y.3e,5.2,4.18,3.2f,1.c,3,1b.18,3n.s,3.1c,g.q,4.z,9.t,5.11,a.t,1.10,4.d,16.4d,2.9,6.z,4.z,4.13,8.1f,b.b,1.e,1.6,1.1,1.a,1.e,1.6,1.1,1v.8m,9.l,a.7,o.5,1.15,1.8,1x.5,2,1.17,1.1,3,2.m,1.1z,8.8,1c.i,1.1,5.w,3.q,5,1s.1j,4.j,2.1a,f.3,1.2,1.s,a.8,7.8,7.1r,w.10,6.b,9.1h,3.s,2.q,5.p,7.3,c.6,28.20,1j.1e,d.1e,7.15,c.9,86.u,1.15,3,2.1,26.13,8.l,b.8,m.h,4.3,12.r,k.m,c.1g,f.6,4.t,1.1,2,d.18,b.1,1.3,e.o,7.9,9.z,f.e,2,8.y,1.2,c.1b,e,2.4,4,2.f,1.j,b.h,1.o,c.5,1.1,1r.6,1,1.3,1.e,1.a,6.1a,h.9,b.7,2.1,2.l,1.6,1.1,1.4,3,i,c.4,4e.1g,i.k,1,1.2,u.1b,k.3,8.9,4m.1a,i.q,10.1b,h.3,b.9,6.c,j.16,d.1,6.9,1i.q,l.m,55.17,f,2s.2a,c.7,2,2.7,1.1,1.n,k.2,9.9,1y.7,2.12,g.2,s,a.13,c.7,9,b.13,m.8,d.20,7.9,6u.8,1.10,h.5,a.s,3.v,34.6,1.1,1.11,v.9,6.5,1.1,1.v,e,7.9,8m.i,4.1,b.c,1.x,f.m,2e,f.1d,d.pm,2u.32,1.4,b.5f,218.2q,d.tr,h.5,33t.g6,6nt.fs,7.u,1.9,4.28,1.9,6.t,7,a.1b,7.e,a.9,1.6,1.k,5.i,j4.2i,2t.22,5,1u.c,1s.3,s,4qe,8.yd,16,7,6w7.3,1.6,1.1,1.82,f,t.2,2,e.3,8.az,1s4.2y,5.c,3.8,7.9,2,2,3ow.37,1o.6t,a.12,2.1n,5.2,m.1,7.t,4.1o,l.1t,3,3e.j,c.j,c.2e,9.o,3r.2c,1.1y,1.1,2,2.1,2.3,1.b,1,1.6,1.1s,1.3,2.7,1.6,1.r,1.3,1.4,1,3.6,1.9f,2.83,2.fl,1j.3,1e.7,1.d,1.6,vo.u,6.5,79.1p,42.18,a.6,2.9,4.1,8w.t,i.17,4.9,5,cw.r,4.9,km.6,1.3,1.1,1.e,1.5g,2.8,1c.1v,7,4.9,4.1,lt.1v,24.1o,5e.3,1.q,1.1,1,2,1.9,1.3,1,1,6,4,1,1,1.2,1.1,1,2,1,1,1,1,1.1,1,2.3,1.6,1.3,1.3,1,1.9,1.g,5.2,1.4,1.g,1g.1,7i.17,4.2r,c.e,2.e,1.e,1.10,a.4t,2a.2,d.17,4.8,7.1,e.5,4a.6y,5.k7,4.g,3.c,3.3a,4.2m,6.b,4,f.b,4.1j,8.9,6.13,8.t,2.1,26.9f,c.d,2.c,3.8,7.19,1.6,8.d,4.8,7.8,7.42,1.1i,11.9,sm,wym,w,37c,6,64,2,4g0,e,5rj,f,h8,1wi.f1,15u,3t5,5,38e',
);

/**
 * Same as {@link autonomousGraphemeRanges} but only made of NFD decomposable graphemes.
 * We preserved only one version of each decomposition meaning that if c1.normalize('NFD') === c2.normalize('NFD')
 * we only preserved the first one to build our set of ranges.
 * As such we found 998 NFD decomposable graphemes and kept 980 of them spread into 197 ranges.
 *
 * Stored in a compact form to reduce the size of the bundles, see {@link decodeGraphemeRanges}
 */
export const autonomousDecomposableGraphemeRanges: GraphemeRange[] = /*#__PURE__*/ decodeGraphemeRanges(
  '5c.5,1.8,1.5,2.4,2.5,1.8,1.5,2.4,1.g,2.j,2.8,3.3,1.5,4.5,3.5,2.h,2.m,x.1,d.1,s.f,1.5,2.a,3.1,2.z,2.1,6.d,9d.1,1.2,1,1.2,p.6,p.4,4.1,17.1,1,3,4.2,a,v,m.1,1,3,4.2,n.1,21.1,d.3,2.1,2.5,2.5,2.b,2.1,88.4,49,1,g,gl,7,2,z.7,3g.1,1,2b,2,y.2,2,71.1,1i,q6,9,4,4,4,c,58,25b,1,1,1,1,3,kt.49,1,4.2h,6.l,2.5,2.11,2.5,2.7,1,1,1,1.h,1,1,1,1,1,1,3.1g,1.4,1,4.3,1.2,1,1.6,3.4,2.5,1.6,1.1,4.2,1.2,1,1,bh.1,i,u.2,1g,4,2,n,1,q,2,2,1,m,1,a.4,2.1,2.1,6.1,2.1,2.1,y.3,1c.3,6.3,1ke,12n,1,1,1,1,1,1,1,1,1,1,1,2,1,1,6.1,1.1,1.1,1.1,1.1,m,9,d,1,1,1,1,1,1,1,1,1,1,1,2,1,1,6.1,1.1,1.1,1.1,1.1,m,2.3,3,oap,8ma,709,1,a.c,1.4,1,1.1,1.1,1.8,47f,1,e,122a.6,2e.5',
);
