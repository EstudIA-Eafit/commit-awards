// Modo simulado: imita a Supabase solo en este navegador, para probar sin
// proyecto real. Se activa con ?demo=1 y SOLO en localhost (ver cliente.js).
//
// - Los datos viven en localStorage; las pestañas se avisan entre sí con
//   BroadcastChannel, así el "celular", la gala y el panel cambian juntos.
// - Cada pestaña es un votante distinto (identificador en sessionStorage).
// - Agrega &fallos=1 a la URL para que 1 de cada 3 votos falle a propósito.
// - Con las herramientas del navegador en "Offline" se simula sin conexión.

import { ErrorApp } from './errores.js';

const CLAVE_DB = 'commit-awards:demo-db';
const CLAVE_ADMIN = 'commit-awards:demo-admin';
const CLAVE_VOTANTE = 'commit-awards:demo-votante';
const CON_FALLOS = new URLSearchParams(location.search).has('fallos');
const canal = 'BroadcastChannel' in window ? new BroadcastChannel('commit-awards-demo') : null;

function datosIniciales() {
  return {
    siguienteId: 100,
    estado: { fase: 'preparando', categoria_revelando: null },
    proyectos: [
      ['Recetario de la abuela', 'Laura M.', 'https://example.com/recetario'],
      ['Turnos al día', 'Andrés y Paula', 'https://example.com/turnos'],
      ['Presupuesto claro', 'Camila R.', ''],
      ['Adopta una mascota', 'Juan y Sofía', 'https://example.com/mascotas'],
      ['Bitácora de lecturas', 'Mateo G.', ''],
      ['Agenda del gimnasio', 'Valentina y Diego', 'https://example.com/gimnasio'],
      ['Calculadora de propinas', 'Sara P.', ''],
      ['Lista de mercado', 'Tomás y Ana', 'https://example.com/mercado'],
    ].map(([nombre, autores, enlace], i) => ({ id: i + 1, nombre, autores, enlace: enlace || null, orden: i + 1 })),
    categorias: [
      ['Completitud', 'Cumple los requisitos mínimos del trabajo final.', 'check'],
      ['Mejor look & feel', 'Diseño, colores, tipografía y adaptación al celular.', 'paleta'],
      ['Mejor solución', 'Resuelve mejor la necesidad de su persona usuaria.', 'bombilla'],
      ['Mejor manejo de errores', 'Validación y mensajes claros ante entradas vacías, inválidas o repetidas.', 'escudo'],
      ['Mejor documentación', 'README y evidencias más útiles.', 'libro'],
      ['Premio del público', 'El proyecto favorito, sin más criterio.', 'corazon'],
    ].map(([nombre, descripcion, icono], i) => ({ id: 11 + i, nombre, descripcion, icono, orden: i + 1 })),
    votos: [],
  };
}

function leer() {
  try {
    const texto = localStorage.getItem(CLAVE_DB);
    if (texto) return JSON.parse(texto);
  } catch {
    /* datos dañados: se reinician */
  }
  return guardar(datosIniciales(), false);
}

function guardar(db, avisar = true) {
  localStorage.setItem(CLAVE_DB, JSON.stringify(db));
  if (avisar) canal?.postMessage('cambio');
  return db;
}

const copia = (x) => JSON.parse(JSON.stringify(x));
const ordenar = (lista) => [...lista].sort((a, b) => a.orden - b.orden || a.id - b.id);

async function red() {
  await new Promise((r) => setTimeout(r, 120 + Math.random() * 230));
  if (!navigator.onLine) throw new ErrorApp('Sin conexión con el servidor. Revisa tu internet e inténtalo de nuevo.', 'red');
}

function idVotante() {
  let id = sessionStorage.getItem(CLAVE_VOTANTE);
  if (!id) {
    id = `demo-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(CLAVE_VOTANTE, id);
  }
  return id;
}

const correoAdmin = () => localStorage.getItem(CLAVE_ADMIN);
const esAdmin = () => {
  const c = correoAdmin();
  return Boolean(c) && !c.includes('noadmin');
};

function exigirAdmin() {
  if (!esAdmin()) throw new ErrorApp('No tienes permiso para esta acción en este momento.', 'permiso');
}

export function crearDatosSimulados() {
  const oyentesSesion = new Set();
  const avisarSesion = (evento) => {
    const u = correoAdmin() ? { id: 'demo-admin', correo: correoAdmin(), anonimo: false } : null;
    oyentesSesion.forEach((cb) => cb(evento, u));
  };

  const api = {
    demo: true,

    async usuarioActual() {
      await red();
      const c = correoAdmin();
      return c ? { id: 'demo-admin', correo: c, anonimo: false } : null;
    },

    async asegurarSesionAnonima() {
      await red();
      return { id: idVotante(), correo: null, anonimo: true };
    },

    async entrarConClave(correo, clave) {
      await red();
      // En el modo simulado la contraseña "incorrecta" falla; cualquier otra entra.
      if (clave === 'incorrecta') throw new ErrorApp('Correo o contraseña incorrectos.', 'permiso');
      localStorage.setItem(CLAVE_ADMIN, correo.toLowerCase());
      setTimeout(() => avisarSesion('SIGNED_IN'), 0);
      return { id: 'demo-admin', correo: correo.toLowerCase(), anonimo: false };
    },

    async enviarEnlace(correo) {
      await red();
      // En el modo simulado no hay correo: la sesión se abre de inmediato.
      // Un correo que contenga "noadmin" sirve para probar el acceso denegado.
      localStorage.setItem(CLAVE_ADMIN, correo.toLowerCase());
      setTimeout(() => avisarSesion('SIGNED_IN'), 0);
    },

    async cerrarSesion() {
      localStorage.removeItem(CLAVE_ADMIN);
      setTimeout(() => avisarSesion('SIGNED_OUT'), 0);
    },

    alCambiarSesion(cb) {
      oyentesSesion.add(cb);
      return () => oyentesSesion.delete(cb);
    },

    async soyAdmin() {
      await red();
      return esAdmin();
    },

    async leerEstado() {
      await red();
      return copia(leer().estado);
    },
    async leerProyectos() {
      await red();
      return ordenar(copia(leer().proyectos));
    },
    async leerCategorias() {
      await red();
      return ordenar(copia(leer().categorias));
    },
    async misVotos() {
      await red();
      const yo = idVotante();
      return leer().votos.filter((v) => v.votante === yo).map(({ categoria_id, proyecto_id }) => ({ categoria_id, proyecto_id }));
    },

    async avance() {
      await red();
      const { votos } = leer();
      return { votos: votos.length, votantes: new Set(votos.map((v) => v.votante)).size };
    },

    async resultados() {
      await red();
      const db = leer();
      if (!esAdmin() && !['cerrada', 'revelando'].includes(db.estado.fase)) {
        throw new ErrorApp('Los resultados aún no están disponibles.', 'permiso');
      }
      const conteo = new Map();
      for (const v of db.votos) {
        const k = `${v.categoria_id}|${v.proyecto_id}`;
        conteo.set(k, (conteo.get(k) || 0) + 1);
      }
      return [...conteo].map(([k, votos]) => {
        const [categoria_id, proyecto_id] = k.split('|').map(Number);
        return { categoria_id, proyecto_id, votos };
      });
    },

    async votar(categoriaId, proyectoId) {
      await red();
      if (CON_FALLOS && Math.random() < 1 / 3) {
        throw new ErrorApp('Sin conexión con el servidor. Revisa tu internet e inténtalo de nuevo.', 'red');
      }
      const db = leer();
      if (db.estado.fase !== 'abierta') throw new ErrorApp('La votación no está abierta en este momento.', 'permiso');
      if (!db.categorias.some((c) => c.id === categoriaId) || !db.proyectos.some((p) => p.id === proyectoId)) {
        throw new ErrorApp('Ese proyecto o categoría ya no existe. Recarga la página.', 'datos');
      }
      const yo = idVotante();
      const existente = db.votos.find((v) => v.votante === yo && v.categoria_id === categoriaId);
      if (existente) existente.proyecto_id = proyectoId;
      else db.votos.push({ votante: yo, categoria_id: categoriaId, proyecto_id: proyectoId });
      guardar(db);
      return { categoria_id: categoriaId, proyecto_id: proyectoId };
    },

    async cambiarEstado(cambios) {
      await red();
      exigirAdmin();
      const db = leer();
      Object.assign(db.estado, cambios);
      guardar(db);
      return copia(db.estado);
    },

    async guardarFila(tabla, fila) {
      await red();
      exigirAdmin();
      const db = leer();
      const lista = db[tabla];
      if (!lista) throw new ErrorApp('Tabla no permitida.', 'datos');
      let resultado;
      if (fila.id) {
        resultado = lista.find((x) => x.id === fila.id);
        if (!resultado) throw new ErrorApp('No se guardó: la fila ya no existe.', 'permiso');
        Object.assign(resultado, fila);
      } else {
        resultado = { ...fila, id: db.siguienteId++ };
        lista.push(resultado);
      }
      guardar(db);
      return copia(resultado);
    },

    async borrarFila(tabla, id) {
      await red();
      exigirAdmin();
      const db = leer();
      if (!db[tabla]) throw new ErrorApp('Tabla no permitida.', 'datos');
      db[tabla] = db[tabla].filter((x) => x.id !== id);
      const campo = tabla === 'proyectos' ? 'proyecto_id' : 'categoria_id';
      db.votos = db.votos.filter((v) => v[campo] !== id); // como "on delete cascade"
      if (tabla === 'categorias' && db.estado.categoria_revelando === id) db.estado.categoria_revelando = null;
      guardar(db);
    },

    async reiniciarVotos() {
      await red();
      exigirAdmin();
      const db = leer();
      db.votos = [];
      db.estado = { fase: 'preparando', categoria_revelando: null };
      guardar(db);
    },

    /** Solo en modo simulado: agrega votantes ficticios con votos al azar. */
    async simularVotos(cantidad = 12) {
      await red();
      exigirAdmin();
      const db = leer();
      for (let i = 0; i < cantidad; i++) {
        const votante = `demo-sim-${Math.random().toString(36).slice(2, 8)}`;
        for (const c of db.categorias) {
          // Sesgo hacia los primeros proyectos para que haya ganadores (y a veces empates).
          const idx = Math.min(db.proyectos.length - 1, Math.floor(Math.random() ** 1.6 * db.proyectos.length));
          const p = db.proyectos[idx];
          if (p) db.votos.push({ votante, categoria_id: c.id, proyecto_id: p.id });
        }
      }
      guardar(db);
    },

    async borrarTodoSimulado() {
      localStorage.removeItem(CLAVE_DB);
      leer();
      canal?.postMessage('cambio');
    },

    escucharEstado(cb) {
      const avisar = () => cb(copia(leer().estado));
      const alMensaje = () => avisar();
      const alAlmacen = (e) => {
        if (e.key === CLAVE_DB) avisar();
      };
      canal?.addEventListener('message', alMensaje);
      window.addEventListener('storage', alAlmacen);
      const sondeo = setInterval(avisar, 3000);
      return () => {
        canal?.removeEventListener('message', alMensaje);
        window.removeEventListener('storage', alAlmacen);
        clearInterval(sondeo);
      };
    },
  };
  return api;
}
