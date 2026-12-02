let saved;
try { saved = localStorage.getItem('moyu_language'); } catch {}
const override = new URL(location.href).searchParams.get('lang');
let detected;
try { detected = window.PokiSDK?.getLanguage?.(); } catch {}
const language = (override || saved || detected || navigator.language || 'en').toLowerCase().startsWith('zh') ? 'zh' : 'en';
document.documentElement.lang = language;
if (language === 'en') {
  document.title = 'Office Break';
  document.querySelector('#salary .t').textContent = 'Monthly pay (¥)';
  document.querySelector('#salary .s').textContent = 'Saved on this device only.';
  document.querySelector('#salaryCancel').textContent = 'Cancel';
  document.querySelector('#salaryOk').textContent = 'Save';
}
import('./app-' + language + '.js');
