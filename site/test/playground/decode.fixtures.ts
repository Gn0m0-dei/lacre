import type { PastedCase, WrappingCase } from './playground.model.ts'
import { negativeVector, positiveVector } from './vectors.fixtures.ts'

export const { token: TOKEN, value: VALUE } = positiveVector('grid-filters')

export const { token: SHORT_TOKEN, value: SHORT_VALUE } = positiveVector('expiry-largest')

export const { token: OLD_TOKEN } = negativeVector('version-1')

const LONG_TITLE = 'Introducing-our-new-collection-of-lamps-for-the-living-room-and-kitchen'

const CLICK_ID = `IwY2xjaw${'Mx7q'.repeat(30)}`

const LINE_LENGTH = 30

const EMAIL_LINE_LENGTH = 60

const inLines = (text: string, separator: string, length = LINE_LENGTH) =>
  text.replaceAll(new RegExp(`.{${length}}(?=.)`, 'g'), (line) => `${line}${separator}`)

export const WRAPPING_CASES: readonly WrappingCase[] = [
  { title: 'nothing around it', wrap: (token) => token },
  { title: 'spaces and line breaks around it', wrap: (token) => `\n  ${token}\t\r\n` },
  { title: 'a path', wrap: (token) => `https://shop.example/open/${token}` },
  { title: 'a path that goes on', wrap: (token) => `https://shop.example/${token}/print?page=3` },
  { title: 'a query', wrap: (token) => `https://shop.example/?a=1&filters=${token}&b=2` },
  { title: 'a fragment', wrap: (token) => `https://shop.example/list#${token}` },
  { title: 'a named value of the fragment', wrap: (token) => `https://shop.example/#s=${token}` },
  { title: 'a link with no https', wrap: (token) => `shop.example/open/${token}` },
  {
    title: 'a link encoded inside another',
    wrap: (token) => `https://a.example/?to=https%3A%2F%2Fb.example%2F${token}`,
  },
  {
    title: 'a link encoded twice',
    wrap: (token) => `https://a.example/?to=https%253A%252F%252Fb.example%252F${token}%2526c=1`,
  },
  {
    title: 'a message with a link',
    wrap: (token) => `Here it is: <https://shop.example/${token}>. Bye!`,
  },
  {
    title: 'a link that a social network has marked',
    wrap: (token) => `https://shop.example/open/${token}?x=1&fbclid=${CLICK_ID}`,
  },
  {
    title: 'a link with a long title',
    wrap: (token) => `https://shop.example/${LONG_TITLE}/${token}`,
  },
  {
    title: 'a link with an older token first',
    wrap: (token) => `https://shop.example/${OLD_TOKEN}?filters=${token}`,
  },
  { title: 'quotes', wrap: (token) => `"${token}"` },
  { title: 'two angle brackets', wrap: (token) => `<<${token}>>` },
  { title: 'a name before it', wrap: (token) => `filters=${token}` },
  { title: 'a full stop after it', wrap: (token) => `${token}.` },
  { title: 'an equals sign after it', wrap: (token) => `${token}=` },
  { title: 'a zero-width space after it', wrap: (token) => `${token}\u200b` },
  { title: 'lines of an email', wrap: (token) => inLines(token, '\r\n') },
  { title: 'lines that became spaces', wrap: (token) => inLines(token, ' ') },
  {
    title: 'a link broken into lines before the token is long enough',
    wrap: (token) => `https://shop.example/open/${inLines(token, '\n')}`,
  },
]

export const EMAIL_CASES: readonly WrappingCase[] = [
  {
    title: 'a broken link and a goodbye',
    wrap: (token) =>
      `Open https://a.example/o/${inLines(token, '\n', EMAIL_LINE_LENGTH)}\n\nThanks`,
  },
  {
    title: 'a broken token between a greeting and a goodbye',
    wrap: (token) =>
      `Hello,\r\n\r\n${inLines(token, '\r\n', EMAIL_LINE_LENGTH)}\r\n \r\nThanks, Ana`,
  },
  { title: 'a goodbye on the next line', wrap: (token) => `${token}\nThanks` },
  { title: 'a goodbye under a link', wrap: (token) => `https://a.example/${token}\nThanks` },
  {
    title: 'another link on the next line',
    wrap: (token) => `https://a.example/${token}\nhttps://a.example/help`,
  },
]

export const NO_TOKEN_CASES: readonly PastedCase[] = [
  { title: 'a word', text: 'Kitchen' },
  { title: 'a short word that starts as a token does', text: 'IMPORTANT' },
  { title: 'a link with a brand', text: 'https://shop.example/IKEA/lamps' },
  { title: 'a sentence with a slash', text: 'IMPORTANT: open it / now' },
  {
    title: 'a long sentence',
    text: 'IN A FEW DAYS we will send you the new collection of lamps and sofas',
  },
  { title: 'a link with no token', text: 'https://shop.example/products?page=3#top' },
  { title: 'a title', text: 'https://shop.example/How-to-choose-a-lamp-for-your-room' },
  { title: 'a title alone', text: 'Furniture-for-the-living-room' },
  { title: 'a long title', text: `https://shop.example/${LONG_TITLE}` },
  { title: 'the start of a token', text: TOKEN.slice(0, 21) },
  { title: 'a token of no known version', text: negativeVector('version-bit-changed').token },
]

export const BRAND_TITLE =
  'IKEA-lamps-for-the-living-room-the-kitchen-the-bedroom-and-every-other-room-of-the-house'

export const TWO_TOKENS_CASES: readonly PastedCase[] = [
  { title: 'the long one first', text: `${TOKEN}, ${SHORT_TOKEN}` },
  { title: 'the long one last, on another line', text: `${SHORT_TOKEN}\n${TOKEN}` },
  { title: 'the long one first, on another line', text: `${TOKEN}\n${SHORT_TOKEN}` },
  { title: 'the long one last', text: `${SHORT_TOKEN}, ${TOKEN}` },
]
