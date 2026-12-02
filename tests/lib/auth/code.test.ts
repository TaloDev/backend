import {
  generateAlphanumericCode,
  generateNumericCode,
  generatePlayerAuthCode,
  normaliseCode,
} from '../../../src/lib/auth/code.js'

const ALPHANUMERIC_CODE_PATTERN = /^[0-9ABCDEFGHJKMNPQRTUVWXY]{6}$/
const NUMERIC_CODE_PATTERN = /^\d{6}$/

describe('generateAlphanumericCode', () => {
  it('should always return exactly 6 characters from the alphabet', () => {
    const codes = Array.from({ length: 1000 }).map(() => generateAlphanumericCode())

    for (const code of codes) {
      expect(code).toMatch(ALPHANUMERIC_CODE_PATTERN)
    }
  })
})

describe('generateNumericCode', () => {
  it('should always return exactly 6 digits', () => {
    const codes = Array.from({ length: 1000 }).map(() => generateNumericCode())

    for (const code of codes) {
      expect(code).toMatch(NUMERIC_CODE_PATTERN)
    }
  })
})

describe('generatePlayerAuthCode', () => {
  it('should generate an alphanumeric code when alphanumeric codes are enabled', () => {
    expect(generatePlayerAuthCode(true)).toMatch(ALPHANUMERIC_CODE_PATTERN)
  })

  it('should generate a numeric code when alphanumeric codes are disabled', () => {
    expect(generatePlayerAuthCode(false)).toMatch(NUMERIC_CODE_PATTERN)
  })
})

describe('normaliseCode', () => {
  it('should ignore case and surrounding space', () => {
    expect(normaliseCode(' ab12cd ')).toBe('AB12CD')
    expect(normaliseCode('123456')).toBe('123456')
  })
})
