import { sharedUnmapperError } from '../helpers/SharedUnmapperError.js';

function readBh(value: string): string[] {
  if (value.length === 0) return [];
  else return value.split(':');
}

function extractEhAndL(value: string): [string[], string] {
  const valueSplits = value.split(':');
  if (valueSplits.length >= 2 && valueSplits[valueSplits.length - 1].length <= 4) {
    // valueSplits[valueSplits.length - 1] is a h16
    // so we need to take the two last entries for l
    return [
      valueSplits.slice(0, valueSplits.length - 2),
      `${valueSplits[valueSplits.length - 2]}:${valueSplits[valueSplits.length - 1]}`,
    ];
  }
  return [valueSplits.slice(0, valueSplits.length - 1), valueSplits[valueSplits.length - 1]];
}

export function fullySpecifiedMapper(data: [/*eh*/ string[], /*l*/ string]): string {
  return `${data[0].join(':')}:${data[1]}`;
}
export function fullySpecifiedUnmapper(value: unknown): [string[], string] {
  // Shape:
  // >  6( h16 ":" ) ls32
  if (typeof value !== 'string') throw sharedUnmapperError;
  return extractEhAndL(value);
}

export function onlyTrailingMapper(data: [/*eh*/ string[], /*l*/ string]): string {
  return `::${data[0].join(':')}:${data[1]}`;
}
export function onlyTrailingUnmapper(value: unknown): [string[], string] {
  // Shape:
  // >  "::" 5( h16 ":" ) ls32
  if (typeof value !== 'string') throw sharedUnmapperError;
  if (!value.startsWith('::')) throw sharedUnmapperError;
  return extractEhAndL(value.substring(2));
}

export function multiTrailingMapper(data: [/*bh*/ string[], /*eh*/ string[], /*l*/ string]): string {
  return `${data[0].join(':')}::${data[1].join(':')}:${data[2]}`;
}
export function multiTrailingUnmapper(value: unknown): [string[], string[], string] {
  // Shape:
  // >  [               h16 ] "::" 4( h16 ":" ) ls32
  // >  [ *1( h16 ":" ) h16 ] "::" 3( h16 ":" ) ls32
  // >  [ *2( h16 ":" ) h16 ] "::" 2( h16 ":" ) ls32
  // >  [ *3( h16 ":" ) h16 ] "::"    h16 ":"   ls32
  if (typeof value !== 'string') throw sharedUnmapperError;
  const [bhString, trailingString] = value.split('::', 2);
  // Values without any '::' would otherwise fail later with a native TypeError (which also captures a stack trace)
  if (trailingString === undefined) throw sharedUnmapperError;
  const [eh, l] = extractEhAndL(trailingString);
  return [readBh(bhString), eh, l];
}

export function multiTrailingMapperOne(data: [/*bh*/ string[], /*eh*/ string, /*l*/ string]): string {
  return multiTrailingMapper([data[0], [data[1]], data[2]]);
}
export function multiTrailingUnmapperOne(value: unknown): [string[], string, string] {
  // Shape:
  // >  [ *3( h16 ":" ) h16 ] "::"    h16 ":"   ls32
  const out = multiTrailingUnmapper(value);
  return [out[0], out[1].join(':') /* nothing to join in theory */, out[2]];
}

export function singleTrailingMapper(data: [/*bh*/ string[], /*l / eh*/ string]): string {
  return `${data[0].join(':')}::${data[1]}`;
}
export function singleTrailingUnmapper(value: unknown): [string[], string] {
  // Shape:
  // >  [ *4( h16 ":" ) h16 ] "::" ls32
  // >  [ *5( h16 ":" ) h16 ] "::" h16
  if (typeof value !== 'string') throw sharedUnmapperError;
  const [bhString, trailing] = value.split('::', 2);
  return [readBh(bhString), trailing];
}

export function noTrailingMapper(data: [/*bh*/ string[]]): string {
  return `${data[0].join(':')}::`;
}
export function noTrailingUnmapper(value: unknown): [string[]] {
  // Shape:
  // >  [ *6( h16 ":" ) h16 ] "::"
  if (typeof value !== 'string') throw sharedUnmapperError;
  if (!value.endsWith('::')) throw sharedUnmapperError;
  return [readBh(value.substring(0, value.length - 2))];
}
