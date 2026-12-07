// 文字：代码里只写编号 t('编号', { 变量 })，各语言的内容在 zh / en / fr / es / de / pt.js。
// 每个平台带哪些语言由 tables.js 决定（Poki 打包和 npm run dev:poki 时换成 tables.poki.js）。
import TABLES from './tables.js';

export const langs = Object.keys(TABLES);
const SAVED = 'moyu_language';

// 只有一种语言就用它；有多种时：地址里的 ?lang= → 玩家在设置里选过的 → 浏览器语言 → 第一种（英文）
function detect() {
  if (langs.length === 1) return langs[0];
  const short = v => String(v || '').toLowerCase().split('-')[0];
  const known = v => (langs.includes(short(v)) ? short(v) : null);
  let asked = null, saved = null;
  try { asked = known(new URLSearchParams(location.search).get('lang')); } catch (e) { /* 没有地址 */ }
  try { saved = known(localStorage.getItem(SAVED)); } catch (e) { /* 无痕模式 */ }
  const list = (typeof navigator !== 'undefined' && (navigator.languages?.length ? navigator.languages : [navigator.language])) || [];
  return asked || saved || list.map(known).find(Boolean) || langs[0];
}
export const lang = detect();
const TABLE = TABLES[lang], BASE = TABLES[langs[0]];

export function t(key, vars) {
  let s = TABLE[key] ?? BASE[key] ?? key;
  if (vars) for (const k of Object.keys(vars)) s = s.split('{' + k + '}').join(String(vars[k]));
  return s;
}
export const langName = code => TABLES[code]['lang.name'];
export const nextLang = () => langs[(langs.indexOf(lang) + 1) % langs.length];
export function setLang(code) {
  try { localStorage.setItem(SAVED, code); } catch (e) { /* 存不了就只生效这一次 */ }
  const url = new URL(location.href);
  url.searchParams.delete('lang');
  if (url.href === location.href) location.reload(); else location.replace(url.href);
}

// 小数：法语、西语、德语、葡语用逗号
export const num = (n, digits) => { const s = n.toFixed(digits); return ['fr', 'es', 'de', 'pt'].includes(lang) ? s.replace('.', ',') : s; };
