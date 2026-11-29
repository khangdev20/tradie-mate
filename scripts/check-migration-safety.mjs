import { readdirSync, readFileSync } from 'node:fs'
import { basename, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const migrationDirectories = ['tradie-mate-api/drizzle', 'tradie-mate-business/db/drizzle']
const files = process.argv.slice(2)
if (files.length === 0) {
  for (const directory of migrationDirectories) {
    const path = join(root, directory)
    files.push(...readdirSync(path).filter((name) => name.endsWith('.sql')).sort()
      .map((name) => join(path, name)))
  }
}

// Keep quoted values and identifiers intact, skip comments, and track line numbers
// across statements written on more than one line.
function tokenize(sql) {
  const tokens = []
  const approvals = new Set()
  const pattern = /--[^\r\n]*|\/\*[\s\S]*?\*\/|"(?:[^"]|"")*"|'(?:[^']|'')*'|\$[\w]*\$|[a-z_][\w$]*|\s+|\S/gi
  let line = 1
  for (const [raw] of sql.matchAll(pattern)) {
    if (/^--\s*allow:\s*ADR-\d{4}\s*$/.test(raw)) {
      approvals.add(line)
    } else if (!/^(?:--|\/\*|\s)/.test(raw)) {
      tokens.push({ value: /^[a-z_]/i.test(raw) ? raw.toUpperCase() : raw, line })
    }
    line += raw.split('\n').length - 1
  }
  return { tokens, approvals }
}

function checkMigration(file, sql) {
  const { tokens, approvals } = tokenize(sql)
  const values = tokens.map(({ value }) => value)
  const rename = ['ALTER', 'TABLE', '"tradie_groups"', 'RENAME', 'TO', '"organisations"']
  let hasRename = false

  function report(line, message) {
    console.error(file + ':' + line + ': ' + message)
    process.exitCode = 1
  }

  for (let index = 0; index < values.length; index++) {
    const [first, second, third] = values.slice(index, index + 3)
    let operation
    let line = tokens[index].line

    if (first === 'DROP' && (second === 'TABLE' || second === 'COLUMN')) {
      operation = first + ' ' + second
    } else if (first === 'SET' && second === 'NOT' && third === 'NULL') {
      operation = 'SET NOT NULL'
    } else if (first === 'ALTER') {
      if (rename.every((word, offset) => values[index + offset] === word)) {
        hasRename = true
      }
      const column = index + (second === 'COLUMN' ? 2 : 1)
      const type = values[column + 1] === 'SET' && values[column + 2] === 'DATA'
        ? column + 3
        : column + 1
      if (values[type] === 'TYPE') {
        line = tokens[type].line
        operation = 'ALTER COLUMN … TYPE'
      }
    }

    if (operation && !approvals.has(line)) {
      report(line, operation + ' requires an inline -- allow: ADR-xxxx comment')
    }
  }

  if (basename(file).includes('0008') && !hasRename) {
    report(1, 'Expected ALTER TABLE "tradie_groups" RENAME TO "organisations"')
  }
}

for (const file of files) {
  try {
    checkMigration(relative(root, file), readFileSync(file, 'utf8'))
  } catch (error) {
    console.error(file + ': ' + error.message)
    process.exitCode = 1
  }
}
if (!process.exitCode) console.log('Migration safety passed for ' + files.length + ' files.')
