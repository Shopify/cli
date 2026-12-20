#!/usr/bin/env node

import {enableCompileCache} from 'node:module'

if (enableCompileCache) enableCompileCache()

process.removeAllListeners('warning')

const {launchCLI} = await import('../dist/launcher.js')
launchCLI(import.meta.url)
