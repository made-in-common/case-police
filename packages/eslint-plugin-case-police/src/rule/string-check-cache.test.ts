import type { RuleOption } from '../types'
import { buildRegex, replaceCore } from 'case-police'
import { Linter } from 'eslint'
import { beforeEach, expect, it, vi } from 'vitest'
import rule from './string-check'

const loadDict = vi.hoisted(() => vi.fn((options: RuleOption) => options.dict))
vi.mock('case-police', { spy: true })
vi.mock('synckit', () => ({ createSyncFn: () => loadDict }))

const linter = new Linter()
function check(value: string, ignore: string[] = []) {
  return linter.verify('const a = "FooBar"; const b = "FooBar"', {
    plugins: { test: { rules: { check: rule } } },
    rules: { 'test/check': ['error', { noDefault: true, dict: { foobar: value }, ignore }] },
  }).map(message => message.fix?.text)
}

beforeEach(() => {
  vi.clearAllMocks()
})

it('reuses the dictionary across files without sharing ignore lists', () => {
  expect(check('FooBAR')).toEqual(['FooBAR', 'FooBAR'])
  expect(check('FooBAR', ['foobar'])).toEqual([])
  expect(check('FOOBar')).toEqual(['FOOBar', 'FOOBar'])
  expect(check('FooBAR')).toEqual(['FooBAR', 'FooBAR'])
  expect(loadDict).toHaveBeenCalledTimes(2)
  expect(buildRegex).toHaveBeenCalledTimes(2)
  for (const call of vi.mocked(replaceCore).mock.calls)
    expect(call[4]).toBeInstanceOf(RegExp)
})

it('evicts the first of ten dictionaries even after a cache hit', () => {
  for (let i = 0; i < 10; i++)
    check(`FooBar${i}`)

  check('FooBar0')
  expect(loadDict).toHaveBeenCalledTimes(10)

  check('FooBar10')
  check('FooBar1')
  expect(loadDict).toHaveBeenCalledTimes(11)

  expect(check('FooBar0')).toEqual(['FooBar0', 'FooBar0'])
  expect(loadDict).toHaveBeenCalledTimes(12)
  expect(buildRegex).toHaveBeenCalledTimes(12)
})

it('skips regex compilation for files without text to check', () => {
  const messages = linter.verify('const n = 1', {
    plugins: { test: { rules: { check: rule } } },
    rules: { 'test/check': ['error', { noDefault: true, dict: { 'foo(bar': 'Foo(Bar' } }] },
  })
  expect(messages).toEqual([])
  expect(buildRegex).not.toHaveBeenCalled()
})
