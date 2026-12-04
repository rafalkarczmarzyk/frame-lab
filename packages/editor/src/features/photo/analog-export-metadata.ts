import catalog from './analog-metadata-catalog.json';

export interface AnalogMetadata {
  enabled: boolean;
  camera: string;
  lens: string;
  film: string;
  author: string;
  capturedAt: string;
}

export function filmIso(value: string) {
  const name = value.trim().toLowerCase();
  return catalog.film.find((film) => film.name.toLowerCase() === name)?.iso;
}

function xmlText(value: string) {
  return value
    .trim()
    .replace(
      // XML 1.0 permits tab, newline and carriage return.
      // eslint-disable-next-line no-control-regex
      /[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu,
      '',
    )
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

export function analogXmp(metadata?: AnalogMetadata) {
  if (!metadata?.enabled) return;
  const camera = xmlText(metadata.camera);
  const lens = xmlText(metadata.lens);
  const film = xmlText(metadata.film);
  const author = xmlText(metadata.author);
  const capturedAt = xmlText(metadata.capturedAt);
  const iso = filmIso(metadata.film);
  if (!camera && !lens && !film && !author && !capturedAt) return;
  const fields = [
    capturedAt &&
      `<exif:DateTimeOriginal>${capturedAt}</exif:DateTimeOriginal><photoshop:DateCreated>${capturedAt}</photoshop:DateCreated>`,
    iso &&
      `<exif:ISOSpeedRatings><rdf:Seq><rdf:li>${iso}</rdf:li></rdf:Seq></exif:ISOSpeedRatings>`,
    camera && `<tiff:Model>${camera}</tiff:Model>`,
    lens &&
      `<aux:Lens>${lens}</aux:Lens><exifEX:LensModel>${lens}</exifEX:LensModel>`,
    author &&
      `<dc:creator><rdf:Seq><rdf:li>${author}</rdf:li></rdf:Seq></dc:creator>`,
    film &&
      `<dc:subject><rdf:Bag><rdf:li>Film: ${film}</rdf:li></rdf:Bag></dc:subject>`,
  ].join('');
  return `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:tiff="http://ns.adobe.com/tiff/1.0/" xmlns:aux="http://ns.adobe.com/exif/1.0/aux/" xmlns:exif="http://ns.adobe.com/exif/1.0/" xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/" xmlns:exifEX="http://cipa.jp/exif/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/">${fields}</rdf:Description></rdf:RDF></x:xmpmeta>`;
}
