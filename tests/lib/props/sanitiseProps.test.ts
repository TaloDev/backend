import Prop from '../../../src/entities/prop.js'
import { maxArrayLength, PropScope } from '../../../src/lib/props/propLimits.js'
import {
  hardSanitiseProps,
  mergeAndSanitiseProps,
  RESERVED_PROP_KEY_MESSAGE,
  sanitiseProps,
} from '../../../src/lib/props/sanitiseProps.js'

function makeProp(key: string, value: string) {
  return new Prop(key, value)
}

describe('sanitiseProps', () => {
  it('should keep every value of a repeated array key', () => {
    const props = sanitiseProps({
      props: [
        { key: 'tags[]', value: 'a' },
        { key: 'tags[]', value: 'b' },
      ],
    })

    expect(props).toHaveLength(2)
  })
})

describe('mergeAndSanitiseProps', () => {
  describe('scalar keys', () => {
    it('should keep a new prop', () => {
      const { accepted } = mergeAndSanitiseProps({
        scope: PropScope.PlayerProp,
        prevProps: [],
        newProps: [{ key: 'foo', value: 'bar' }],
      })

      expect(accepted).toHaveLength(1)
      expect(accepted[0]).toMatchObject({ key: 'foo', value: 'bar' })
    })

    it('should override a prev prop with the same key', () => {
      const { accepted } = mergeAndSanitiseProps({
        scope: PropScope.PlayerProp,
        prevProps: [makeProp('foo', 'old')],
        newProps: [{ key: 'foo', value: 'new' }],
      })

      expect(accepted).toHaveLength(1)
      expect(accepted[0]).toMatchObject({ key: 'foo', value: 'new' })
    })

    it('should keep prev props whose keys are not in newProps', () => {
      const { accepted } = mergeAndSanitiseProps({
        scope: PropScope.PlayerProp,
        prevProps: [makeProp('a', '1'), makeProp('b', '2')],
        newProps: [{ key: 'a', value: 'updated' }],
      })

      expect(accepted).toHaveLength(2)
      expect(accepted.find((p) => p.key === 'a')?.value).toBe('updated')
      expect(accepted.find((p) => p.key === 'b')?.value).toBe('2')
    })

    it('should delete scalar props when their value is null', () => {
      const { accepted } = mergeAndSanitiseProps({
        scope: PropScope.PlayerProp,
        prevProps: [makeProp('foo', 'bar')],
        newProps: [{ key: 'foo', value: null }],
      })

      expect(accepted).toHaveLength(0)
    })

    it('should keep the last value of a repeated scalar key', () => {
      const { accepted } = mergeAndSanitiseProps({
        scope: PropScope.PlayerProp,
        prevProps: [],
        newProps: [
          { key: 'foo', value: 'first' },
          { key: 'foo', value: 'last' },
        ],
      })

      expect(accepted).toHaveLength(1)
      expect(accepted[0]).toMatchObject({ key: 'foo', value: 'last' })
    })

    it('should delete a scalar prop when its last value is null', () => {
      const { accepted } = mergeAndSanitiseProps({
        scope: PropScope.PlayerProp,
        prevProps: [makeProp('foo', 'bar')],
        newProps: [
          { key: 'foo', value: 'value' },
          { key: 'foo', value: null },
        ],
      })

      expect(accepted).toHaveLength(0)
    })
  })

  describe('array keys', () => {
    it('should store multiple props with the same [] key', () => {
      const { accepted } = mergeAndSanitiseProps({
        scope: PropScope.PlayerProp,
        prevProps: [],
        newProps: [
          { key: 'tags[]', value: 'a' },
          { key: 'tags[]', value: 'b' },
        ],
      })

      expect(accepted).toHaveLength(2)
      expect(accepted.map((p) => p.value).sort()).toEqual(['a', 'b'])
    })

    it('should replace all existing [] props with the same key', () => {
      const { accepted } = mergeAndSanitiseProps({
        scope: PropScope.PlayerProp,
        prevProps: [makeProp('tags[]', 'old1'), makeProp('tags[]', 'old2')],
        newProps: [
          { key: 'tags[]', value: 'new1' },
          { key: 'tags[]', value: 'new2' },
        ],
      })

      expect(accepted).toHaveLength(2)
      expect(accepted.map((p) => p.value).sort()).toEqual(['new1', 'new2'])
    })

    it('should delete all [] props with the given key when the value is null', () => {
      const { accepted } = mergeAndSanitiseProps({
        scope: PropScope.PlayerProp,
        prevProps: [makeProp('tags[]', 'a'), makeProp('tags[]', 'b')],
        newProps: [{ key: 'tags[]', value: null }],
      })

      expect(accepted).toHaveLength(0)
    })

    it('should deduplicate values within the same [] key', () => {
      const { accepted } = mergeAndSanitiseProps({
        scope: PropScope.PlayerProp,
        prevProps: [],
        newProps: [
          { key: 'tags[]', value: 'a' },
          { key: 'tags[]', value: 'a' },
          { key: 'tags[]', value: 'b' },
        ],
      })

      expect(accepted).toHaveLength(2)
      expect(accepted.map((p) => p.value).sort()).toEqual(['a', 'b'])
    })

    it('should not affect [] props with different keys', () => {
      const { accepted } = mergeAndSanitiseProps({
        scope: PropScope.PlayerProp,
        prevProps: [makeProp('colors[]', 'red')],
        newProps: [{ key: 'tags[]', value: 'a' }],
      })

      expect(accepted).toHaveLength(2)
      expect(accepted.find((p) => p.key === 'colors[]')?.value).toBe('red')
      expect(accepted.find((p) => p.key === 'tags[]')?.value).toBe('a')
    })

    it('should filter out null values from arrays', () => {
      const { accepted } = mergeAndSanitiseProps({
        scope: PropScope.PlayerProp,
        prevProps: [],
        newProps: [
          { key: 'tags[]', value: 'a' },
          { key: 'tags[]', value: 'b' },
          { key: 'tags[]', value: null },
        ],
      })

      expect(accepted).toHaveLength(2)
      expect(accepted.map((p) => p.value).sort()).toEqual(['a', 'b'])
    })
  })

  describe('array length limit', () => {
    it('should reject when a [] key exceeds the array limit', () => {
      const arrayLimit = maxArrayLength()
      const newProps = Array.from({ length: arrayLimit + 1 }, (_, i) => ({
        key: 'tags[]',
        value: String(i),
      }))

      const { accepted, rejected } = mergeAndSanitiseProps({
        prevProps: [],
        newProps,
        scope: PropScope.PlayerProp,
      })
      expect(rejected).toHaveLength(1)
      expect(rejected[0].error).toBe('PROP_ARRAY_TOO_LONG')
      expect(rejected[0].message).toBe(
        `Prop array length (${arrayLimit + 1}) for key 'tags[]' exceeds ${arrayLimit} items`,
      )
      expect(accepted.filter((p) => p.key === 'tags[]')).toHaveLength(0)
    })

    it('should not reject when a [] key is at the array limit', () => {
      const newProps = Array.from({ length: maxArrayLength() }, (_, i) => ({
        key: 'tags[]',
        value: String(i),
      }))

      const { rejected } = mergeAndSanitiseProps({
        prevProps: [],
        newProps,
        scope: PropScope.PlayerProp,
      })
      expect(rejected).toHaveLength(0)
    })
  })

  describe('extraFilter', () => {
    it('should drop props excluded by extraFilter', () => {
      const { accepted } = hardSanitiseProps({
        scope: PropScope.PlayerProp,
        props: [
          { key: 'secret_tags[]', value: 'internal' },
          { key: 'tags[]', value: 'public' },
        ],
        extraFilter: (p) => !p.key.startsWith('secret_'),
      })

      expect(accepted).toHaveLength(1)
      expect(accepted[0]).toMatchObject({ key: 'tags[]', value: 'public' })
    })
  })

  describe('reserved keys', () => {
    it('should report a repeated reserved key once', () => {
      const { rejected } = mergeAndSanitiseProps({
        scope: PropScope.PlayerProp,
        prevProps: [],
        newProps: [
          { key: 'META_BREAK_THINGS', value: 'first' },
          { key: 'META_BREAK_THINGS', value: 'last' },
        ],
      })

      expect(rejected).toHaveLength(1)
    })

    it('should reject new META_ props', () => {
      const { accepted, rejected } = mergeAndSanitiseProps({
        scope: PropScope.PlayerProp,
        prevProps: [],
        newProps: [
          { key: 'META_BREAK_THINGS', value: 'true' },
          { key: 'normal', value: 'value' },
        ],
      })

      expect(accepted).toHaveLength(1)
      expect(accepted[0]).toMatchObject({ key: 'normal', value: 'value' })
      expect(rejected).toStrictEqual([
        {
          key: 'META_BREAK_THINGS',
          error: 'PROP_KEY_RESERVED',
          message: RESERVED_PROP_KEY_MESSAGE,
        },
      ])
    })

    it('should keep stored META_ props that the request does not touch', () => {
      const { accepted } = mergeAndSanitiseProps({
        scope: PropScope.PlayerProp,
        prevProps: [makeProp('META_DEV_BUILD', '1')],
        newProps: [{ key: 'normal', value: 'value' }],
      })

      expect(accepted).toHaveLength(2)
      expect(accepted.find((p) => p.key === 'META_DEV_BUILD')?.value).toBe('1')
    })

    it('should not overwrite a stored META_ prop', () => {
      const { accepted, rejected } = mergeAndSanitiseProps({
        scope: PropScope.PlayerProp,
        prevProps: [makeProp('META_DEV_BUILD', '1')],
        newProps: [{ key: 'META_DEV_BUILD', value: '0' }],
      })

      expect(accepted).toHaveLength(1)
      expect(accepted[0]).toMatchObject({ key: 'META_DEV_BUILD', value: '1' })
      expect(rejected).toHaveLength(1)
    })

    it('should ignore a reserved prop that keeps its stored value', () => {
      const { accepted, rejected } = mergeAndSanitiseProps({
        scope: PropScope.PlayerProp,
        prevProps: [makeProp('META_DEV_BUILD', '1')],
        newProps: [
          { key: 'META_DEV_BUILD', value: '1' },
          { key: 'level', value: '5' },
        ],
      })

      expect(accepted).toHaveLength(2)
      expect(accepted.find((p) => p.key === 'level')?.value).toBe('5')
      expect(rejected).toHaveLength(0)
    })

    it('should allow META_ props from a trusted source', () => {
      const { accepted, rejected } = hardSanitiseProps({
        scope: PropScope.PlayerProp,
        props: [{ key: 'META_STEAMWORKS_VAC_BANNED', value: 'false' }],
        allowReservedKeys: true,
      })

      expect(rejected).toHaveLength(0)
      expect(accepted).toHaveLength(1)
      expect(accepted[0]).toMatchObject({ key: 'META_STEAMWORKS_VAC_BANNED', value: 'false' })
    })

    it('should reject META_ props at the game boundary', () => {
      const { accepted, rejected } = hardSanitiseProps({
        scope: PropScope.PlayerProp,
        props: [{ key: 'META_STEAMWORKS_VAC_BANNED', value: 'false' }],
      })

      expect(accepted).toHaveLength(0)
      expect(rejected).toStrictEqual([
        {
          key: 'META_STEAMWORKS_VAC_BANNED',
          error: 'PROP_KEY_RESERVED',
          message: RESERVED_PROP_KEY_MESSAGE,
        },
      ])
    })
  })

  describe('mixed scalar and array keys', () => {
    it('should handle scalar and array props together', () => {
      const { accepted } = mergeAndSanitiseProps({
        scope: PropScope.PlayerProp,
        prevProps: [makeProp('name', 'Alice'), makeProp('tags[]', 'old')],
        newProps: [
          { key: 'name', value: 'Bob' },
          { key: 'tags[]', value: 'new1' },
          { key: 'tags[]', value: 'new2' },
        ],
      })

      expect(accepted).toHaveLength(3)
      expect(accepted.find((p) => p.key === 'name')?.value).toBe('Bob')

      const tags = accepted
        .filter((p) => p.key === 'tags[]')
        .map((p) => p.value)
        .sort()
      expect(tags).toEqual(['new1', 'new2'])
    })
  })
})
