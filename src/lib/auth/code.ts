import crypto from 'node:crypto'

// I, L, O, S and Z can be ambiguous so they're not included
const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRTUVWXY'

const CODE_LENGTH = 6

const NUMERIC_CODE_SPACE = 10 ** CODE_LENGTH

export function generateAlphanumericCode() {
  const chars = Array.from({ length: CODE_LENGTH }).map(() => {
    return CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]
  })

  return chars.join('')
}

export function generateNumericCode() {
  return crypto.randomInt(NUMERIC_CODE_SPACE).toString().padStart(CODE_LENGTH, '0')
}

export function generatePlayerAuthCode(alphanumeric: boolean) {
  if (alphanumeric) {
    return generateAlphanumericCode()
  }

  return generateNumericCode()
}

export function normaliseCode(code: string) {
  return code.trim().toUpperCase()
}
