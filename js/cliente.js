// Elige la fuente de datos: Supabase real o el modo simulado (solo en local).

import { crearDatosSupabase } from './datos.js';
import { crearDatosSimulados } from './simulado.js';
import { ErrorApp } from './errores.js';

const ES_LOCAL =
  location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

/** true solo si la página corre en local Y la URL trae ?demo. En GitHub Pages siempre es false. */
export const MODO_DEMO = ES_LOCAL && new URLSearchParams(location.search).has('demo');

function rolDeJwt(clave) {
  try {
    const partes = clave.split('.');
    if (partes.length !== 3) return null;
    const json = atob(partes[1].replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(json).role ?? null;
  } catch {
    return null;
  }
}

function validarConfig(cfg) {
  if (!cfg || typeof cfg.SUPABASE_URL !== 'string' || typeof cfg.SUPABASE_ANON_KEY !== 'string') {
    throw new ErrorApp('No se encontró config.js. En GitHub Pages, revisa los secretos SUPABASE_URL y SUPABASE_ANON_KEY y que la última publicación haya terminado bien; en tu computador, copia config.example.js como config.js.', 'config');
  }
  const url = cfg.SUPABASE_URL.trim();
  const clave = cfg.SUPABASE_ANON_KEY.trim();
  if (url.includes('TU-PROYECTO') || clave.includes('TU-CLAVE') || !/^https:\/\/\S+$/.test(url)) {
    throw new ErrorApp('Falta configurar config.js con la URL y la clave pública de Supabase (en GitHub Pages se toma de los secretos del repositorio).', 'config');
  }
  if (clave.startsWith('sb_secret_') || rolDeJwt(clave) === 'service_role') {
    throw new ErrorApp(
      'config.js contiene una clave SECRETA (service_role). Bórrala de inmediato, cámbiala en Supabase y usa la clave pública.',
      'config',
    );
  }
  return { SUPABASE_URL: url, SUPABASE_ANON_KEY: clave };
}

let instancia = null;

/** Devuelve la API de datos (una sola instancia por página). Puede lanzar ErrorApp. */
export function crearDatos() {
  if (instancia) return instancia;
  if (MODO_DEMO) {
    instancia = crearDatosSimulados();
    marcarModoDemo();
    return instancia;
  }
  const cfg = validarConfig(window.COMMIT_AWARDS_CONFIG);
  if (!window.supabase?.createClient) {
    throw new ErrorApp('No se pudo cargar la librería de Supabase. Revisa tu conexión y recarga la página.', 'red');
  }
  instancia = crearDatosSupabase(cfg);
  return instancia;
}

/** URL absoluta a otra página del sitio, conservando ?demo=1 en modo simulado. */
export function urlDelSitio(ruta) {
  const u = new URL(ruta, location.href);
  u.search = '';
  u.hash = '';
  if (MODO_DEMO) u.searchParams.set('demo', '1');
  return u.href;
}

function marcarModoDemo() {
  const marca = document.createElement('div');
  marca.className = 'marca-demo';
  marca.textContent = 'Modo simulado · datos de prueba';
  document.body.append(marca);
}
