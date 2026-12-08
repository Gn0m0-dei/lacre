export const SIZES = Object.freeze({
  gzipLevel: 9,
  textEncoding: 'utf8',
  tokenEncoding: 'base64url',
  bitsPerTokenCharacter: 6,
  listSeparator: ',',
  datasetHeader: 'Ids',
  page: Object.freeze({
    url: new URL('../site/src/content/docs/concepts/how-it-works.md', import.meta.url),
    startMarker: '<!-- sizes:start -->',
    endMarker: '<!-- sizes:end -->',
    missingMarkers: 'bench: how-it-works.md has no sizes markers',
  }),
})
