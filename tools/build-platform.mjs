import { build } from 'vite';
import { build as bundle } from 'esbuild';
import { zipSync } from 'fflate';
import { readdir, readFile, writeFile, copyFile, unlink, rm } from 'node:fs/promises';
import { resolve, relative, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const target = process.argv[2];
if (!['wechat','xiaohongshu','poki'].includes(target)) throw Error('Expected wechat, xiaohongshu or poki');
const out = resolve(root, 'release', target);
const wx = target === 'wechat', xhs = target === 'xiaohongshu', poki = target === 'poki';
const template = await readFile(join(root, 'index.html'), 'utf8');
const write = (name, data) => writeFile(join(out, name), data);
const json = (name, data) => write(name, JSON.stringify(data, null, 2));

async function game(clean) {
  return build({root, configFile:false, base:'./', // Poki 带英文、法文；其他平台只有中文
    resolve:poki?{alias:[{find:/^\.\/tables\.js$/,replacement:join(root,'src/text/tables.poki.js')}]}:{},
    define:{'import.meta.env.VITE_PORTAL':JSON.stringify(target)},
    build:{outDir:out,emptyOutDir:clean,target:xhs?'chrome61':'es2019',modulePreload:false,
      rollupOptions:{input:join(root,'src/main.js'),output:{
        format:wx?'cjs':xhs?'iife':'es',entryFileNames:'app.js',
        chunkFileNames:'[name]-[hash].js',...(xhs?{inlineDynamicImports:true}:{manualChunks:{engine:['phaser']}})
      }}
    }
  });
}
async function previousConfig(name) {
  try { return JSON.parse(await readFile(join(out,name),'utf8')); }
  catch (err) { if (err.code === 'ENOENT') return {}; throw err; }
}
const priorProject = wx ? await previousConfig('project.config.json') : {};
const priorPrivate = wx ? await previousConfig('project.private.config.json') : {};
if (wx) await rm(join(out,'sfx'),{recursive:true,force:true}); // 微信包不清空目录，删掉的音效会残留
const first = await game(!wx);
if (wx) {
  const {default: sharp} = await import('sharp');
  await sharp(await readFile(join(out,'assets/office-map.webp'))).jpeg({quality:88}).toFile(join(out,'assets/office-map.jpg'));
  await unlink(join(out,'assets/office-map.webp'));
  const bindings = 'window self document navigator location screen performance Image HTMLImageElement HTMLCanvasElement HTMLElement HTMLVideoElement CanvasRenderingContext2D WebGLRenderingContext WebGL2RenderingContext Event CustomEvent XMLHttpRequest localStorage URLSearchParams requestAnimationFrame cancelAnimationFrame fetch'.split(' ');
  for (const chunk of first.output.filter(entry=>entry.type==='chunk')) {
    await write(chunk.fileName,'(function(globalThis){const {'+bindings.join(',')+'}=globalThis;\n'+chunk.code+'\n})(require("./adapter.js").host);');
  }
  await bundle({entryPoints:[join(root,'src/hosts/install-wechat.js')],bundle:true,platform:'neutral',format:'cjs',minify:true,target:'es2019',outfile:join(out,'adapter.js')});
  // Keep the simulator's startup independent of the subpackage service.
  for (const name of await readdir(join(out,'assets'))) {
    const path = join(out,'assets',name);
    const original = await readFile(path);
    const image = sharp(original);
    const packed = name.endsWith('.png')
      ? await image.png({palette:true,quality:85}).toBuffer()
      : await image.jpeg({quality:67,mozjpeg:true}).toBuffer();
    if (packed.length < original.length) await writeFile(path,packed);
  }
  await write('game.js', 'wx.onError(function(error){console.error(error);wx.showModal({title:"游戏启动异常",content:String(error).slice(0,350),showCancel:false})});require("./app.js");');
  await json('game.json',{deviceOrientation:'portrait'});
  await json('project.config.json',{projectname:'熬到六点',compileType:'game',miniprogramRoot:'./',setting:{es6:false,minified:true},...priorProject,appid:process.env.WECHAT_APPID || priorProject.appid || 'touristappid'});
  if (Object.keys(priorPrivate).length) await json('project.private.config.json',priorPrivate);

} else {
  let html = template;
  const style = html.match(/<style>([\s\S]*?)<\/style>/);
  await write('style.css', style[1]);
  html = html.replace(style[0],'<link rel="stylesheet" href="./style.css">');
  if (xhs) {
    await copyFile(join(root,'src/hosts/xhs-polyfills.js'),join(out,'boot.js'));
    let app = await readFile(join(out,'app.js'),'utf8');
    app = app.replace(/new Function\(\s*["']return this["']\s*\)\(\)/g,'void 0')
      .replace(/navigator\.(getUserMedia|vibrate)\s*=\s*navigator\.\1(?:\s*\|\|\s*navigator\.\w+)+/g,'void 0')
      .replace(/window\.URL\s*=\s*window\.URL(?:\s*\|\|\s*window\.\w+)+/g,'void 0');
    if (/\bnew Function\s*\(|\beval\s*\(|navigator\.clipboard/.test(app)) throw Error('Offline bundle contains an unsupported API');
    await write('app.js',app);
    html=html.replace('<script type="module" src="./src/main.js"></script>','<script src="./boot.js"></script><script src="./app.js"></script>');
  } else {
    // 标题、语言由游戏按浏览器设；没有月薪弹窗；SDK 放在 head
    html = html.replace(/<div id="salary">[\s\S]*?(?=<script)/,'').replace('<html lang="zh-CN">','<html lang="en">').replace(/<title>[^<]*<\/title>/,'<title>Slack Off</title>')
      .replace('</head>','<script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>\n</head>').replace('./src/main.js','./app.js');
    if (/[\u3400-\u9fff]/.test(html)) throw Error('Chinese text left in the Poki page');
  }
  await write('index.html',html);
}

const entries = {};
async function collect(dir) {
  for (const f of await readdir(dir,{withFileTypes:true})) {
    const path=join(dir,f.name);
    if (f.isDirectory()) await collect(path);
    else if (f.name !== 'project.private.config.json') entries[relative(out,path).split('\\').join('/')] = new Uint8Array(await readFile(path));
  }
}
await collect(out);
if (wx) {
  const bytes = Object.values(entries).reduce((sum,file)=>sum+file.length,0);
  if (bytes > 4*1024*1024) throw Error('WeChat main package exceeds 4 MiB: '+bytes);

}
const zip=zipSync(entries,{level:6});
if (xhs && zip.length>10*1024*1024) throw Error('Xiaohongshu zip exceeds 10 MiB');
await writeFile(out+'.zip',zip);
console.log(target+'.zip: '+zip.length+' bytes');

