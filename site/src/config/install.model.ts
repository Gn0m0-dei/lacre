export enum InstallFormat {
  Shell = 'sh',
  Toml = 'toml',
  Xml = 'xml',
}

export interface InstallBlock {
  readonly code: string
  readonly format: InstallFormat
}
