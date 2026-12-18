/**
 * Internal helper used to compute the size in bytes of one character
 */
function charSizeAt(text: string, pos: number) {
  return text[pos] >= '\uD800' && text[pos] <= '\uDBFF' && text[pos + 1] >= '\uDC00' && text[pos + 1] <= '\uDFFF'
    ? 2
    : 1;
}

/**
 * Internal helper checking if a character is an hexadecimal one, ie: a-fA-F0-9
 */
function isHexaDigit(char: string): boolean {
  return (char >= '0' && char <= '9') || (char >= 'a' && char <= 'f') || (char >= 'A' && char <= 'F');
}

/**
 * Internal helper checking if a character is a decimal one, ie: 0-9
 */
function isDigit(char: string): boolean {
  return char >= '0' && char <= '9';
}

/**
 * Find the index of the last character of a squared-bracket "[]" block.
 * The returned index corresponds to the one of the ] closing the block.
 */
function squaredBracketBlockContentEndFrom(text: string, from: number, nested: boolean): number {
  for (let index = from; index !== text.length; ++index) {
    const char = text[index];
    if (char === '\\') {
      index += 1;
    } else if (nested && char === '[') {
      index = squaredBracketBlockContentEndFrom(text, index + 1, true);
    } else if (char === ']') {
      return index;
    }
  }
  throw new Error(`Missing closing ']'`);
}

/**
 * Find the index of the last character of a parenthesis "()" block.
 * The returned index corresponds to the one of the ) closing the block.
 */
function parenthesisBlockContentEndFrom(text: string, from: number): number {
  let numExtraOpened = 0;
  for (let index = from; index !== text.length; ++index) {
    const char = text[index];
    if (char === '\\') {
      index += 1; // in theory we should offset by charSizeAt, but same behaviour here
    } else if (char === ')') {
      if (numExtraOpened === 0) {
        return index;
      }
      numExtraOpened -= 1;
    } else if (char === '[') {
      index = squaredBracketBlockContentEndFrom(text, index, false);
    } else if (char === '(') {
      numExtraOpened += 1;
    }
  }
  throw new Error(`Missing closing ')'`);
}

/**
 * Find the index of the last character of a culry-bracket "{}" block.
 * The returned index corresponds to the one of the } closing the blockor -1 if the opening { does not make a block.
 */
function curlyBracketBlockContentEndFrom(text: string, from: number): number {
  let foundComma = false;
  for (let index = from; index !== text.length; ++index) {
    const char = text[index];
    if (isDigit(char)) {
      // no-op
    } else if (from === index) {
      return -1; // first item must be in [0...9]: not a curly-bracket block
    } else if (char === ',') {
      if (foundComma) {
        return -1; // not a curly-bracket block
      }
      foundComma = true;
    } else if (char === '}') {
      return index; // everything passed until that point: it's a valid curly-bracket block
    } else {
      return -1; // not a curly-bracket block
    }
  }
  return -1; // no end found
}

export enum TokenizerBlockMode {
  Full = 0,
  Character = 1,
  FullUnicodeSets = 2, // as Full, but squared-bracket blocks can be nested
  CharacterUnicodeSets = 3, // as Character, but nested squared-bracket blocks are read as a whole
}

/**
 * Find the index past-one of the last character of the block starting at index "from" in "text"
 */
function blockEndFrom(
  text: string,
  from: number,
  unicodeMode: boolean,
  mode: TokenizerBlockMode,
  namedGroupsMode: boolean,
): number {
  switch (text[from]) {
    case '[': {
      if (mode === TokenizerBlockMode.Character) {
        return from + 1;
      }
      const nested = mode === TokenizerBlockMode.FullUnicodeSets || mode === TokenizerBlockMode.CharacterUnicodeSets;
      return squaredBracketBlockContentEndFrom(text, from + 1, nested) + 1;
    }
    case '{': {
      if (mode === TokenizerBlockMode.Character || mode === TokenizerBlockMode.CharacterUnicodeSets) {
        return from + 1;
      }
      const foundEnd = curlyBracketBlockContentEndFrom(text, from + 1);
      if (foundEnd === -1) {
        return from + 1;
      }
      return foundEnd + 1;
    }
    case '(': {
      if (mode === TokenizerBlockMode.Character || mode === TokenizerBlockMode.CharacterUnicodeSets) {
        return from + 1;
      }
      return parenthesisBlockContentEndFrom(text, from + 1) + 1;
    }
    case ']':
    case '}':
    case ')':
      return from + 1;
    case '\\': {
      const next1 = text[from + 1];
      switch (next1) {
        case 'c': {
          const control = text[from + 2];
          const isLetter = (control >= 'a' && control <= 'z') || (control >= 'A' && control <= 'Z');
          const isLegacyClassControl =
            !unicodeMode && mode === TokenizerBlockMode.Character && (isDigit(control) || control === '_');
          return from + (isLetter || isLegacyClassControl ? 3 : 2);
        }
        case 'x':
          if (isHexaDigit(text[from + 2]) && isHexaDigit(text[from + 3])) {
            return from + 4;
          }
          if (!unicodeMode) {
            return from + 2;
          }
          throw new Error(`Unexpected token '${text.substring(from, from + 4)}' found`);
        case 'u':
          if (text[from + 2] === '{') {
            if (!unicodeMode) {
              return from + 2;
            }
            let end = from + 3;
            while (end < text.length && isHexaDigit(text[end])) {
              ++end;
            }
            if (
              end === from + 3 ||
              text[end] !== '}' ||
              Number.parseInt(text.substring(from + 3, end), 16) > 0x10ffff
            ) {
              throw new Error(`Unexpected token '${text.substring(from, end + 1)}' found`);
            }
            return end + 1;
          }
          if (
            isHexaDigit(text[from + 2]) &&
            isHexaDigit(text[from + 3]) &&
            isHexaDigit(text[from + 4]) &&
            isHexaDigit(text[from + 5])
          ) {
            if (
              unicodeMode &&
              text[from + 6] === '\\' &&
              text[from + 7] === 'u' &&
              isHexaDigit(text[from + 8]) &&
              isHexaDigit(text[from + 9]) &&
              isHexaDigit(text[from + 10]) &&
              isHexaDigit(text[from + 11])
            ) {
              const lead = Number.parseInt(text.substring(from + 2, from + 6), 16);
              const trail = Number.parseInt(text.substring(from + 8, from + 12), 16);
              if (lead >= 0xd800 && lead <= 0xdbff && trail >= 0xdc00 && trail <= 0xdfff) {
                return from + 12;
              }
            }
            return from + 6;
          }
          if (!unicodeMode) {
            return from + 2;
          }
          throw new Error(`Unexpected token '${text.substring(from, from + 6)}' found`);
        case 'p':
        case 'P': {
          if (!unicodeMode) {
            return from + 2;
          }
          let subIndex = from + 2;
          for (; subIndex < text.length && text[subIndex] !== '}'; subIndex += text[subIndex] === '\\' ? 2 : 1) {
            // nothing
          }
          if (text[subIndex] !== '}') {
            throw new Error(`Invalid \\P definition`);
          }
          return subIndex + 1;
        }
        case 'k': {
          if (!namedGroupsMode) {
            return from + 2;
          }
          let subIndex = from + 2;
          for (; subIndex < text.length && text[subIndex] !== '>'; ++subIndex) {
            // nothing
          }
          if (text[subIndex] !== '>') {
            if (!unicodeMode) {
              return from + 2;
            }
            throw new Error(`Invalid \\k definition`);
          }
          return subIndex + 1;
        }
        default: {
          if (isDigit(next1) && !unicodeMode && mode === TokenizerBlockMode.Character) {
            // Legacy octal escape as \12, \40 for \400 or \1 for \18, or identity escape as \8
            const maxIndex = next1 > '7' ? from + 2 : next1 > '3' ? from + 3 : from + 4;
            let subIndex = from + 2;
            for (; subIndex < maxIndex && text[subIndex] >= '0' && text[subIndex] <= '7'; ++subIndex) {
              // nothing
            }
            return subIndex;
          }
          if (isDigit(next1)) {
            const maxIndex = unicodeMode ? text.length : Math.min(from + 4, text.length);
            let subIndex = from + 2;
            for (; subIndex < maxIndex && isDigit(text[subIndex]); ++subIndex) {
              // nothing
            }
            return subIndex;
          }
          const charSize = unicodeMode ? charSizeAt(text, from + 1) : 1;
          return from + charSize + 1;
        }
      }
    }
    default: {
      const charSize = unicodeMode ? charSizeAt(text, from) : 1;
      return from + charSize;
    }
  }
}

/**
 * Extract the block starting at "from" in "text"
 */
export function readFrom(
  text: string,
  from: number,
  unicodeMode: boolean,
  mode: TokenizerBlockMode,
  namedGroupsMode: boolean = unicodeMode,
): string {
  const to = blockEndFrom(text, from, unicodeMode, mode, namedGroupsMode);
  return text.substring(from, to);
}
