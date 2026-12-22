export const SIZES = Object.freeze({
  textEncoding: 'utf8',
  tokenEncoding: 'base64url',
  valueHeader: 'Value',
  page: Object.freeze({
    url: new URL('../site/src/content/docs/concepts/how-it-works.md', import.meta.url),
    startMarker: '<!-- sizes:start -->',
    endMarker: '<!-- sizes:end -->',
    missingMarkers: 'bench: how-it-works.md has no sizes markers',
  }),
})
