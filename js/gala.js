// Gala (gala.html): pantalla para proyectar y compartir en Zoom.
// Controles: → / PageDown avanzan, ← / PageUp retroceden, F pantalla completa.

import { crearDatos, urlDelSitio } from './cliente.js';
import { el, vaciar, prefiereMenosMovimiento } from './ui.js';
import { icono } from './iconos.js';
import { hashDePremio } from './commit.js';
import { lanzarConfeti } from './confeti.js';

const CLAVE_PASO = 'commit-awards:gala-paso';
const AVANCE_MS = 4000;
const $ = (id) => document.getElementById(id);

const g = {
  datos: null,
  fase: null,
  categoriaRevelando: null,
  proyectos: [],
  categorias: [],
  resultados: [],
  pasos: [],
  paso: 0,
  nominados: new Map(), // categoria_id -> proyectos en orden aleatorio
  soyAdmin: false,
  sondeo: null,
};

// ---------- Utilidades ----------
function mostrar(id) {
  for (const v of document.querySelectorAll('.g-vista')) v.hidden = v.id !== id;
  document.body.classList.toggle('en-revelacion', id === 'g-revelacion');
}

function anunciar(texto) {
  $('anuncio').textContent = texto;
}

function barajar(lista) {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

function ganadoresDe(cat) {
  const filas = g.resultados.filter((r) => r.categoria_id === cat.id);
  const total = filas.reduce((suma, r) => suma + r.votos, 0);
  const max = filas.reduce((m, r) => Math.max(m, r.votos), 0);
  if (max === 0) return { ganadores: [], max: 0, total };
  const ganadores = filas
    .filter((r) => r.votos === max)
    .map((r) => g.proyectos.find((p) => p.id === r.proyecto_id))
    .filter(Boolean)
    .sort((a, b) => a.orden - b.orden || a.id - b.id);
  return { ganadores, max, total };
}

// ---------- QR y contador ----------
function pintarQR() {
  const url = urlDelSitio('./');
  const u = new URL(url);
  $('url-voto').textContent = `${u.host}${u.pathname}${u.search}`;
  const contenedor = $('qr');
  if (typeof window.qrcode !== 'function') {
    vaciar(contenedor, el('p', { clase: 'qr-falla' }, 'No se pudo cargar el generador de QR. Usa la dirección de abajo.'));
    return;
  }
  const qr = window.qrcode(0, 'M');
  qr.addData(url, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  const margen = 4;
  const lado = n + margen * 2;
  let d = '';
  for (let f = 0; f < n; f++) {
    for (let c = 0; c < n; c++) {
      if (qr.isDark(f, c)) d += `M${c + margen} ${f + margen}h1v1h-1z`;
    }
  }
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${lado} ${lado}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('aria-hidden', 'true');
  const fondo = document.createElementNS(NS, 'rect');
  fondo.setAttribute('width', String(lado));
  fondo.setAttribute('height', String(lado));
  fondo.setAttribute('fill', '#ffffff');
  const modulos = document.createElementNS(NS, 'path');
  modulos.setAttribute('d', d);
  modulos.setAttribute('fill', '#0d1020');
  svg.append(fondo, modulos);
  vaciar(contenedor, svg);
}

async function actualizarAvance() {
  try {
    const { votos, votantes } = await g.datos.avance();
    for (const id of ['n-votos', 'n-votos-2']) $(id).textContent = String(votos);
    for (const id of ['n-votantes', 'n-votantes-2']) $(id).textContent = String(votantes);
    $('contador-nota').textContent = '';
  } catch {
    $('contador-nota').textContent = 'Reconectando…';
  }
}

function sondearAvance(activo) {
  clearInterval(g.sondeo);
  g.sondeo = null;
  if (activo) {
    actualizarAvance();
    g.sondeo = setInterval(actualizarAvance, AVANCE_MS);
  }
}

// ---------- Fases ----------
async function cargarDatos() {
  const [estado, proyectos, categorias] = await Promise.all([
    g.datos.leerEstado(),
    g.datos.leerProyectos(),
    g.datos.leerCategorias(),
  ]);
  g.fase = estado.fase;
  g.categoriaRevelando = estado.categoria_revelando;
  g.proyectos = proyectos;
  g.categorias = categorias;
}

async function pintarFase() {
  if (g.fase === 'preparando' || g.fase === 'abierta') {
    sessionStorage.removeItem(CLAVE_PASO);
    $('portada-fase').textContent = g.fase === 'abierta' ? '¡La votación está abierta!' : 'La votación abre pronto';
    $('portada-fase').classList.toggle('abierta', g.fase === 'abierta');
    pintarQR();
    mostrar('g-portada');
    sondearAvance(true);
    return;
  }
  if (g.fase === 'cerrada') {
    mostrar('g-cerrada');
    sondearAvance(true);
    return;
  }
  // revelando
  sondearAvance(false);
  try {
    g.resultados = await g.datos.resultados();
  } catch (e) {
    return mostrarError(e);
  }
  construirPasos();
  g.paso = pasoInicial();
  mostrar('g-revelacion');
  pintarPaso(false);
}

function construirPasos() {
  g.pasos = [{ tipo: 'inicio' }];
  for (const cat of g.categorias) {
    if (!g.nominados.has(cat.id)) g.nominados.set(cat.id, barajar(g.proyectos));
    for (const tipo of ['categoria', 'nominados', 'sobre', 'ganador']) g.pasos.push({ tipo, cat });
  }
  g.pasos.push({ tipo: 'honor' });
}

function pasoInicial() {
  const guardado = Number(sessionStorage.getItem(CLAVE_PASO));
  if (Number.isInteger(guardado) && guardado > 0 && guardado < g.pasos.length) return guardado;
  if (g.categoriaRevelando) {
    const i = g.pasos.findIndex((p) => p.tipo === 'categoria' && p.cat.id === g.categoriaRevelando);
    if (i > 0) return i;
  }
  return 0;
}

function mostrarError(e) {
  $('g-error-texto').textContent = e?.message || 'Ocurrió un error inesperado.';
  mostrar('g-error');
}

// ---------- Pasos de la revelación ----------
function cabeceraCategoria(cat) {
  const n = g.categorias.indexOf(cat) + 1;
  return el('p', { clase: 'sobretitulo' }, `Categoría ${n} de ${g.categorias.length} · ${cat.nombre}`);
}

function sobre(abierto) {
  return el('div', { clase: `sobre${abierto ? ' abierto' : ''}`, 'aria-hidden': 'true' },
    el('div', { clase: 'sobre-fondo' }),
    el('div', { clase: 'sobre-carta' }),
    el('div', { clase: 'sobre-frente' }),
    el('div', { clase: 'sobre-solapa' }),
    el('div', { clase: 'sobre-sello' }, icono('commit')));
}

const PINTORES = {
  inicio() {
    return el('div', { clase: 'p-centro' },
      el('p', { clase: 'sobretitulo' }, 'Commit Awards · Celebramos la mejor versión'),
      el('h1', { clase: 'titulo-grande' }, 'Comienza la revelación'),
      el('p', { clase: 'subtitulo' },
        `${plural(g.categorias.length, 'categoría', 'categorías')} · ${plural(g.proyectos.length, 'proyecto', 'proyectos')}`),
      el('p', { clase: 'pista' }, 'Pulsa → para comenzar'));
  },

  categoria({ cat }) {
    return el('div', { clase: 'p-centro p-categoria' },
      cabeceraCategoria(cat),
      el('div', { clase: 'icono-categoria' }, icono(cat.icono)),
      el('h1', { clase: 'titulo-grande' }, cat.nombre),
      el('p', { clase: 'subtitulo' }, cat.descripcion));
  },

  nominados({ cat }) {
    const lista = g.nominados.get(cat.id) || [];
    return el('div', { clase: 'p-nominados' },
      cabeceraCategoria(cat),
      el('h1', { clase: 'titulo-medio' }, 'Nominados'),
      el('ul', { clase: `rejilla-nominados${lista.length > 8 ? ' compacta' : ''}` },
        lista.map((p, i) =>
          el('li', { clase: 'nominado', style: `--i:${i}` },
            el('span', { clase: 'nominado-nombre' }, p.nombre),
            p.autores ? el('span', { clase: 'nominado-autores' }, p.autores) : null))));
  },

  sobre({ cat }) {
    return el('div', { clase: 'p-centro' },
      cabeceraCategoria(cat),
      sobre(false),
      el('p', { clase: 'subtitulo' }, 'Y el premio es para…'),
      el('button', { type: 'button', clase: 'btn', onclick: () => avanzar() }, 'Abrir el sobre'));
  },

  ganador({ cat }) {
    const { ganadores, max, total } = ganadoresDe(cat);
    if (!ganadores.length) {
      return el('div', { clase: 'p-centro' },
        cabeceraCategoria(cat),
        sobre(true),
        el('h1', { clase: 'titulo-medio' }, 'Sin votos en esta categoría'));
    }
    const empate = ganadores.length > 1;
    return el('div', { clase: 'p-centro p-ganador' },
      cabeceraCategoria(cat),
      sobre(true),
      el('div', { clase: `ganador-tarjeta${empate ? ' empate' : ''}` },
        el('p', { clase: 'ganador-etiqueta' }, empate ? 'Empate · ganadores compartidos' : 'Ganador'),
        el('div', { clase: 'ganadores' },
          ganadores.map((p, i) =>
            el('div', { clase: 'ganador' },
              el(i === 0 ? 'h1' : 'h2', { clase: 'ganador-nombre' }, p.nombre),
              p.autores ? el('p', { clase: 'ganador-autores' }, p.autores) : null,
              el('p', { clase: 'ganador-hash' }, el('span', { clase: 'hash' }, `commit ${hashDePremio(cat, p)}`))))),
        el('p', { clase: 'ganador-votos' },
          empate
            ? `${plural(max, 'voto', 'votos')} cada uno · ${plural(total, 'voto', 'votos')} en la categoría`
            : `${plural(max, 'voto', 'votos')} de ${plural(total, 'voto', 'votos')} en la categoría`)));
  },

  honor() {
    const lineas = [];
    g.categorias.forEach((cat, i) => {
      const { ganadores, max } = ganadoresDe(cat);
      const nombres = ganadores.length ? ganadores.map((p) => p.nombre).join(' · ') : 'Sin votos';
      const autores = ganadores.map((p) => p.autores).filter(Boolean).join(' · ');
      const hash = ganadores.length ? hashDePremio(cat, ganadores[0]) : '0000000';
      lineas.push(
        el('li', { clase: 'commit-linea', style: `--i:${i}` },
          el('span', { clase: 'commit-nodo', 'aria-hidden': 'true' }),
          el('span', { clase: 'hash' }, hash),
          i === g.categorias.length - 1 ? el('span', { clase: 'commit-head' }, '(HEAD → main)') : null,
          el('span', { clase: 'commit-cat' }, cat.nombre),
          el('span', { clase: 'commit-ganador' }, nombres),
          autores ? el('span', { clase: 'commit-autores' }, autores) : null,
          ganadores.length ? el('span', { clase: 'commit-votos' }, plural(max, 'voto', 'votos')) : null));
    });
    return el('div', { clase: 'p-honor' },
      el('p', { clase: 'sobretitulo' }, 'Commit Awards · Celebramos la mejor versión'),
      el('h1', { clase: 'titulo-medio' }, 'Cuadro de honor'),
      el('p', { clase: 'comando' }, '$ git log --oneline --graph'),
      el('ol', { clase: 'historia' }, lineas.reverse()),
      el('p', { clase: 'subtitulo cierre' }, 'Gracias por celebrar la mejor versión.'));
  },
};

function pintarPaso(haciaAdelante) {
  const paso = g.pasos[g.paso];
  const contenido = PINTORES[paso.tipo](paso);
  if (haciaAdelante && !prefiereMenosMovimiento()) contenido.classList.add('entra');
  vaciar($('paso'), contenido);
  $('c-posicion').textContent = `${g.paso + 1} / ${g.pasos.length}`;
  $('c-anterior').disabled = g.paso === 0;
  $('c-siguiente').disabled = g.paso === g.pasos.length - 1;
  sessionStorage.setItem(CLAVE_PASO, String(g.paso));

  const titulo = contenido.querySelector('h1')?.textContent || '';
  anunciar(paso.cat ? `${paso.cat.nombre}. ${titulo}` : titulo);

  if (paso.tipo === 'ganador' && haciaAdelante && ganadoresDe(paso.cat).ganadores.length) {
    setTimeout(() => lanzarConfeti({ cantidad: 220, duracion: 4500 }), 700);
  }
  if (paso.tipo === 'honor' && haciaAdelante) lanzarConfeti({ cantidad: 160, duracion: 4000 });

  // Si esta pantalla tiene sesión de admin, guarda la categoría en curso.
  if (g.soyAdmin && paso.cat && paso.cat.id !== g.categoriaRevelando) {
    g.categoriaRevelando = paso.cat.id;
    g.datos.cambiarEstado({ categoria_revelando: paso.cat.id }).catch(() => {});
  }
}

function avanzar() {
  if (g.fase !== 'revelando' || g.paso >= g.pasos.length - 1) return;
  g.paso++;
  pintarPaso(true);
}

function retroceder() {
  if (g.fase !== 'revelando' || g.paso <= 0) return;
  g.paso--;
  pintarPaso(false);
}

function pantallaCompleta() {
  if (document.fullscreenElement) document.exitFullscreen?.();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}

// ---------- Eventos ----------
document.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest('input, textarea, select')) return;
  if (e.key === 'ArrowRight' || e.key === 'PageDown') {
    e.preventDefault();
    avanzar();
  } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
    e.preventDefault();
    retroceder();
  } else if (e.key === 'f' || e.key === 'F') {
    pantallaCompleta();
  }
});
$('c-siguiente').addEventListener('click', avanzar);
$('c-anterior').addEventListener('click', retroceder);
$('c-pantalla').addEventListener('click', pantallaCompleta);
$('g-reintentar').addEventListener('click', iniciar);

async function alCambiarEstado(estado) {
  if (!estado || estado.fase === g.fase) return;
  try {
    await cargarDatos();
  } catch {
    g.fase = estado.fase;
  }
  if (g.fase !== 'revelando') g.nominados.clear();
  pintarFase();
}

let escuchando = false;
async function iniciar() {
  try {
    g.datos = crearDatos();
    await cargarDatos();
    g.soyAdmin = await g.datos.soyAdmin().catch(() => false);
  } catch (e) {
    mostrarError(e);
    return;
  }
  if (!escuchando) {
    g.datos.escucharEstado(alCambiarEstado);
    escuchando = true;
  }
  pintarFase();
}

iniciar();
