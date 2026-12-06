export const SIZES = Object.freeze({
  gzipLevel: 9,
  textEncoding: 'utf8',
  tokenEncoding: 'base64url',
  bitsPerTokenCharacter: 6,
  listSeparator: ',',
  datasetHeader: 'Ids',
  readme: Object.freeze({
    url: new URL('../README.md', import.meta.url),
    startMarker: '<!-- sizes:start -->',
    endMarker: '<!-- sizes:end -->',
    missingMarkers: 'bench: README.md has no sizes markers',
  }),
})
