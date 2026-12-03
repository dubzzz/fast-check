export type GraphemeRange = [number] | [number, number];

export const asciiAlphabetRanges: GraphemeRange[] = [[0x00, 0x7f]];

export const fullAlphabetRanges: GraphemeRange[] = [
  [0x0000, 0xd7ff], // d800-dfff being the range of surrogate pairs
  [0xe000, 0x10ffff],
];

/**
 * Decode ranges of code points stored in a compact form
 *
 * Each range is described by two numbers: the distance between its start and the end of the previous range, minus 2
 * (ranges being sorted, disjoint and non-adjacent; the first range being considered to follow a range ending at 0),
 * then the distance between its end and its start (0 for single code point ranges like `[0x5be]`).
 *
 * Numbers are written as a stream of trits (digits in base 3): the bijective base-2 digits of the number (trits 1 and 2,
 * most significant first) followed by a closing 0. Each character of the string carries the next 4 or 5 trits: the
 * base-3 digits of `charCode % 92 + 80` (always in [81, 171]), least significant first, except for a leading 1.
 * The `% 92` maps the 91 printable characters other than space, `!`, `"` and `\` onto [1, 91], so that the string
 * never requires any escaping.
 *
 * The encoder producing this compact form can be found in the tests attached to this file.
 *
 * @param encoded - The compact form of the ranges
 * @param ranges - Internal state, not meant to be passed: declared as parameters to keep the minified code small
 * @param previous - Internal state, not meant to be passed
 * @param value - Internal state, not meant to be passed
 * @param isLength - Internal state, not meant to be passed
 *
 * @internal
 */
export const decodeGraphemeRanges = (
  encoded: string,
  ranges: GraphemeRange[] = [],
  previous = 0,
  value = 0,
  isLength = 0,
): GraphemeRange[] => {
  for (const char of encoded) {
    for (let trits = (char.charCodeAt(0) % 92) + 80; trits > 1; trits = (trits / 3) | 0) {
      if (trits % 3) {
        // Next bijective base-2 digit of the current number
        value += value + (trits % 3);
      } else {
        // End of the current number
        if ((isLength ^= 1)) {
          previous += value + 2; // previous now refers to the start of the range
        } else {
          ranges.push(value ? [previous, (previous += value)] : [previous]);
        }
        value = 0;
      }
    }
  }
  return ranges;
};

/**
 * Ranges of Graphemes safe to be combined together without any risks to interract between each others.
 * 779 ranges, gathering 31828 code-points over the 34931 being declared by http://unicode.org/Public/UNIDATA/UnicodeData.txt on the 17th of August 2024
 *
 * Stored in a compact form to reduce the size of the bundles, see {@link decodeGraphemeRanges}
 */
export const autonomousGraphemeRanges: GraphemeRange[] = /*#__PURE__*/ decodeGraphemeRanges(
  "QLw)0zG24jj/ie@V*;BMy5:2:Lbf`sNi}smv@nG(82'8gy&jSnHLsv41$>q*iCouw+Bx$K$sGJmNpC8BgHijgAWTizjFUi*u}gAWzf:waumpI&9@Wz@c2Ih;;z$|{L8z@Xn8i2L7pzp^::=+LytG1(oLzj9mh{im$<CoLzb>I$f|b&#Y@sysiz}/}'<+yd:K$}8;)7||;#G`@.a@^m{_sm&(;j/e]|(%k*f>D(..'tGB|w|p~u'F+x}Aj@[)()&E%:_iAsi&siJ]|OIsi&MrH=m}Ng}1P>Ls$mtM~CCJ/9OF|)C~<A/Lrm}-Kr&m@(nmQ(Y1}rv5&F/L=EuNBvm}<JAPL$sj0$#$J<>*LAjPO=-uGhvv1'.[@+)(jD5:gMg}(]Rw/tOIgbM:%z$0}0s){F9>(>Q(-i,N0#$t-G|(aG*~r5_dJj$OL'KIIIIIII(#Q&m3@E+F5FJm}j1n;2B1ePbG|?)I*>MPn)}*QQ&*6=PC16A|Qi1(|1j/(+Nr^r*(8%@$'im<*1+<mk*F%njE+y,L?<dv;9s1#wz|AgQ=27{r^+&|B+l/:&KIIk;E'yA/@P,m(GP|Hn/3C<0Ar.adfU6';Pt/ne)&|jm5(eM%id)w|P#Oq}l/:=90h/8mCzIhnDJNr'L>LjFcPBt)vH=D(/$&ks6rMAJb2'41}P}1l2&C|Ajj3A08Zz@9Zz(vMPCLA&/;y3%'Gl^5ycAe2||>)Czr)qNr(j-&1gPK'o4B&KCu)|)C>/&0nK#FBFJik$*&EF?MF+?Bmkm25Oz3cgM}*(LA'B}m|&n-1A?;GOu;n{.BtvyJ/>B&'kwwy|Mok*Jyra&a,LC8skbJwe%Iz?AwD1L({{nu`>%W|'Q/t21_=n*A|&AAMAw2F'k*&#AB/FCBvt/1F<vGLB-Bkw+k,?||fjUj,~#}M&gM';4y}*+(C@Bj5CFCs$<H}d2'>AJ>(;*JfC<wm<y%jnumM5C'{?dDJB$N8?2F45?M/Q@L+,1,-+vt)-|s<66#,P(56#MEuQ@&1s1l6u1+;KBA8zt#vG*AN+t2$zD/')i-@QHbjMG}3I%G-wVz%*?Zth4ij*-C),Fv>>Cumy%3-;3Jk6nmMh6A~nJO&O#t)<I31/A;|N'0#D$3zMz`g&.^u(si&89kiroeG,{,k&5mN'+}VW'P,O0l)GO},}H1uA&{*j6CAk|}93j-imPMJ%fO.2hs*&,uim|+,#2&-O>)}8v``1%]li]o``]]`{8zy^1%#qr(0k&M}-iE;;$OIzG1161m0Bk|>hn}5<6$BNj|s0qH$AQlkV?|Jjjm}*(Og&613/Jgt'KLW'J&Cus$,ZPC#})MyENPb)y)PjlF-fL,)8W3GwO%HkC32(P}QDy5Esr(2Qy",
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
  "PwbslA:yYgdD{k&qV&l0{mA$D:#4&Vgvh&kg<}3s8R+K+BiAvS%~WwLgoiB$Cs/'{:g}+{C,ACE])%3tu`D'J-`1v`Dp8Q#FW36%zyy8aPk1HQ]]oLN#5bi5<A}l&n/{a]%b]]7FddiVRq#lu{pc7Mt&Wn0ki`PRm`^L^1rgg}{{(}/j;&OHn1Hw]]]]]x].`yf{nC._]]]]]`Rg`yf5f;IN)D@P,m(H6d@/z_`y#3Ev7W)2-<B5l",
);
