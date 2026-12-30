// A small Solidity highlighter. It colours tokens and never changes the text.
import { escapeHtml } from './dom.js'

const KEYWORDS = `
  pragma solidity event emit override virtual contract modifier constant immutable library if
  else abstract as import constructor function return external public private internal view
  pure payable returns struct enum unchecked for while new delete revert require assembly let
  error mapping break continue is interface
`
  .trim()
  .split(/\s+/)
  .join('|')

// Order matters: comments and strings come first so that keywords inside them stay plain.
const TOKENS = [
  { className: 'comment', pattern: /\/\/[^\n]*|\/\*[\s\S]*?\*\// },
  { className: 'lit', pattern: /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/ },
  { className: 'kw', pattern: new RegExp(`\\b(?:${KEYWORDS})\\b`) },
  {
    className: 'ty',
    pattern: /\b(?:u?int\d*|bool|bytes\d*|address|string|memory|storage|calldata)\b/,
  },
  { className: 'num', pattern: /\b(?:0x[\da-fA-F]+|\d[0-9_]*(?:\.[\d_]+)*|true|false)\b/ },
  { className: 'fn', pattern: /\b[a-zA-Z_$][\w$]*(?=\s*\()/ },
  { className: 'ty', pattern: /\b[A-Z][\w$]*\b/ },
]

const TOKEN_PATTERN = new RegExp(TOKENS.map(({ pattern }) => `(${pattern.source})`).join('|'), 'g')

/** Return the source as escaped HTML with a span around each token. */
export function highlightSolidity(source) {
  let html = ''
  let cursor = 0
  for (const match of source.matchAll(TOKEN_PATTERN)) {
    const [token, ...groups] = match
    const { className } = TOKENS[groups.findIndex((group) => group !== undefined)]
    html += escapeHtml(source.slice(cursor, match.index))
    html += `<span class="${className}">${escapeHtml(token)}</span>`
    cursor = match.index + token.length
  }
  return html + escapeHtml(source.slice(cursor))
}
