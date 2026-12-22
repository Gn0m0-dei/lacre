import { createLacre, InvalidTokenError } from '@gn0m0-dei/lacre'

const lacre = createLacre({ passphrase: 'test-vectors-only-passphrase' })

const check = (condition, what) => {
  if (!condition) {
    throw new Error(`lacre smoke test failed: ${what}`)
  }
}

const known = await lacre.open('IAmOYwrQrKhMunX_3oeb46wekatCtBwHDl1RNrH-e6VQ2gY')
check(known.value === true, 'the known token')

const filters = { search: 'lamp', status: ['active', 'pending'] }
const token = await lacre.seal(filters, { expiresIn: 60, purpose: 'smoke' })
const opened = await lacre.open(token, { purpose: 'smoke' })
check(JSON.stringify(opened.value) === JSON.stringify(filters), 'the round trip')
check(opened.expiresAt > new Date(), 'the expiry')

const failure = await lacre.open(token).catch((error) => error)
check(failure instanceof InvalidTokenError, 'the purpose')

console.log('lacre smoke test passed')
