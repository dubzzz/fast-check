export type GraphemeRange = [number, number];

export const asciiAlphabetRanges: GraphemeRange[] = [[0x00, 0x7f]];

export const bmpAlphabetRanges: GraphemeRange[] = [
  [0x0000, 0xd7ff], // d800-dfff being the range of surrogate pairs
  [0xe000, 0xffff],
];

export const fullAlphabetRanges: GraphemeRange[] = [
  [0x0000, 0xd7ff], // d800-dfff being the range of surrogate pairs
  [0xe000, 0x10ffff],
];

export function unpackRanges(encoded: string): GraphemeRange[] {
  const ranges: GraphemeRange[] = [];
  const encodedLength = encoded.length;
  let previous = 0;
  let gap = 0;
  let length = 0;
  let index = 0;
  let code = 0;
  while (index !== encodedLength) {
    code = encoded.charCodeAt(index++);
    gap = length = 0;
    if (code > 95) {
      // Range not only made of its last character: extra digits for its gap or for its length
      do {
        if (code < 115) {
          gap = gap * 19 + code - 95;
        } else {
          length = length * 12 + code - 114;
        }
      } while ((code = encoded.charCodeAt(index++)) > 95); // a valid compact form always ends by a last character
    }
    if (code < 64) {
      // Range located relatively to the end of the previous one
      previous += gap * 4 + (code >> 3) - 2; // previous now refers to the start of the range
      length = length * 8 + (code & 7);
    } else {
      // Range starting on a multiple of 16: its gap counts the multiples of 16 skipped after the previous range
      previous = (previous + 17 + gap * 16) & -16; // previous now refers to the start of the range
      length = length * 32 + (code & 31);
    }
    ranges.push([previous, (previous += length)]); // previous now refers to the end of the range
  }
  return ranges;
}

let cachedAutonomousGraphemeRanges: GraphemeRange[] | undefined;
let cachedAutonomousDecomposableGraphemeRanges: GraphemeRange[] | undefined;

/**
 * Ranges of Graphemes safe to be combined together without any risks to interract between each others.
 * 779 ranges, gathering 31828 code-points over the 34931 being declared by http://unicode.org/Public/UNIDATA/UnicodeData.txt on the 17th of August 2024
 */
export const getAutonomousGraphemeRanges = (): GraphemeRange[] =>
  (cachedAutonomousGraphemeRanges ??= unpackRanges(
    'f}6aLxt!eG-> t#tu\'`sz5v%x)*j( ((Z=cs!a0w%`O~$`8`)(u?(u%f} a0sJa&t78a 0NX` J^cw!mx-0c(`s1u,?)t-& 30b8b!"t?`59t-&!!!f3 `s1* bs("t%&!$0c(As;`0a7)t-&!$0f)"t9a0%2#1 !12s3d(dt$a/"t&s\'0e*()s9`s1s0"t&s!$0f1!s9!cs "w (c :s!u9`t!t7s  .fs18aw? a?`s<h! $t\' s! a(, I+`Wu*  #/v#d8,k\'%s$hw"ct>;01`2s<a8Iv? ` w/ntH#. #w(#v(#. #s.y #z*\\YtU-x},}0Qbt"1QL"sSfs8IIJItXDv) tE^g w1,sKYJy0`x6aIIM`aw6c\'Zas"u=bx\'dv/ds6y3sJs*a0d#%!0w_bzU-v--/   u&x,s&s%-t"*s JY`x Au*Lv0bvKx|>`J`vzSu/ux\'1`w$ ` x/`1VF&&&&&&&g}%aY} xUey)O|%~<`w"}%|#aw7v~ cilz)mib~s-x6|[cw>8au/{/-xJA $ds?"#t&`#IsWax)es+ds<v%`u8d8gw>bs,s">u w d2\'Iu.x1 1,( ds?Da=--F&y#uR`8I@flq(`h`}MuIh.a<` t\'$ !!su$bvy<x-`0`OIdv*t"#<sv&sy<^5--*6&b!Ku!t"!s&MauZBw<|7L0jw4g\\x0bu:v;au%sE]v$s=av]IsCv;v?sSas3s&&!s"s&&!c{VUGd=w!s p%(w#!0t.z\'`s8aR!`v u2` nx?t;w.C"u$HHs_fv<`s+sUu4u*`u!`3a>r{8lx2sR`w1Iq^w!0)rv/Uas0`Q;a[`Vax<b6u=!(bw$a1#XIav#bs6(sB"aw?b(,8Ot#Qu a=!n6 #s&s"sN`Ia7)t-&!$0c(a<hsTct, "fw/c;IisNcu*gw?c#ILcw2b!IbZ`VjsKb0etRa?(/!t\'c:Ip/v.b:e8av/a?@av7ds(tHInHv$c%\\_eF!v%`IE!u\'b(IrR9as4v!bt6d@sQb{y"euN$xCgkuBt{Oc%lcsxFdqjw} ^I|8I]`0sO`s6I&t$`t"gr}:etJ@os,n;e8ccl(utUi(`0ebi3&!{Bb0f"(b+~KfjuJLHI((nluSbyUsFy+`"d)`u5y<dz!0fSStVXgtTz&!()+s# &z #/&u##$ 6ux#t~+w|)l3k/s%&bm^`-os]hsLa.I9r]cw+I` `h[Ihm.#!NxDs(jz;`0I9iez#qy<kCu"! (s!#  `(8  "! (    ! +&## It `"$t k9osK~;Ns.s&v$wMdBsKHAEhyZs|Wt8LuV}>K8Kx?IsG])c|SMLHsM&`s=HHvRx&aIli(`ij`(f8aoj8@ao8(bqm8@dbd0@ga8gasv]rn(bfq @apa(',
  ));

/**
 * Same as {@link getAutonomousGraphemeRanges} but only made of NFD decomposable graphemes.
 * We preserved only one version of each decomposition meaning that if c1.normalize('NFD') === c2.normalize('NFD')
 * we only preserved the first one to build our set of ranges.
 * As such we found 998 NFD decomposable graphemes and kept 980 of them spread into 197 ranges.
 */
export const getAutonomousDecomposableGraphemeRanges = (): GraphemeRange[] =>
  (cachedAutonomousDecomposableGraphemeRanges ??= unpackRanges(
    'jEs %,-s %,t t+s(3%=5t)t.g!b!es?%s*1v+)`s-cg!" "e&e$9i1 0:a(f0d) 0:d1q!C)--s+)bo<h@ b8fo `0(g7`j9 ``0(g*(be!l(kf(a 888a8ag8`pj0    0agvY }9U-v--/   t!      x4$ ;" &4-&!:"  dg!c(f*k88(d0 e((( d( a,))A))g+j;`+`fl(qd0           (  A!!!!d(a b            (  A!!!!d(+0dgj@flq(edh  as,$ !!s bml0 b(`nb`.`a-',
  ));
