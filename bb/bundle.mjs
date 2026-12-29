import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const template = await readFile('../web/index.html','utf8')
const icon = await readFile('../web/icon.svg')
const body = template.split('<body>')[1].split('<script')[0]
  .replace('/icon.svg','data:image/svg+xml;base64,' + icon.toString('base64'))
const css = await readFile('../web/style.css','utf8')
const bundle = await build({
  entryPoints:['../web/app.js'], bundle:true, format:'esm', write:false,
  plugins:[{name:'shared-model',setup(b) {
    b.onResolve({filter:/^\.\/model\.js$/},() => ({path:resolve('../herdr/task-kit/model.js')}))
  }}],
})
const js = bundle.outputFiles[0].text
await writeFile('page.generated.js','export default ' + JSON.stringify({body,css,js}) + '\n')
