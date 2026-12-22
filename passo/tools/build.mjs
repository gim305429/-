// src/ 를 묶어 외부 파일이 필요 없는 index.html 하나를 만든다
import {buildSync} from 'esbuild';
import fs from 'fs';
for (const [entry, page, out] of [['src/gapp.js', 'pages/game.html', 'index.html']]) {
  const r = buildSync({entryPoints: [entry], bundle: true, format: 'iife', minify: true, write: false, legalComments: 'inline', target: 'es2020'});
  const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const [head, tail] = fs.readFileSync(page, 'utf8').split('/*APP*/');
  fs.writeFileSync(out, head + js + tail);
  console.log(out, (fs.statSync(out).size / 1024 | 0) + ' KB');
}
