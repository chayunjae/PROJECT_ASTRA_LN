import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

const runtimeNotices = [
  'three', 'react', 'react-dom', 'scheduler', '@fontsource/barlow-condensed', '@fontsource/ibm-plex-mono', 'pretendard',
]

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 880,
  },
  plugins: [{
    name: 'afterline-license-notices',
    generateBundle() {
      const source = runtimeNotices.map(name => {
        const folder = 'node_modules/' + name + '/'
        const { version } = JSON.parse(readFileSync(folder + 'package.json', 'utf8'))
        const license = name === 'pretendard' ? 'dist/LICENSE.txt' : 'LICENSE'
        return name + ' ' + version + '\n\n' + readFileSync(folder + license, 'utf8')
      }).join('\n\n' + '-'.repeat(70) + '\n\n')
      this.emitFile({ type: 'asset', fileName: 'THIRD-PARTY-NOTICES.txt', source })
    },
  }],
})
