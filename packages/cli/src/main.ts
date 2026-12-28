#!/usr/bin/env node
import { words } from './words.ts'

// Checked before the rest is loaded, because an older Node already fails there, with an error that does not say why.
if (Number(process.versions.node.split('.')[0]) < 24) {
  console.error(words.oldNode(process.versions.node))
  process.exitCode = 1
} else await import('./start.ts')
