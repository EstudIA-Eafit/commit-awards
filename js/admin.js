// Panel de administración (admin.html).

import { crearDatos, urlDelSitio } from './cliente.js';
import { el, vaciar, avisar, confirmar, conBotonOcupado, urlSegura } from './ui.js';
import { icono, ICONOS, ICONOS_DE_CATEGORIA } from './iconos.js';

const $ = (id) => document.getElementById(id);
const AVANCE_MS = 5000;

const a = {
  datos: null,
  usuario: null,
  estado: null,
  proyectos: [],
  categorias: [],
  editores: {},
  sondeo: null,
  pararEstado: null,
  turno: 0,
};

const FASES = {
  preparando: {
    nombre: 'Preparando',
    titulo: '¿Volver a “Preparando”?',
    mensaje: 'Los celulares mostrarán “La votación abre pronto” y no se podrá votar. Los votos ya emitidos se conservan.',
    aceptar: 'Sí, preparar',
  },
  abierta: {
    nombre: 'Votación abierta',
    titulo: '¿Abrir la votación?',
    mensaje: 'Desde ya, cada celular podrá votar y cambiar sus votos.',
    aceptar: 'Sí, abrir votación',
  },
  cerrada: {
    nombre: 'Votación cerrada',
    titulo: '¿Cerrar la votación?',
    mensaje: 'Nadie podrá votar ni cambiar votos. Los conteos quedarán disponibles para la gala.',
    aceptar: 'Sí, cerrar votación',
  },
  revelando: {
    nombre: 'Revelando',
    titulo: '¿Empezar la revelación?',
    mensaje: 'La gala pasará a la ceremonia de premios. Ten la gala abierta y compartida en Zoom.',
    aceptar: 'Sí, empezar revelación',
  },
};

// ---------- Vistas ----------
function mostrar(id) {
  for (const v of document.querySelectorAll('#principal > section, #a-panel')) v.hidden = v.id !== id;
  document.querySelector(`#${id} h1`)?.focus({ preventScroll: true });
}

function mostrarError(e) {
  $('a-error-texto').textContent = e?.message || 'Ocurrió un error inesperado.';
  mostrar('a-error');
}

function pintarSesion(usuario) {
  $('sesion').hidden = !usuario || usuario.anonimo;
  $('sesion-correo').textContent = usuario?.correo || '';
}

// ---------- Sesión ----------
function leerErrorDeEnlace() {
  const hash = new URLSearchParams(location.hash.slice(1));
  const consulta = new URLSearchParams(location.search);
  const codigo = hash.get('error_code') || consulta.get('error_code');
  const error = hash.get('error') || consulta.get('error');
  if (!codigo && !error) return null;
  history.replaceState(null, '', location.pathname + (a.datos?.demo ? '?demo=1' : ''));
  if (codigo === 'otp_expired') return 'El enlace expiró o ya se usó. Pide uno nuevo.';
  return 'No se pudo iniciar sesión con ese enlace. Pide uno nuevo.';
}

async function evaluarSesion() {
  const turno = ++a.turno;
  try {
    const usuario = await a.datos.usuarioActual();
    if (turno !== a.turno) return;
    // Supabase repite SIGNED_IN al volver a la pestaña: si nada cambió, no tocar el panel.
    if (usuario && a.usuario?.id === usuario.id && $('a-panel').childElementCount) return;
    a.usuario = usuario;
    pintarSesion(usuario);
    if (!usuario || usuario.anonimo) {
      cerrarPanel();
      const nota = leerErrorDeEnlace();
      $('login-nota').textContent = nota || '';
      $('login-nota').hidden = !nota;
      mostrar('a-login');
      return;
    }
    const esAdmin = await a.datos.soyAdmin();
    if (turno !== a.turno) return;
    if (!esAdmin) {
      cerrarPanel();
      mostrar('a-sin-acceso');
      return;
    }
    await abrirPanel();
  } catch (e) {
    if (turno === a.turno) mostrarError(e);
  }
}

/** Valida el formulario de acceso. Devuelve { correo, clave } o null (y muestra el error). */
function validarLogin(conClave) {
  const entradaCorreo = $('login-correo');
  const entradaClave = $('login-clave');
  const correo = entradaCorreo.value.trim();
  const clave = entradaClave.value;
  let error = '';
  let invalida = null;
  if (!correo) {
    error = 'Escribe tu correo.';
    invalida = entradaCorreo;
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
    error = 'Ese correo no parece válido. Revisa que tenga la forma nombre@dominio.com.';
    invalida = entradaCorreo;
  } else if (conClave && !clave) {
    error = 'Escribe tu contraseña.';
    invalida = entradaClave;
  }
  $('login-error').textContent = error;
  entradaCorreo.setAttribute('aria-invalid', invalida === entradaCorreo ? 'true' : 'false');
  entradaClave.setAttribute('aria-invalid', invalida === entradaClave ? 'true' : 'false');
  if (invalida) {
    invalida.focus();
    return null;
  }
  return { correo, clave };
}

// Entrar con correo y contraseña (no envía correos ni usa redirecciones).
$('form-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const datos = validarLogin(true);
  if (!datos) return;
  try {
    await conBotonOcupado($('btn-entrar'), () => a.datos.entrarConClave(datos.correo, datos.clave), 'Entrando…');
    $('login-clave').value = '';
    await evaluarSesion();
  } catch (err) {
    $('login-error').textContent = err.message;
    $('login-clave').focus();
  }
});

// Alternativa: enlace mágico por correo.
$('btn-enlace').addEventListener('click', async () => {
  const datos = validarLogin(false);
  if (!datos) return;
  try {
    await conBotonOcupado($('btn-enlace'), () => a.datos.enviarEnlace(datos.correo), 'Enviando…');
    const enviado = $('login-enviado');
    enviado.textContent = a.datos.demo
      ? 'Modo simulado: sesión iniciada sin correo.'
      : `Listo. Revisa tu bandeja (y la carpeta de spam) en ${datos.correo} y abre el enlace desde este mismo dispositivo. Caduca en 1 hora.`;
    enviado.hidden = false;
  } catch (err) {
    $('login-error').textContent = `No se pudo enviar el enlace. ${err.message}`;
  }
});

document.addEventListener('click', async (e) => {
  const accion = e.target.closest('[data-accion]')?.dataset.accion;
  if (accion === 'salir') {
    await a.datos.cerrarSesion();
    cerrarPanel();
    await evaluarSesion();
  } else if (accion === 'reintentar') {
    iniciar();
  }
});

// ---------- Panel ----------
function cerrarPanel() {
  clearInterval(a.sondeo);
  a.sondeo = null;
  a.pararEstado?.();
  a.pararEstado = null;
  vaciar($('a-panel'));
}

async function abrirPanel() {
  if ($('a-panel').childElementCount) {
    mostrar('a-panel');
    return;
  }
  $('a-panel').append($('tpl-panel').content.cloneNode(true));
  $('enlace-gala').href = urlDelSitio('gala.html');
  $('enlace-voto').href = urlDelSitio('./');
  $('herramientas-demo').hidden = !a.datos.demo;

  a.editores.proyectos = crearEditor(CONFIG_PROYECTOS);
  a.editores.categorias = crearEditor(CONFIG_CATEGORIAS);

  $('botones-fase').addEventListener('click', (e) => {
    const fase = e.target.closest('[data-fase]')?.dataset.fase;
    if (fase) cambiarFase(fase, e.target.closest('button'));
  });
  $('btn-resultados').addEventListener('click', (e) => conBotonOcupado(e.currentTarget, cargarResultados, 'Actualizando…'));
  $('btn-reiniciar').addEventListener('click', reiniciar);
  $('btn-simular').addEventListener('click', async (e) => {
    await conBotonOcupado(e.currentTarget, () => a.datos.simularVotos(12));
    avisar('Se agregaron 12 votantes simulados.', 'ok');
    refrescarTodo();
  });
  $('btn-restablecer').addEventListener('click', async () => {
    const ok = await confirmar({ titulo: '¿Restablecer los datos de prueba?', mensaje: 'Vuelven los proyectos y categorías de ejemplo, sin votos.', aceptar: 'Restablecer', peligro: true });
    if (!ok) return;
    await a.datos.borrarTodoSimulado();
    refrescarTodo();
  });

  mostrar('a-panel');
  await refrescarTodo();
  a.pararEstado = a.datos.escucharEstado((estado) => {
    if (estado.fase !== a.estado?.fase || estado.categoria_revelando !== a.estado?.categoria_revelando) {
      a.estado = estado;
      pintarFase();
      cargarResultados();
    }
  });
  a.sondeo = setInterval(cargarAvance, AVANCE_MS);
}

async function refrescarTodo() {
  try {
    const [estado, proyectos, categorias] = await Promise.all([
      a.datos.leerEstado(),
      a.datos.leerProyectos(),
      a.datos.leerCategorias(),
    ]);
    a.estado = estado;
    a.proyectos = proyectos;
    a.categorias = categorias;
  } catch (e) {
    avisar(`No se pudieron cargar los datos. ${e.message}`, 'error');
    return;
  }
  pintarFase();
  a.editores.proyectos?.pintar();
  a.editores.categorias?.pintar();
  await Promise.all([cargarAvance(), cargarResultados()]);
}

// ---------- Fase ----------
function pintarFase() {
  if (!$('fase-actual')) return;
  const fase = a.estado?.fase;
  $('fase-actual').textContent = FASES[fase]?.nombre || '—';
  $('fase-actual').dataset.fase = fase || '';
  for (const b of document.querySelectorAll('[data-fase]')) {
    const actual = b.dataset.fase === fase;
    b.disabled = actual;
    b.setAttribute('aria-pressed', String(actual));
  }
  const cat = a.categorias.find((c) => c.id === a.estado?.categoria_revelando);
  $('fase-revelando').textContent = fase === 'revelando' && cat ? `La gala está en la categoría: ${cat.nombre}` : '';
}

async function cambiarFase(fase, boton) {
  const info = FASES[fase];
  const ok = await confirmar({ titulo: info.titulo, mensaje: info.mensaje, aceptar: info.aceptar });
  if (!ok) return;
  try {
    const cambios = fase === 'revelando' || fase === 'preparando' ? { fase, categoria_revelando: null } : { fase };
    a.estado = await conBotonOcupado(boton, () => a.datos.cambiarEstado(cambios), 'Cambiando…');
    pintarFase();
    avisar(`Fase cambiada a: ${info.nombre}.`, 'ok');
    cargarResultados();
  } catch (e) {
    avisar(`No se cambió la fase. ${e.message}`, 'error');
  }
}

// ---------- Avance y resultados ----------
async function cargarAvance() {
  if (!$('a-votos')) return;
  try {
    const { votos, votantes } = await a.datos.avance();
    $('a-votos').textContent = String(votos);
    $('a-votantes').textContent = String(votantes);
  } catch {
    /* se reintenta en el siguiente ciclo */
  }
}

async function cargarResultados() {
  const caja = $('resultados');
  if (!caja) return;
  let filas;
  try {
    filas = await a.datos.resultados();
  } catch (e) {
    vaciar(caja, el('p', { clase: 'mensaje-error' }, `No se pudieron cargar los resultados. ${e.message}`));
    return;
  }
  if (!a.categorias.length) {
    vaciar(caja, el('p', { clase: 'ayuda' }, 'No hay categorías.'));
    return;
  }
  const tablas = a.categorias.map((cat) => {
    const conteo = new Map(filas.filter((r) => r.categoria_id === cat.id).map((r) => [r.proyecto_id, r.votos]));
    const lista = a.proyectos
      .map((p) => ({ p, votos: conteo.get(p.id) || 0 }))
      .sort((x, y) => y.votos - x.votos || x.p.orden - y.p.orden);
    const max = lista[0]?.votos || 0;
    const empate = max > 0 && lista.filter((x) => x.votos === max).length > 1;
    return el('div', { clase: 'resultado' },
      el('h3', {}, cat.nombre),
      el('table', { clase: 'tabla' },
        el('caption', { clase: 'sr-only' }, `Votos en ${cat.nombre}`),
        el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Proyecto'), el('th', { scope: 'col', clase: 'num' }, 'Votos'))),
        el('tbody', {},
          lista.map(({ p, votos }) =>
            el('tr', { clase: votos === max && max > 0 ? 'lider' : '' },
              el('td', {}, p.nombre,
                votos === max && max > 0 ? el('span', { clase: 'etiqueta-lider' }, empate ? ' · empate' : ' · gana') : null),
              el('td', { clase: 'num' }, String(votos)))))));
  });
  vaciar(caja, tablas);
}

// ---------- Reinicio ----------
async function reiniciar() {
  const paso1 = await confirmar({
    titulo: '¿Reiniciar todos los votos?',
    mensaje: 'Se borrarán TODOS los votos y la fase volverá a “Preparando”. No se puede deshacer.',
    aceptar: 'Continuar',
    peligro: true,
  });
  if (!paso1) return;
  const paso2 = await confirmar({
    titulo: 'Confirmación final',
    mensaje: 'Esta es la segunda confirmación. Los votos borrados no se pueden recuperar.',
    aceptar: 'Borrar todos los votos',
    peligro: true,
    palabra: 'REINICIAR',
  });
  if (!paso2) return;
  try {
    await conBotonOcupado($('btn-reiniciar'), () => a.datos.reiniciarVotos(), 'Reiniciando…');
    avisar('Votos reiniciados. La fase volvió a “Preparando”.', 'ok');
    await refrescarTodo();
  } catch (e) {
    avisar(`No se reiniciaron los votos. ${e.message}`, 'error');
  }
}

// ---------- Editor de proyectos y categorías ----------
const CONFIG_PROYECTOS = {
  tabla: 'proyectos',
  contenedor: 'editor-proyectos',
  singular: 'proyecto',
  campos: [
    { nombre: 'nombre', etiqueta: 'Nombre del proyecto', tipo: 'text', requerido: true, max: 120 },
    { nombre: 'autores', etiqueta: 'Autores', tipo: 'text', max: 200, ayuda: 'Por ejemplo: Ana y Luis' },
    { nombre: 'enlace', etiqueta: 'Enlace al sitio publicado (opcional)', tipo: 'url', max: 500, ayuda: 'Debe empezar por https://' },
  ],
  lista: () => a.proyectos,
  resumen: (p) => [
    el('span', { clase: 'fila-titulo' }, p.nombre),
    p.autores ? el('span', { clase: 'fila-sub' }, p.autores) : null,
    urlSegura(p.enlace) ? el('a', { href: urlSegura(p.enlace), target: '_blank', rel: 'noopener noreferrer', clase: 'fila-enlace' }, 'Ver sitio ↗') : null,
  ],
};

const CONFIG_CATEGORIAS = {
  tabla: 'categorias',
  contenedor: 'editor-categorias',
  singular: 'categoría',
  campos: [
    { nombre: 'nombre', etiqueta: 'Nombre de la categoría', tipo: 'text', requerido: true, max: 80 },
    { nombre: 'descripcion', etiqueta: 'Qué se premia', tipo: 'textarea', max: 240 },
    { nombre: 'icono', etiqueta: 'Ícono', tipo: 'icono' },
  ],
  lista: () => a.categorias,
  resumen: (c) => [
    el('span', { clase: 'fila-titulo' }, icono(c.icono, 'icono icono-fila'), c.nombre),
    c.descripcion ? el('span', { clase: 'fila-sub' }, c.descripcion) : null,
  ],
};

function crearEditor(cfg) {
  const seccion = $(cfg.contenedor);
  let editandoId = null;
  const entradas = {};
  const errores = {};

  const campos = cfg.campos.map((c) => {
    const id = `${cfg.tabla}-${c.nombre}`;
    let control;
    if (c.tipo === 'textarea') {
      control = el('textarea', { id, name: c.nombre, rows: 2, maxlength: c.max });
    } else if (c.tipo === 'icono') {
      const vista = el('span', { clase: 'icono-vista', 'aria-hidden': 'true' });
      const select = el('select', { id, name: c.nombre },
        ICONOS_DE_CATEGORIA.map((k) => el('option', { value: k }, ICONOS[k].nombre)));
      const actualizarVista = () => vaciar(vista, icono(select.value));
      select.addEventListener('change', actualizarVista);
      select.actualizarVista = actualizarVista;
      actualizarVista();
      entradas[c.nombre] = select;
      return el('div', { clase: 'campo' },
        el('label', { for: id }, c.etiqueta),
        el('div', { clase: 'icono-selector' }, vista, select));
    } else {
      control = el('input', {
        id,
        name: c.nombre,
        type: c.tipo === 'url' ? 'url' : 'text',
        maxlength: c.max,
        required: c.requerido,
        inputmode: c.tipo === 'url' ? 'url' : null,
        autocomplete: 'off',
      });
    }
    entradas[c.nombre] = control;
    errores[c.nombre] = el('p', { id: `${id}-error`, clase: 'error-campo', role: 'alert' });
    control.setAttribute('aria-describedby', `${id}-error${c.ayuda ? ` ${id}-ayuda` : ''}`);
    return el('div', { clase: 'campo' },
      el('label', { for: id }, c.etiqueta, c.requerido ? el('span', { clase: 'ayuda' }, ' (obligatorio)') : null),
      control,
      c.ayuda ? el('span', { id: `${id}-ayuda`, clase: 'ayuda' }, c.ayuda) : null,
      errores[c.nombre]);
  });

  const tituloForm = el('h3', {}, `Agregar ${cfg.singular}`);
  const btnGuardar = el('button', { type: 'submit', clase: 'btn' }, 'Agregar');
  const btnCancelar = el('button', { type: 'button', clase: 'btn btn-sec', hidden: true }, 'Cancelar edición');
  const form = el('form', { clase: 'form-editor', novalidate: true }, tituloForm, campos, el('div', { clase: 'form-botones' }, btnGuardar, btnCancelar));
  const lista = el('ol', { clase: 'lista-editor' });
  const vacio = el('p', { clase: 'ayuda' }, `Aún no hay ${cfg.tabla}.`);
  seccion.append(form, el('h3', {}, 'Lista y orden'), vacio, lista);

  function limpiar() {
    editandoId = null;
    form.reset();
    entradas.icono?.actualizarVista();
    Object.values(errores).forEach((p) => (p.textContent = ''));
    Object.values(entradas).forEach((i) => i.removeAttribute('aria-invalid'));
    tituloForm.textContent = `Agregar ${cfg.singular}`;
    btnGuardar.textContent = 'Agregar';
    btnCancelar.hidden = true;
  }

  function validar() {
    const valores = {};
    let primeroConError = null;
    for (const c of cfg.campos) {
      const control = entradas[c.nombre];
      const valor = control.value.trim();
      let error = '';
      if (c.requerido && !valor) error = 'Este campo es obligatorio.';
      else if (c.max && valor.length > c.max) error = `Máximo ${c.max} caracteres.`;
      else if (c.tipo === 'url' && valor && !/^https?:\/\/\S+$/i.test(valor)) error = 'El enlace debe empezar por https:// y no tener espacios.';
      else if (c.nombre === 'nombre' && valor) {
        const repetido = cfg.lista().some((f) => f.id !== editandoId && f.nombre.trim().toLowerCase() === valor.toLowerCase());
        if (repetido) error = `Ya existe un ${cfg.singular} con ese nombre.`;
      }
      if (errores[c.nombre]) errores[c.nombre].textContent = error;
      control.setAttribute('aria-invalid', error ? 'true' : 'false');
      if (error && !primeroConError) primeroConError = control;
      valores[c.nombre] = c.tipo === 'url' ? valor || null : valor;
    }
    if (primeroConError) {
      primeroConError.focus();
      return null;
    }
    return valores;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const valores = validar();
    if (!valores) return;
    const fila = editandoId
      ? { id: editandoId, ...valores }
      : { ...valores, orden: Math.max(0, ...cfg.lista().map((f) => f.orden)) + 1 };
    try {
      await conBotonOcupado(btnGuardar, () => a.datos.guardarFila(cfg.tabla, fila), 'Guardando…');
      avisar(editandoId ? 'Cambios guardados.' : `Se agregó: ${valores.nombre}`, 'ok');
      limpiar();
      await refrescarTodo();
    } catch (err) {
      avisar(`No se guardó. ${err.message}`, 'error');
    }
  });

  btnCancelar.addEventListener('click', limpiar);

  function editar(fila) {
    editandoId = fila.id;
    for (const c of cfg.campos) entradas[c.nombre].value = fila[c.nombre] ?? '';
    entradas.icono?.actualizarVista();
    tituloForm.textContent = `Editar ${cfg.singular}`;
    btnGuardar.textContent = 'Guardar cambios';
    btnCancelar.hidden = false;
    form.scrollIntoView({ block: 'start', behavior: 'smooth' });
    entradas.nombre.focus({ preventScroll: true });
  }

  async function mover(indice, delta) {
    const nuevas = [...cfg.lista()];
    const destino = indice + delta;
    if (destino < 0 || destino >= nuevas.length) return;
    [nuevas[indice], nuevas[destino]] = [nuevas[destino], nuevas[indice]];
    try {
      for (const [i, f] of nuevas.entries()) {
        if (f.orden !== i + 1) await a.datos.guardarFila(cfg.tabla, { id: f.id, orden: i + 1 });
      }
    } catch (err) {
      avisar(`No se pudo cambiar el orden. ${err.message}`, 'error');
    }
    await refrescarTodo();
    lista.querySelectorAll('li')[destino]?.querySelector(`[data-mover="${delta}"]`)?.focus();
  }

  async function borrar(fila) {
    const extra = cfg.tabla === 'proyectos'
      ? 'También se borrarán los votos que haya recibido.'
      : 'También se borrarán los votos de esta categoría.';
    const ok = await confirmar({
      titulo: `¿Borrar “${fila.nombre}”?`,
      mensaje: `${extra} No se puede deshacer.`,
      aceptar: 'Borrar',
      peligro: true,
    });
    if (!ok) return;
    try {
      await a.datos.borrarFila(cfg.tabla, fila.id);
      if (editandoId === fila.id) limpiar();
      avisar(`Se borró: ${fila.nombre}`, 'ok');
      await refrescarTodo();
    } catch (err) {
      avisar(`No se borró. ${err.message}`, 'error');
    }
  }

  function pintar() {
    const filas = cfg.lista();
    vacio.hidden = filas.length > 0;
    vaciar(lista, filas.map((f, i) =>
      el('li', { clase: 'fila-editor' },
        el('span', { clase: 'fila-texto' }, cfg.resumen(f)),
        el('span', { clase: 'fila-acciones' },
          el('button', { type: 'button', clase: 'btn btn-sec', 'data-mover': '-1', disabled: i === 0, 'aria-label': `Subir ${f.nombre}`, onclick: () => mover(i, -1) }, '↑'),
          el('button', { type: 'button', clase: 'btn btn-sec', 'data-mover': '1', disabled: i === filas.length - 1, 'aria-label': `Bajar ${f.nombre}`, onclick: () => mover(i, 1) }, '↓'),
          el('button', { type: 'button', clase: 'btn btn-sec', 'aria-label': `Editar ${f.nombre}`, onclick: () => editar(f) }, 'Editar'),
          el('button', { type: 'button', clase: 'btn btn-sec btn-borrar', 'aria-label': `Borrar ${f.nombre}`, onclick: () => borrar(f) }, 'Borrar')))));
  }

  return { pintar };
}

// ---------- Arranque ----------
let escuchandoSesion = false;
async function iniciar() {
  mostrar('a-cargando');
  try {
    a.datos = crearDatos();
  } catch (e) {
    mostrarError(e);
    return;
  }
  if (!escuchandoSesion) {
    a.datos.alCambiarSesion((evento) => {
      if (evento === 'SIGNED_IN' || evento === 'SIGNED_OUT' || evento === 'USER_UPDATED') evaluarSesion();
    });
    escuchandoSesion = true;
  }
  await evaluarSesion();
}

iniciar();
