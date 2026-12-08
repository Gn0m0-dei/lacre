export enum Language {
  TypeScript = 'typescript',
  Python = 'python',
  Go = 'go',
  DotNet = 'dotnet',
  Rust = 'rust',
  Java = 'java',
  Php = 'php',
}

export interface LanguageInfo {
  readonly label: string
  readonly lang: string
}

export interface LanguageExample extends LanguageInfo {
  readonly code: string
  readonly language: Language
}

export interface MarkedRegion {
  readonly code: string
  readonly file: string
}
