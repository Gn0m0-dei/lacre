import { describe, expect, it } from 'vite-plus/test'
import { regionsOf } from '#helpers/regions.ts'

const RUST_FILE = 'main.rs'

const lines = (...text: readonly string[]) => text.join('\n')

describe('regionsOf', () => {
  it('returns the dedented lines between a region marker and its end', () => {
    const source = lines(
      'fn main() {',
      '    // #region quick-start',
      '    let lacre = Lacre::new(&passphrase);',
      '    let token = lacre.seal(&value);',
      '    // #endregion',
      '}',
    )

    expect(regionsOf(source, RUST_FILE)).toEqual(
      new Map([
        [
          'quick-start',
          lines('let lacre = Lacre::new(&passphrase);', 'let token = lacre.seal(&value);'),
        ],
      ]),
    )
  })

  it('joins the segments of one id in file order with one blank line', () => {
    const source = lines(
      '// #region quick-start',
      "import { createLacre } from '@gn0m0-dei/lacre'",
      '// #endregion',
      '',
      'export const run = async () => {',
      '  // #region quick-start',
      '  const token = await lacre.seal(filters)',
      '  // #endregion',
      '  return token',
      '}',
    )

    expect(regionsOf(source, 'quick-start.ts').get('quick-start')).toBe(
      lines(
        "import { createLacre } from '@gn0m0-dei/lacre'",
        '',
        'const token = await lacre.seal(filters)',
      ),
    )
  })

  it('keeps the indentation inside a region and removes only what every line shares', () => {
    const source = lines(
      'func ExampleSeal() {',
      '\t// #region quick-start',
      '\tif err != nil {',
      '\t\tpanic(err)',
      '\t}',
      '\t// #endregion',
      '}',
    )

    expect(regionsOf(source, 'example_test.go').get('quick-start')).toBe(
      lines('if err != nil {', '\tpanic(err)', '}'),
    )
  })

  it('reads the Python markers', () => {
    const source = lines(
      'def quick_start() -> None:',
      '    # region quick-start',
      '    lacre = Lacre(passphrase)',
      '    # endregion',
    )

    expect(regionsOf(source, 'quick_start.py').get('quick-start')).toBe('lacre = Lacre(passphrase)')
  })

  it('drops the blank lines at the edges of a segment', () => {
    const source = lines('// #region errors', '', 'throw error', '', '// #endregion')

    expect(regionsOf(source, RUST_FILE).get('errors')).toBe('throw error')
  })

  it('reads CRLF line endings as LF', () => {
    const source = lines('// #region errors', 'throw error', '// #endregion')

    expect(regionsOf(source.replaceAll('\n', '\r\n'), RUST_FILE)).toEqual(
      regionsOf(source, RUST_FILE),
    )
  })

  it('returns no region for a file without markers', () => {
    expect(regionsOf(lines('fn main() {}'), RUST_FILE).size).toBe(0)
  })

  it('names the file and the line of a region that is never closed', () => {
    const source = lines('fn main() {', '    // #region quick-start', '    let a = 1;', '}')

    expect(() => regionsOf(source, RUST_FILE)).toThrow(
      'main.rs:2: region quick-start is never closed',
    )
  })

  it('names the file and the line of an end without its region', () => {
    expect(() => regionsOf(lines('// #endregion'), RUST_FILE)).toThrow(
      'main.rs:1: #endregion without #region',
    )
  })

  it('names the file and the line of a region opened inside another', () => {
    const source = lines('// #region a', '// #region b', '// #endregion', '// #endregion')

    expect(() => regionsOf(source, RUST_FILE)).toThrow('main.rs:2: region b opens inside region a')
  })

  it('names the file and the line of an id that is not kebab-case', () => {
    expect(() => regionsOf(lines('// #region Quick_Start', '// #endregion'), RUST_FILE)).toThrow(
      'main.rs:1: region id Quick_Start is not kebab-case',
    )
  })
})
