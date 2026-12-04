export type GraphemeRange = [number] | [number, number];

export const asciiAlphabetRanges: GraphemeRange[] = [[0x00, 0x7f]];

export const fullAlphabetRanges: GraphemeRange[] = [
  [0x0000, 0xd7ff], // d800-dfff being the range of surrogate pairs
  [0xe000, 0x10ffff],
];

/**
 * Decode ranges of code points stored in a compact form
 *
 * Each range is described by two numbers: its gap, the distance between its start and the end of the previous range
 * minus 2 (ranges being sorted, disjoint and non-adjacent; the first range being considered to follow a range ending
 * at 0), and its length, the distance between its end and its start (0 for single code point ranges like `[0x5be]`).
 *
 * The description of a range ends by a character of code `32 + 16 * (gap % 4) + (length % 16)`, always in [32, 95]:
 * its four lowest bits hold `length % 16` and the other ones `(gap % 4) + 2`, the 2 that has been removed from the
 * gap. Whenever needed, it is preceded by the digits of `floor(gap / 4)` and by the digits of
 * `floor(length / 16)`, most significant first. They are respectively written in bijective base 21, with characters
 * of code 96 to 116 for digits 1 to 21, and in bijective base 10, with characters of code 117 to 126 for digits 1 to 10.
 *
 * The format has been designed to be compact (plain printable ASCII characters, around 1.9 characters per range)
 * while being fast to decode even if the code only runs once and never gets optimized by the engine: one character
 * read followed by a few bitwise or arithmetic operations per character.
 *
 * The decoder has been shaped for speed: more than 40% of the ranges are made of their last character alone so they
 * go through a dedicated path, the loops never read past the end of the string (reading NaN out of charCodeAt would
 * force engines to give up on small integers for code) and the two shapes of ranges are built by distinct branches.
 *
 * The encoder producing this compact form can be found in the tests attached to this file.
 *
 * @param encoded - The compact form of the ranges
 *
 * @internal
 */
export const decodeGraphemeRanges = (encoded: string): GraphemeRange[] => {
  const ranges: GraphemeRange[] = [];
  const encodedLength = encoded.length;
  let previous = 0;
  let gap = 0;
  let length = 0;
  let index = 0;
  let code = 0;
  while (index !== encodedLength) {
    code = encoded.charCodeAt(index++);
    if (code < 96) {
      // Range only made of its last character: no extra digits for its gap or for its length
      previous += code >> 4; // previous now refers to the start of the range
      length = code & 15;
    } else {
      gap = length = 0;
      do {
        if (code < 117) {
          gap = gap * 21 + code - 95;
        } else {
          length = length * 10 + code - 116;
        }
      } while ((code = encoded.charCodeAt(index++)) > 95); // a valid compact form always ends by a last character
      previous += gap * 4 + (code >> 4); // previous now refers to the start of the range
      length = length * 16 + (code & 15);
    }
    if (length !== 0) {
      ranges.push([previous, previous + length]);
      previous += length;
    } else {
      ranges.push([previous]);
    }
  }
  return ranges;
};

let cachedAutonomousGraphemeRanges: GraphemeRange[] | undefined;
let cachedAutonomousDecomposableGraphemeRanges: GraphemeRange[] | undefined;

/**
 * Ranges of Graphemes safe to be combined together without any risks to interract between each others.
 * 779 ranges, gathering 31828 code-points over the 34931 being declared by http://unicode.org/Public/UNIDATA/UnicodeData.txt on the 17th of August 2024
 *
 * Stored in a compact form to reduce the size of the bundles, see {@link decodeGraphemeRanges}.
 * Only decoded the first time they are requested, then always the same instance is returned.
 */
export const getAutonomousGraphemeRanges = (): GraphemeRange[] =>
  (cachedAutonomousGraphemeRanges ??= decodeGraphemeRanges(
    'fyNg,w{!`eW5V u#uw/`~Ev%w12j0 00au*Uc)a@v-d/z$`P`10u_0u-fy(a@bv:a&uGPa @`Nu(` *`u.cv)mw5@c0`Iu<W1u5& C@bPb!"uW`EQu5&!!!fC `I2 b8"u%&!$@c0bA[`@aG1u5&!$@f1"uQa@%B#A !ABKd0du$a7"u&/@e201Y`IH"u&)$@fA!Y!c("v(0c R)uY`u!uG( 6fIPav_ aW`\\h! $u\' ) a04 a)3fuWu:  #7v#dP4k\'%,hv*cuVS@A`B\\aP)vW ` v?atxX#6 #v8#v0#6 #>w(#x2`u,uI`y55xu<yH`uAbu"Aau!b<"bwCfXI`9`:`)`y8`Dv1 `x%au>g vI4avKuY`:wH`wFiI`9`=tvNc\'uJa*u]bw\'dv7dNwK`vJ:a@d#%!@`uu/nu{U5v557   u.w4.-5u"2(*`u)`w bQu:,v@n|KxuVe*duuw#u?vu\'A`v, ` w7`AbuFa&&&&&&&&gy-gu9y(auwUew9`?y%zT`v*y-y#avOv~ bnhx1jqq{v=wFavu+cv^Pau?x?5`uvZ`! $d_"#u&`#Y`w7aw1e;d\\v%`uXdPgv^b<*Vu(v(dB\'Yu>wA A40 d_`$aU55a&&w+{R`PY`0ees0cplvv]z9h6aT` u\'$ !!{,bv{\\w5`@f_bYdv2u"#T|&}\\u>E552F&b!;u)u"!.=g{:`"v\\yG,@jvL`juLw@buZvSau-`v%au=v$]i}=9`v3vSvW`wSaK.&!*.&!ou}Fau%a7dUv)(p%0v+!@u6x\'`XjuR!`v uJ` nwWuSv>bC"u,a8`H`wOfvT`;aw%uLu:`u)`CaVrxXlwBbw"`vIaYbiu>v)@1rv7`uUaHdu1Shu;cuVawTbFu]!0bv,aA#bu8`Iav#bN0`vR"av_b04P?u#auAu(aU!nF #.*`v>c)aG1u5&!$@c0aT`qw4cu4 "fv?cS`Y`sv>cu:gv_c#aI`<cvJb!`9lu:du&acv+b@`byRaW07!u\'cRa)p7v6bRePav7aWa avGd8bx(`Iar8v$c%au<uO`eV!v%fI`5!u/b0`Ibmu2QaLv!buFt0bwAby{*`cz>$auvC`ifzRbzz/c%adrwz&cqowy(`uN)yP)`u=`@av?`Na9&u$`u"gbyZ`cx*` o<nSePbht0`{{Ui0`@d`fC&!u|"b@f"0b3`vx[`ehzZ`,H`I00amr{SmuyUav6w;`"d1`uMw\\dx!@`hu3auSayVau(`kyDx&!013+ &x #7&u+#$ Fvu#u|3wy1lCk7-&lju^`5baw-`nv<a69Qbou]cv;Y` diu[Ygp6#!.uv$8jxS`@YQhfx#qw\\ae3u*! 0)#  `0P  "! 0    ! 3&## )u `"$u kQbcv;zSa^>.v$a~=s2bv+X`Ab5`puy:`xy\'uPL{Fy^`;PbKwW`Y`v7`u]1rvu3a]<H`vM&`]X`H`}Bw&h)kd0`bcj0fPafgP`0akP0bdjPb0ccr@b@ffP`gfww=pr0aoo ` afq0',
  ));

/**
 * Same as {@link getAutonomousGraphemeRanges} but only made of NFD decomposable graphemes.
 * We preserved only one version of each decomposition meaning that if c1.normalize('NFD') === c2.normalize('NFD')
 * we only preserved the first one to build our set of ranges.
 * As such we found 998 NFD decomposable graphemes and kept 980 of them spread into 197 ranges.
 *
 * Stored in a compact form to reduce the size of the bundles, see {@link decodeGraphemeRanges}.
 * Only decoded the first time they are requested, then always the same instance is returned.
 */
export const getAutonomousDecomposableGraphemeRanges = (): GraphemeRange[] =>
  (cachedAutonomousDecomposableGraphemeRanges ??= decodeGraphemeRanges(
    'adE(%45(%4u u38C%UEu1u6g!b!e_%:Av31`=bt!" "e&e$QiA @Ra0f@d1 @RdAq!b#155;1biT`p  bPfa `@0gG`hQ s@0g20at!l0jc0a PPPaPacP`ka@    @gr}) yY`u55v557   u!      wD$ S" &D5&!R"  cr!c0f2kPP0d@ e000 d0 a411`111g3jS`3`bb0oj@           0  `1!!!!d0a b            0  `1!!!!d03@ppq ees0dba  a<$ !!(b`q@ b0`esd6t5',
  ));
