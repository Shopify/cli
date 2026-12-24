#!/usr/bin/env node
// Prints the GitHub release notes for a version from the packages' changelogs: each entry once,
// grouped by area under "What's Changed", the layout bin/create-notification-pr.js reads. Within an
// area, entries keep the changelog's bump type as a "####" heading (Breaking, New, Fixed), which that
// script skips, so a minor release shows its features apart from its fixes.
// Usage: node .github/scripts/release-notes.js <version>
import {existsSync, readFileSync, readdirSync} from 'node:fs'
import {join} from 'node:path'

const version = process.argv[2]
if (!version) {
  console.error('Usage: node .github/scripts/release-notes.js <version>')
  process.exit(1)
}

// An entry that several packages list goes under the first of these areas that lists it.
const areaOfPackage = {app: 'App', store: 'Store', theme: 'Theme'}
const areas = ['App', 'Store', 'Theme', 'CLI']
// Only the packages that release together share the release's version. A package outside the
// fixed group can have an old changelog section with the same version number.
const releasedPackages = new Set(JSON.parse(readFileSync('.changeset/config.json', 'utf8')).fixed.flat())
// Stable lines keep changesets' default formatter, which starts each entry with a commit hash.
const commitPrefix = /^[0-9a-f]{7}: /
// The headings changesets writes for each bump type, and the group each one gets in the notes.
// Entries under no such heading, as in old changelogs, go first, under the area alone.
const groupOfHeading = {'### Major Changes': 'Breaking', '### Minor Changes': 'New', '### Patch Changes': 'Fixed'}
const groups = ['', 'Breaking', 'New', 'Fixed']

// The version's entries in a changelog, as [{group, text}].
function changelogEntries(changelog) {
  const lines = changelog.split('\n')
  const start = lines.indexOf(`## ${version}`)
  if (start === -1) return []
  const end = lines.findIndex((line, index) => index > start && line.startsWith('## '))
  const entries = []
  let entry
  let group = ''
  for (const line of lines.slice(start + 1, end === -1 ? undefined : end)) {
    if (line.startsWith('- ')) {
      entry = {group, lines: [line]}
      entries.push(entry)
    } else if (line.startsWith('#')) {
      entry = undefined
      group = groupOfHeading[line.trim()] ?? ''
    } else if (entry && (line.startsWith('  ') || line.trim() === '')) {
      // An entry's own blank lines matter inside its code blocks and lists.
      entry.lines.push(line)
    }
  }
  return entries
    .filter(({lines: [firstLine]}) => !firstLine.startsWith('- Updated dependencies'))
    .map(({group, lines: [firstLine, ...otherLines]}) => {
      const text = [`* ${firstLine.slice(2).replace(commitPrefix, '')}`, ...otherLines].join('\n')
      return {group, text: text.trimEnd()}
    })
}

const packageDirectories = readdirSync('packages').sort((a, b) => {
  const areaIndex = (directory) => areas.indexOf(areaOfPackage[directory] ?? 'CLI')
  return areaIndex(a) - areaIndex(b) || a.localeCompare(b)
})
const entriesByArea = new Map(areas.map((area) => [area, []]))
const seen = new Set()
for (const directory of packageDirectories) {
  const changelogPath = join('packages', directory, 'CHANGELOG.md')
  const manifestPath = join('packages', directory, 'package.json')
  if (!existsSync(changelogPath) || !existsSync(manifestPath)) continue
  if (!releasedPackages.has(JSON.parse(readFileSync(manifestPath, 'utf8')).name)) continue
  for (const entry of changelogEntries(readFileSync(changelogPath, 'utf8'))) {
    if (seen.has(entry.text)) continue
    seen.add(entry.text)
    entriesByArea.get(areaOfPackage[directory] ?? 'CLI').push(entry)
  }
}

if (seen.size === 0) {
  console.error(`No changelog entries for ${version}`)
  process.exit(1)
}

// One area's entries: the untyped ones, then a "####" heading over each group that has entries.
function areaSection(area) {
  const entries = entriesByArea.get(area)
  const blocks = groups
    .map((group) => [group ? `#### ${group}` : undefined, ...entries.filter((entry) => entry.group === group).map(({text}) => text)])
    .filter((block) => block.length > 1)
    .map((block) => block.filter(Boolean).join('\n'))
  return `### ${area}\n${blocks.join('\n\n')}`
}

const sections = areas.filter((area) => entriesByArea.get(area).length > 0).map(areaSection)
console.log(["## What's Changed", ...sections].join('\n\n'))
