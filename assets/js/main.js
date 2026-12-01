/* =========================================================
   Aurora Solar · site demonstrativo
   1) Hero: relógio único, névoa WebGL2 (código original)
   2) Página: barra fixa, menu móvel, diálogos, revelação,
      formulário demonstrativo (nada é enviado)
   ========================================================= */
(() => {
'use strict';
const root = document.documentElement, rs = root.style, $ = id => document.getElementById(id);

/* ---------------------------------------------------------
   1. HERO — tempos e curvas idênticos ao original
   --------------------------------------------------------- */
const motionMQ = matchMedia('(prefers-reduced-motion:reduce)');
let calm = motionMQ.matches;
const SINK = 240, RISE = 820, DEPTH = .27;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
let night = 1, target = 1, from = 1, start = -1e9, queued = null, swapped = true, k = 1, animating = false, raf = 0;

const hero = document.querySelector('.hero');
let heroW = hero.clientWidth, heroH = hero.clientHeight, heroVisible = true;

const cv = $('fog');
let gl = null, U = {};
const noGL = () => { gl = null; root.classList.add('no-webgl'); };
try { gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false }); } catch (e) { gl = null; }
if (gl) {
  const vs = `#version 300 es
  void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;
  const fs = `#version 300 es
  precision highp float;
  uniform vec2 R;uniform float T,S,K;out vec4 O;
  float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float fbm(vec2 p){float a=.5,s=0.;mat2 m=mat2(1.6,1.2,-1.2,1.6);p=mat2(.8,.6,-.6,.8)*p+5.3;for(int i=0;i<5;i++){s+=a*n(p);p=m*p;a*=.5;}return s;}
  void main(){
    vec2 uv=gl_FragCoord.xy/R;uv.y=1.-uv.y;
    float asp=R.x/R.y;vec2 p=vec2(uv.x*asp,uv.y);
    float t=T*.05;
    vec2 w=vec2(fbm(p*1.3+vec2(t,-t*.6)),fbm(p*1.3+vec2(-t*.8,t)+7.));
    float d=fbm(p*1.9+w*1.7+vec2(t*1.6,-t*1.1+S*.5));
    float e=fbm(p*.9-w+vec2(-t,t*.5)+3.);
    float low=smooth2(.70,1.04,uv.y+(d-.5)*.34);
    float side=smooth2(.2,.0,uv.x+(e-.5)*.28)+smooth2(.8,1.,uv.x+(e-.5)*.28);
    side*=smooth2(.25,.6,uv.y)*.2;
    float wisps=smooth2(.5,.78,d)*smooth2(.22,.5,uv.y)*smooth2(.86,.6,uv.y)*.18;
    float rest=clamp(low+side+wisps,0.,1.);
    float front=1.02-S*.68;
    float rise=smooth2(front-.02,front+.26,uv.y+(d-.5)*.5);
    float haze=S*(.3+.46*d);
    float a=clamp(max(rest,max(rise*.97,haze)),0.,1.);
    vec3 dayA=vec3(.97,.93,.84),dayB=vec3(.79,.78,.71);
    vec3 nitA=vec3(.40,.45,.57),nitB=vec3(.15,.19,.29);
    vec3 c=mix(mix(dayB,dayA,d*1.15),mix(nitB,nitA,d*1.1),K);
    float porch=exp(-dot((uv-vec2(.72,.74))*vec2(1.7,2.6),(uv-vec2(.72,.74))*vec2(1.7,2.6))*3.2);
    c=mix(c,vec3(.86,.55,.27),K*porch*.42*(1.-S));
    O=vec4(c*a,a);
  }`.replace(/smooth2/g, 'smoothstep');
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(pr)); noGL(); }
  else { gl.useProgram(pr); for (const u of ['R', 'T', 'S', 'K']) U[u] = gl.getUniformLocation(pr, u); }
} else noGL();
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); noGL(); request(); });

/* Canvas dimensionado pela hero, não pela página */
function size() {
  heroW = hero.clientWidth || innerWidth; heroH = hero.clientHeight || innerHeight;
  if (gl) {
    const w = Math.round(Math.min(heroW, 960)), h = Math.max(1, Math.round(w * heroH / heroW));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }
  }
  request();
}
if ('ResizeObserver' in window) new ResizeObserver(size).observe(hero); else addEventListener('resize', size);
size();

function show(n) { $('setM').classList.toggle('is-on', !n); $('setN').classList.toggle('is-on', !!n); }
function pick(n) {
  if (n === target && queued === null) return;
  $('bm').setAttribute('aria-pressed', !n); $('bn').setAttribute('aria-pressed', !!n);
  if (calm) { animating = false; queued = null; target = night = from = n; k = n; show(n); frame(performance.now()); return; }
  if (animating) queued = n; else begin(n, performance.now());
}
function begin(n, now) { target = n; from = k; start = now; swapped = false; animating = true; request(); }
$('bm').addEventListener('click', () => pick(0));
$('bn').addEventListener('click', () => pick(1));

function frame(now) {
  const d = now - start; let y = 0, s = 0, dip = 0, k2 = k;
  if (animating) {
    if (d < SINK) { const x = d / SINK; y = x * x * (3 - 2 * x) * DEPTH; }
    else {
      if (!swapped) { swapped = true; night = target; show(target); }
      const x = clamp((d - SINK) / RISE); y = Math.pow(1 - x, 3.4) * DEPTH;
    }
    s = smooth(0, SINK * .92, d) * (1 - smooth(SINK + 70, SINK + RISE * .92, d));
    dip = smooth(30, 190, d) * (1 - smooth(330, 720, d));
    k = from + (target - from) * smooth(120, 520, d);
    k2 = from + (target - from) * smooth(340, 760, d);
    if (d >= SINK + RISE) {
      animating = false; k = k2 = target; y = s = dip = 0;
      if (queued !== null && queued !== target) { const q = queued; queued = null; begin(q, now); } else queued = null;
    }
  }
  rs.setProperty('--sink', (y * heroH).toFixed(1) + 'px');
  rs.setProperty('--k', k.toFixed(3)); rs.setProperty('--k2', k2.toFixed(3));
  rs.setProperty('--dip', dip.toFixed(3)); rs.setProperty('--s', s.toFixed(3));
  if (gl) {
    gl.uniform2f(U.R, cv.width, cv.height);
    gl.uniform1f(U.T, calm ? 18 : now / 1000); // movimento reduzido: névoa parada
    gl.uniform1f(U.S, s); gl.uniform1f(U.K, k);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

/* Loop sob demanda: contínuo só com a hero visível e sem movimento reduzido */
function request() { if (!raf) raf = requestAnimationFrame(loop); }
function loop(t) {
  raf = 0; frame(t);
  if (animating || (!calm && gl && heroVisible && !document.hidden)) request();
}
if ('IntersectionObserver' in window) {
  new IntersectionObserver(([e]) => { heroVisible = e.isIntersecting; request(); }).observe(hero);
}
document.addEventListener('visibilitychange', request);
motionMQ.addEventListener?.('change', e => { calm = e.matches; request(); });
request();

/* ---------------------------------------------------------
   2. Barra fixa e seção ativa
   --------------------------------------------------------- */
const topbar = $('topbar');
const tLinks = [...topbar.querySelectorAll('.tnav a')];
const sections = [...document.querySelectorAll('main > section[id]')];
let barOn = false, ticking = false;
function onScroll() {
  ticking = false;
  setActive();
  const on = scrollY > heroH * .72;
  if (on !== barOn) { barOn = on; topbar.classList.toggle('on', on); topbar.inert = !on; }
}
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
onScroll();

function setActive() {
  const line = scrollY + innerHeight * .4;
  let id = '';
  for (const s of sections) if (s.offsetTop <= line) id = s.id;
  if (id === 'orcamento') id = '';
  tLinks.forEach(a => a.setAttribute('aria-current', a.hash === '#' + id ? 'true' : 'false'));
}
setActive();

/* ---------------------------------------------------------
   3. Diálogos: menu, privacidade, termos
   --------------------------------------------------------- */
const menu = $('menu'), menuBtns = document.querySelectorAll('[data-open-menu]');
let lastOpener = null;
function openDialog(dlg, opener) {
  if (!dlg || dlg.open) return;
  lastOpener = opener || document.activeElement;
  if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
  if (dlg === menu) menuBtns.forEach(b => b.setAttribute('aria-expanded', 'true'));
}
function closeDialog(dlg) { if (dlg && dlg.open) dlg.close ? dlg.close() : dlg.removeAttribute('open'); }
document.querySelectorAll('dialog').forEach(dlg => {
  dlg.addEventListener('close', () => {
    if (dlg === menu) menuBtns.forEach(b => b.setAttribute('aria-expanded', 'false'));
    if (lastOpener && document.contains(lastOpener) && !dlg.dataset.navigating) lastOpener.focus({ preventScroll: true });
    delete dlg.dataset.navigating;
  });
  // clique fora do conteúdo (no backdrop) fecha
  dlg.addEventListener('click', e => { if (e.target === dlg && !dlg.classList.contains('sheet')) closeDialog(dlg); });
});
menuBtns.forEach(b => b.addEventListener('click', () => openDialog(menu, b)));
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => closeDialog(b.closest('dialog'))));
document.querySelectorAll('[data-dialog]').forEach(b => b.addEventListener('click', () => openDialog($(b.dataset.dialog), b)));
menu.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', () => { menu.dataset.navigating = '1'; closeDialog(menu); }));
addEventListener('resize', () => { if (innerWidth > 1100 && menu.open) closeDialog(menu); });

/* ---------------------------------------------------------
   4. Revelação ao rolar
   --------------------------------------------------------- */
const rv = document.querySelectorAll('.rv, .steps');
if ('IntersectionObserver' in window && !calm) {
  const io = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -8% 0px', threshold: .08 });
  rv.forEach(el => io.observe(el));
} else rv.forEach(el => el.classList.add('in'));

/* ---------------------------------------------------------
   5. Formulário demonstrativo — valida e não envia nada
   --------------------------------------------------------- */
const form = $('quote'), done = $('done'), summary = $('form-summary');
const msg = $('mensagem'), count = $('c-mensagem'), tel = $('telefone');
const alertIcon = '<svg aria-hidden="true"><use href="#i-alert"/></svg>';
const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const rules = {
  nome: () => { const v = form.nome.value.trim(); return !v ? 'Informe seu nome.' : v.length < 3 || !/\s/.test(v) ? 'Informe nome e sobrenome.' : ''; },
  email: () => { const v = form.email.value.trim(); return !v ? 'Informe seu e-mail.' : !emailRe.test(v) ? 'Confira o e-mail. Exemplo: nome@dominio.com' : ''; },
  telefone: () => { const d = tel.value.replace(/\D/g, ''); return d && (d.length < 10 || d.length > 11) ? 'Use DDD e número, com 10 ou 11 dígitos.' : ''; },
  cidade: () => form.cidade.value.trim().length < 2 ? 'Informe sua cidade.' : '',
  uf: () => !form.uf.value ? 'Selecione o estado.' : '',
  tipo: () => !form.querySelector('[name=tipo]:checked') ? 'Escolha o tipo de imóvel.' : '',
  consentimento: () => !form.consentimento.checked ? 'Confirme que entendeu que o formulário é demonstrativo.' : '',
};
const touched = new Set();

function setError(name, text) {
  const err = $('e-' + name);
  if (name === 'tipo') {
    $('f-tipo').classList.toggle('bad', !!text);
    form.querySelectorAll('[name=tipo]').forEach(r => r.setAttribute('aria-invalid', text ? 'true' : 'false'));
  } else {
    form[name].setAttribute('aria-invalid', text ? 'true' : 'false');
  }
  err.hidden = !text;
  err.innerHTML = text ? alertIcon + '<span></span>' : '';
  if (text) err.querySelector('span').textContent = text;
}
function check(name) { const t = rules[name](); setError(name, t); return !t; }

for (const name of Object.keys(rules)) {
  const els = name === 'tipo' ? [...form.querySelectorAll('[name=tipo]')] : [form[name]];
  els.forEach(el => {
    el.addEventListener('blur', () => { if (el.value || touched.has(name)) { touched.add(name); check(name); } });
    el.addEventListener(el.type === 'radio' || el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input',
      () => { if (touched.has(name)) check(name); if (!summary.hidden) refreshSummary(); });
  });
}
function refreshSummary() {
  const bad = Object.keys(rules).filter(n => rules[n]());
  if (!bad.length) { summary.hidden = true; return; }
  summary.innerHTML = alertIcon + '<span></span>';
  summary.querySelector('span').textContent = bad.length === 1 ? 'Falta corrigir 1 campo destacado.' : `Faltam corrigir ${bad.length} campos destacados.`;
}

// máscara simples de telefone
tel.addEventListener('input', () => {
  const d = tel.value.replace(/\D/g, '').slice(0, 11);
  let v = d;
  if (d.length > 2) v = `(${d.slice(0, 2)}) ` + (d.length > 10 ? `${d.slice(2, 7)}-${d.slice(7)}` : d.length > 6 ? `${d.slice(2, 6)}-${d.slice(6)}` : d.slice(2));
  else if (d.length) v = `(${d}`;
  tel.value = v;
});
msg.addEventListener('input', () => { count.textContent = `${msg.value.length} de 600 caracteres`; });

form.addEventListener('submit', e => {
  e.preventDefault(); // demonstração: nunca envia
  let first = null;
  for (const name of Object.keys(rules)) {
    touched.add(name);
    if (!check(name) && !first) first = name === 'tipo' ? form.querySelector('[name=tipo]') : form[name];
  }
  if (first) { refreshSummary(); summary.hidden = false; first.focus(); return; }
  summary.hidden = true;
  form.reset(); touched.clear(); count.textContent = '0 de 600 caracteres';
  Object.keys(rules).forEach(n => setError(n, ''));
  form.hidden = true; done.hidden = false; done.focus();
});
$('again').addEventListener('click', () => { done.hidden = true; form.hidden = false; form.nome.focus(); });

// atalhos das soluções pré-selecionam o tipo de imóvel
document.querySelectorAll('[data-tipo]').forEach(a => a.addEventListener('click', () => {
  const r = form.querySelector(`[name=tipo][value="${a.dataset.tipo}"]`);
  if (r) { r.checked = true; if (touched.has('tipo')) check('tipo'); }
  if (form.hidden) { done.hidden = true; form.hidden = false; }
}));

$('ano').textContent = new Date().getFullYear();
})();
