/**
 * Keeps every translated part of the site complete. A folder with a `lang` folder is
 * translated: its text goes through `t`, `tn` or `msg`, and each language has exactly those
 * sentences. See docs/localization.md.
 */
import { parseSync } from '@swc/core'

import { LOCALES } from '@/i18n/locale'

// The frontend tsconfig ships no Node types; see mandarinBoundary.test.ts.
declare function require(moduleName: string): unknown
declare const process: { cwd(): string }

const { existsSync, readdirSync, readFileSync } = require('node:fs') as {
  existsSync(target: string): boolean
  readdirSync(directory: string, options?: { recursive: boolean, encoding: 'utf8' }): string[]
  readFileSync(file: string, encoding: 'utf8'): string
}
const path = require('node:path') as {
  join(...parts: string[]): string
  relative(from: string, to: string): string
}

const ROOT = process.cwd()
const GAMES = path.join(ROOT, 'resources/js/games')
const TRANSLATED = LOCALES.filter((locale) => locale !== 'en')
/** Attributes a player reads or hears. */
const TEXT_PROPS = new Set(['alt', 'aria-description', 'aria-label', 'aria-roledescription', 'aria-valuetext', 'body', 'description', 'hint', 'label', 'message', 'placeholder', 'title'])
/** Text that is the same in every language. */
const UNTRANSLATED = new Set(['2048', 'MQ', 'VIP'])

type Node = Record<string, unknown> & { type?: string }

interface SourceText {
  keys: Set<string>
  /** Text shown without going through `t`. */
  raw: string[]
}

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file) && !file.includes('__tests__'))
    .map((file) => path.join(directory, file))
}

function isTextProp(name: string): boolean {
  return TEXT_PROPS.has(name) || name.endsWith('Label')
}

/** Whether an element says it is English, as test tools and a game's English content do. */
function isMarkedEnglish(node: Node): boolean {
  const attributes = (node.opening as Node | undefined)?.attributes as Node[] | undefined

  return node.type === 'JSXElement' && !!attributes?.some((attribute) => attribute.type === 'JSXAttribute'
    && (attribute.name as Node).value === 'lang' && literalText(attribute.value) === 'en')
}

/** `<style>` holds CSS, not text. */
function isStyleSheet(node: Node): boolean {
  return node.type === 'JSXElement' && ((node.opening as Node).name as Node).value === 'style'
}

function isNode(value: unknown): value is Node {
  return typeof value === 'object' && value !== null
}

function literalText(node: unknown): string | null {
  if (!isNode(node)) return null
  if (node.type === 'StringLiteral') return node.value as string
  if (node.type === 'TemplateLiteral') return (node.quasis as { cooked?: string }[]).map((quasi) => quasi.cooked ?? '').join('…')

  return null
}

function readSourceText(files: readonly string[]): SourceText {
  const found: SourceText = { keys: new Set(), raw: [] }

  for (const file of files) {
    const tsx = file.endsWith('.tsx')
    const reportRaw = (text: string): void => {
      if (/\p{L}{2}/u.test(text) && !UNTRANSLATED.has(text.trim())) found.raw.push(`${path.relative(ROOT, file)}: ${text.trim()}`)
    }
    /** Looks for bare text among the values an expression can show: `a ? 'x' : 'y'`, `a && 'x'`. */
    const checkShown = (node: unknown): void => {
      if (!isNode(node)) return
      const text = literalText(node)
      if (text !== null) reportRaw(text)
      else if (node.type === 'ConditionalExpression') [node.consequent, node.alternate].forEach(checkShown)
      else if (node.type === 'BinaryExpression' && ['&&', '||', '??', '+'].includes(node.operator as string)) [node.left, node.right].forEach(checkShown)
      else if (node.type === 'ParenthesisExpression' || node.type === 'JSXExpressionContainer') checkShown(node.expression)
    }
    const visit = (node: unknown): void => {
      if (Array.isArray(node)) {
        node.forEach(visit)

        return
      }
      if (!isNode(node) || isMarkedEnglish(node) || isStyleSheet(node)) return

      if (node.type === 'CallExpression') {
        const callee = node.callee as Node
        const argument = (node.arguments as { expression: Node }[])[0]?.expression
        if (callee.type === 'Identifier' && ['t', 'tn', 'tRich', 'msg'].includes(callee.value as string) && argument) {
          const key = literalText(argument)
          if (argument.type === 'TemplateLiteral') found.raw.push(`${path.relative(ROOT, file)}: use a placeholder, not a template: ${key}`)
          else if (key !== null) found.keys.add(key)
        }
      } else if (node.type === 'JSXText') {
        reportRaw(node.value as string)
      } else if (node.type === 'JSXElement' || node.type === 'JSXFragment') {
        (node.children as Node[]).filter((child) => child.type === 'JSXExpressionContainer').forEach(checkShown)
      } else if (node.type === 'JSXAttribute' && isTextProp((node.name as Node).value as string)) {
        checkShown(node.value)
      }

      Object.values(node).forEach(visit)
    }
    visit(parseSync(readFileSync(file, 'utf8'), { syntax: 'typescript', tsx }).body)
  }

  return found
}

function placeholders(sentence: string): string[] {
  return [...new Set(sentence.match(/:[a-z][A-Za-z]*/g))].sort()
}

function readMessages(directory: string, locale: string): Record<string, string> {
  return JSON.parse(readFileSync(path.join(directory, 'lang', `${locale}.json`), 'utf8')) as Record<string, string>
}

const parts = readdirSync(GAMES).filter((name) => existsSync(path.join(GAMES, name, 'lang')))

describe.each(parts)('translations of %s', (part) => {
  const directory = path.join(GAMES, part)
  // The shared parts have no `lang` folder of their own, so their text is in `_shared`.
  const files = part === '_shared'
    ? [...sourceFiles(directory), ...sourceFiles(path.join(ROOT, 'resources/js/components')), path.join(GAMES, 'PortraitGameShell.tsx')]
    : sourceFiles(directory)
  const source = readSourceText(files)

  it('shows no text that skips translation', () => {
    expect(source.raw).toEqual([])
  })

  it.each(TRANSLATED)('has every sentence in %s', (locale) => {
    const messages = readMessages(directory, locale)

    expect(Object.keys(messages).sort()).toEqual([...source.keys].sort())

    for (const [english, translated] of Object.entries(messages)) {
      expect(translated.trim()).not.toBe('')
      expect({ english, placeholders: placeholders(translated) }).toEqual({ english, placeholders: placeholders(english) })
      const forms = !english.includes('|') || locale.startsWith('zh') ? 1 : 2
      expect({ english, forms: translated.split('|').length }).toEqual({ english, forms })
    }
  })
})
