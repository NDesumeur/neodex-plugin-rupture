// assemble src/ (et Three.js) en un seul index.js, celui que NeoDex charge
//   node tools/build.js          (--watch pour reconstruire à chaque changement)
const esbuild = require('esbuild'), path = require('path');
const opts = { entryPoints: [path.join(__dirname, '..', 'src', 'main.js')], bundle: true, format: 'esm', minify: true, target: 'chrome120',
  loader: { '.css': 'text' }, outfile: path.join(__dirname, '..', 'index.js'), legalComments: 'eof', charset: 'utf8', logLevel: 'info',
  banner: { js: '// Rupture : rogue-lite d\'action en 3D pour NeoDex. Fichier assemblé par tools/build.js depuis src/ : ne pas le modifier à la main. Contient Three.js (licence MIT, voir la fin du fichier).' } };
process.argv.includes('--watch') ? esbuild.context(opts).then(c => c.watch()) : esbuild.build(opts).catch(() => { process.exitCode = 1; });
