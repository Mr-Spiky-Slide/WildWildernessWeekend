#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p dist/server dist/.openai
cp .openai/hosting.json dist/.openai/
cp -R drizzle dist/
node --input-type=module <<'JS'
import {readFileSync, writeFileSync, existsSync} from 'node:fs'
const read = file => readFileSync(file, 'utf8')
const assets = existsSync('../app.js') ? '..' : 'public'
const html = JSON.stringify(read(assets + '/index.html'))
const script = JSON.stringify(read(assets + '/app.js'))
writeFileSync('dist/server/index.js', read('worker/index.js') + '\nconst html = '+html+'\nconst script = '+script+'\n')
JS
