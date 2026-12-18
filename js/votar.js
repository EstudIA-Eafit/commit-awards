// Página de votación (index.html), pensada para celular.

import { crearDatos } from './cliente.js';
import { el, vaciar, avisar } from './ui.js';
import { icono } from './iconos.js';
import { hashCorto } from './commit.js';
import { lanzarConfeti } from './confeti.js';

const CLAVE_MI_PROYECTO = 'commit-awards:mi-proyecto';
const NINGUNO = 'ninguno';
const $ = (id) => document.getElementById(id);
// En modo simulado cada pestaña es un "dispositivo": su proyecto vive en sessionStorage.
const almacen = () => (s.datos?.demo ? sessionStorage : localStorage);

const s = {
  datos: null,
  usuario: null,
  fase: null,
  proyectos: [],
  categorias: [],
  votos: new Map(), // categoria_id -> proyecto_id (solo lo que el servidor confirmó)
  indice: 0,
  modo: 'tarjeta', // 'tarjeta' | 'revision' | 'gracias'
  eligiendoMio: false,
  escuchando: false,
  vistaActual: null,
};

// ---------- Utilidades ----------
function mostrar(id) {
  const cambia = s.vistaActual !== id;
  for (const v of document.querySelectorAll('main > section')) v.hidden = v.id !== id;
  s.vistaActual = id;
  if (cambia) {
    window.scrollTo(0, 0);
    document.querySelector(`#${id} h1`)?.focus({ preventScroll: true });
  }
}

function miProyecto() {
  const valor = almacen().getItem(CLAVE_MI_PROYECTO);
  if (valor === NINGUNO) return NINGUNO;
  const id = Number(valor);
  return s.proyectos.some((p) => p.id === id) ? id : null;
}

const proyectoPorId = (id) => s.proyectos.find((p) => p.id === id);
const proyectosVotables = () => s.proyectos.filter((p) => p.id !== miProyecto());
const votadas = () => s.categorias.filter((c) => s.votos.has(c.id)).length;
const todoVotado = () => s.categorias.length > 0 && votadas() === s.categorias.length;

async function cargarTodo() {
  const [estado, proyectos, categorias, votos] = await Promise.all([
    s.datos.leerEstado(),
    s.datos.leerProyectos(),
    s.datos.leerCategorias(),
    s.datos.misVotos(),
  ]);
  s.fase = estado.fase;
  s.proyectos = proyectos;
  s.categorias = categorias;
  s.votos = new Map(votos.map((v) => [Number(v.categoria_id), Number(v.proyecto_id)]));
  if (s.indice >= s.categorias.length) s.indice = 0;
}

function mostrarError(error) {
  $('error-texto').textContent = error?.message || 'Ocurrió un error inesperado.';
  mostrar('v-error');
}

// ---------- Arranque ----------
async function iniciar() {
  mostrar('v-cargando');
  try {
    s.datos = crearDatos();
    s.usuario = await s.datos.asegurarSesionAnonima();
    await cargarTodo();
  } catch (e) {
    mostrarError(e);
    return;
  }
  s.modo = todoVotado() ? 'gracias' : 'tarjeta';
  if (!s.escuchando) {
    s.datos.escucharEstado(alCambiarEstado);
    s.escuchando = true;
  }
  render();
}

async function alCambiarEstado(estado) {
  if (!estado || estado.fase === s.fase) return;
  const anterior = s.fase;
  s.fase = estado.fase;
  try {
    await cargarTodo();
  } catch {
    /* se mostrará con los datos que ya había */
  }
  if (s.fase === 'abierta' && anterior !== 'abierta') {
    s.indice = 0;
    s.modo = todoVotado() ? 'gracias' : 'tarjeta';
  }
  render();
}

function render() {
  if (miProyecto() === null || s.eligiendoMio) return pintarQuien();
  if (s.fase === 'preparando') return pintarEspera();
  if (s.fase === 'abierta') {
    if (!s.categorias.length || !proyectosVotables().length) return pintarSinOpciones();
    if (s.modo === 'revision') return pintarRevision();
    if (s.modo === 'gracias') return pintarGracias();
    return pintarTarjeta();
  }
  return mostrar('v-cerrada');
}

// ---------- ¿Cuál es tu proyecto? ----------
function opcionRadio(nombreGrupo, valor, titulo, subtitulo, marcado) {
  const input = el('input', { type: 'radio', name: nombreGrupo, value: valor, checked: marcado });
  return {
    input,
    etiqueta: el(
      'label',
      { clase: 'opcion' },
      input,
      el('span', { clase: 'opcion-marca', 'aria-hidden': 'true' }),
      el('span', { clase: 'opcion-texto' },
        el('span', { clase: 'opcion-nombre' }, titulo),
        subtitulo ? el('span', { clase: 'opcion-autores' }, subtitulo) : null),
    ),
  };
}

function pintarQuien() {
  const actual = almacen().getItem(CLAVE_MI_PROYECTO);
  const opciones = s.proyectos.map((p) =>
    opcionRadio('mio', String(p.id), p.nombre, p.autores, actual === String(p.id)).etiqueta);
  opciones.push(opcionRadio('mio', NINGUNO, 'No expuse hoy', 'Puedo votar por todos los proyectos', actual === NINGUNO).etiqueta);
  vaciar($('lista-quien'), opciones);
  $('error-quien').textContent = '';
  mostrar('v-quien');
}

$('form-quien').addEventListener('submit', (e) => {
  e.preventDefault();
  const elegido = new FormData(e.target).get('mio');
  if (!elegido) {
    $('error-quien').textContent = 'Elige tu proyecto o "No expuse hoy" para continuar.';
    return;
  }
  almacen().setItem(CLAVE_MI_PROYECTO, String(elegido));
  s.eligiendoMio = false;
  render();
});

// ---------- Espera ----------
function textoMio() {
  const mio = miProyecto();
  if (mio === NINGUNO) return 'Elegiste: No expuse hoy.';
  const p = proyectoPorId(mio);
  return p ? `Tu proyecto: ${p.nombre}` : '';
}

function pintarEspera() {
  $('espera-mio').textContent = textoMio();
  mostrar('v-espera');
}

function pintarSinOpciones() {
  $('espera-mio').textContent = 'Aún no hay categorías o proyectos para votar. Espera un momento.';
  mostrar('v-espera');
}

// ---------- Tarjeta de categoría ----------
function actualizarAvance() {
  const total = s.categorias.length;
  const n = s.indice + 1;
  vaciar($('avance-texto'),
    el('span', {}, `Categoría ${n} de ${total}`),
    el('span', {}, `${votadas()} de ${total} votadas`));
  $('avance-barra').style.width = `${(n / total) * 100}%`;
}

function ponerEstadoVoto(tipo, texto) {
  const p = $('estado-voto');
  p.className = `estado-voto ${tipo}`;
  p.textContent = texto;
}

function pintarTarjeta() {
  const cat = s.categorias[s.indice];
  actualizarAvance();
  vaciar($('categoria-icono'), icono(cat.icono));
  $('t-categoria').textContent = cat.nombre;
  $('categoria-desc').textContent = cat.descripcion;
  $('leyenda-voto').textContent = `Elige un proyecto para ${cat.nombre}`;

  const votoActual = s.votos.get(cat.id);
  const radios = [];
  const etiquetas = proyectosVotables().map((p) => {
    const { input, etiqueta } = opcionRadio(`voto-${cat.id}`, String(p.id), p.nombre, p.autores, votoActual === p.id);
    input.addEventListener('change', () => guardarVoto(cat, p.id, radios));
    radios.push(input);
    return etiqueta;
  });
  vaciar($('lista-voto'), etiquetas);

  if (votoActual && votoActual === miProyecto()) {
    ponerEstadoVoto('error', 'Este voto era para tu propio proyecto: elige otro.');
  } else if (votoActual) {
    ponerEstadoVoto('ok', '✓ Voto guardado');
  } else {
    ponerEstadoVoto('', '');
  }

  $('btn-anterior').disabled = s.indice === 0;
  $('btn-siguiente').textContent = s.indice === s.categorias.length - 1 ? 'Ver resumen' : 'Siguiente';
  mostrar('v-tarjeta');
}

async function guardarVoto(cat, proyectoId, radios) {
  const previo = s.votos.get(cat.id);
  radios.forEach((r) => (r.disabled = true));
  ponerEstadoVoto('', 'Guardando…');
  try {
    const confirmado = await s.datos.votar(cat.id, proyectoId, s.usuario.id);
    s.votos.set(confirmado.categoria_id, confirmado.proyecto_id);
    ponerEstadoVoto('ok', '✓ Voto guardado');
  } catch (e) {
    // Volver a mostrar lo que de verdad está guardado.
    radios.forEach((r) => (r.checked = previo !== undefined && Number(r.value) === previo));
    ponerEstadoVoto('error', `No se guardó tu voto. ${e.message}`);
    avisar(`No se guardó tu voto: ${e.message}`, 'error');
  } finally {
    radios.forEach((r) => (r.disabled = false));
    actualizarAvance();
  }
}

$('btn-anterior').addEventListener('click', () => {
  if (s.indice > 0) {
    s.indice--;
    pintarTarjeta();
    $('t-categoria').focus();
  }
});

$('btn-siguiente').addEventListener('click', () => {
  if (s.indice < s.categorias.length - 1) {
    s.indice++;
    pintarTarjeta();
    window.scrollTo(0, 0);
    $('t-categoria').focus();
  } else {
    s.modo = 'revision';
    render();
  }
});

// ---------- Revisión ----------
function pintarRevision() {
  const items = s.categorias.map((cat, i) => {
    const votoId = s.votos.get(cat.id);
    const p = votoId ? proyectoPorId(votoId) : null;
    let texto = 'Sin voto';
    let clase = 'revision-voto vacio';
    if (p && p.id === miProyecto()) {
      texto = `${p.nombre} (es tu proyecto: cámbialo)`;
      clase = 'revision-voto alerta';
    } else if (p) {
      texto = p.nombre;
      clase = 'revision-voto';
    }
    return el('li', {},
      el('span', { clase: 'revision-texto' },
        el('span', { clase: 'revision-cat' }, cat.nombre),
        el('span', { clase }, texto)),
      el('button', {
        type: 'button',
        clase: 'btn btn-sec',
        'aria-label': `Cambiar voto de ${cat.nombre}`,
        onclick: () => {
          s.indice = i;
          s.modo = 'tarjeta';
          render();
        },
      }, p ? 'Cambiar' : 'Votar'));
  });
  vaciar($('lista-revision'), items);
  $('error-revision').hidden = true;
  mostrar('v-revision');
}

$('btn-listo').addEventListener('click', async () => {
  const boton = $('btn-listo');
  boton.disabled = true;
  boton.textContent = 'Comprobando…';
  try {
    // Confirmar con el servidor antes de agradecer: nunca decir que algo se guardó si no.
    const votos = await s.datos.misVotos();
    s.votos = new Map(votos.map((v) => [Number(v.categoria_id), Number(v.proyecto_id)]));
    s.modo = 'gracias';
    render();
  } catch (e) {
    $('error-revision').textContent = `No pudimos confirmar tus votos con el servidor. ${e.message}`;
    $('error-revision').hidden = false;
  } finally {
    boton.disabled = false;
    boton.textContent = 'Listo';
  }
});

// ---------- Gracias ----------
function pintarGracias() {
  const n = votadas();
  const total = s.categorias.length;
  const firma = hashCorto(`${s.usuario?.id}:${[...s.votos].join(',')}`);
  $('gracias-resumen').textContent =
    n === total
      ? `commit ${firma} · ${n} de ${total} votos guardados`
      : `commit ${firma} · ${n} de ${total} votos guardados. Te faltan ${total - n}.`;
  const venia = s.vistaActual !== 'v-gracias';
  mostrar('v-gracias');
  if (venia) lanzarConfeti({ cantidad: 90, duracion: 2600 });
}

// ---------- Acciones comunes ----------
document.addEventListener('click', (e) => {
  const accion = e.target.closest('[data-accion]')?.dataset.accion;
  if (accion === 'revisar') {
    s.modo = 'revision';
    render();
  } else if (accion === 'cambiar-mio') {
    s.eligiendoMio = true;
    render();
  }
});

$('btn-reintentar').addEventListener('click', iniciar);

function actualizarRed() {
  $('banner-red').hidden = navigator.onLine;
}
window.addEventListener('online', () => {
  actualizarRed();
  if (s.vistaActual === 'v-error') iniciar();
});
window.addEventListener('offline', actualizarRed);
actualizarRed();

iniciar();
