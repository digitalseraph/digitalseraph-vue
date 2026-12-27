#!/usr/bin/env node
// Sums the gzip size of every module script a prerendered HTML file loads
// (<link rel="modulepreload"> and <script type="module" src>) and fails when
// the total exceeds the budget.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'

const USAGE = 'usage: node scripts/check-route-budget.mjs <htmlFile> <budgetBytes>'

const [htmlFile, budgetArg, ...extra] = process.argv.slice(2)
const budget = Number(budgetArg)
if (!htmlFile || extra.length || !/^\d+$/.test(budgetArg ?? '')) {
  console.error(USAGE)
  process.exit(2)
}

// Site root = nearest ancestor of the HTML file that contains `_nuxt/`.
function findSiteRoot(file) {
  let dir = dirname(resolve(file))
  while (!existsSync(join(dir, '_nuxt'))) {
    const parent = dirname(dir)
    if (parent === dir) return dirname(resolve(file))
    dir = parent
  }
  return dir
}

const html = readFileSync(htmlFile, 'utf8')
const tags = html.match(/<(?:link|script)\b[^>]*>/g) ?? []
const refs = new Set()
for (const tag of tags) {
  const isPreload = /^<link\b/.test(tag) && /\brel=["']modulepreload["']/.test(tag)
  const isModule = /^<script\b/.test(tag) && /\btype=["']module["']/.test(tag)
  if (!isPreload && !isModule) continue
  const ref = tag.match(/\b(?:href|src)=["']([^"']+)["']/)?.[1]
  if (ref) refs.add(ref.split(/[?#]/)[0])
}

const root = findSiteRoot(htmlFile)
let total = 0
for (const ref of refs) {
  const path = join(root, ref)
  if (!existsSync(path)) {
    console.error(`error: referenced asset not found: ${ref} (looked at ${path})`)
    process.exit(1)
  }
  total += gzipSync(readFileSync(path)).length
}

console.log(`route JS: ${total} bytes gzip (budget ${budget})`)
process.exit(total > budget ? 1 : 0)
