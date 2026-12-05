export const ownBytes = (view: Uint8Array) =>
  new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice()
