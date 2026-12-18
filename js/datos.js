// Acceso a Supabase: todas las consultas del sitio pasan por aquí.
// La librería se carga desde el CDN como script clásico (window.supabase).

import { ErrorApp, traducirError } from './errores.js';

const TABLAS_EDITABLES = new Set(['proyectos', 'categorias']);
const COLUMNAS = {
  proyectos: 'id, nombre, autores, enlace, orden',
  categorias: 'id, nombre, descripcion, icono, orden',
};
const SONDEO_MS = 15000; // respaldo por si Realtime se desconecta

/** Lanza un ErrorApp si la respuesta de Supabase trae error; si no, devuelve data. */
async function q(consulta) {
  let respuesta;
  try {
    respuesta = await consulta;
  } catch (e) {
    throw traducirError(e);
  }
  if (respuesta.error) throw traducirError(respuesta.error);
  return respuesta.data;
}

function usuarioDe(user) {
  if (!user) return null;
  return { id: user.id, correo: user.email || null, anonimo: Boolean(user.is_anonymous) };
}

export function crearDatosSupabase(cfg) {
  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'implicit',
    },
  });

  const api = {
    demo: false,

    // ---------- Sesión ----------
    async usuarioActual() {
      const { data, error } = await sb.auth.getSession();
      if (error) throw traducirError(error);
      return usuarioDe(data.session?.user);
    },

    async asegurarSesionAnonima() {
      const actual = await api.usuarioActual();
      if (actual) return actual;
      const { data, error } = await sb.auth.signInAnonymously();
      if (error) throw traducirError(error);
      return usuarioDe(data.user);
    },

    async entrarConClave(correo, clave) {
      const { data, error } = await sb.auth.signInWithPassword({ email: correo, password: clave });
      if (error) throw traducirError(error);
      return usuarioDe(data.user);
    },

    async enviarEnlace(correo) {
      const destino = new URL('admin.html', location.href);
      destino.search = '';
      destino.hash = '';
      const { error } = await sb.auth.signInWithOtp({
        email: correo,
        options: { emailRedirectTo: destino.href },
      });
      if (error) throw traducirError(error);
    },

    async cerrarSesion() {
      await sb.auth.signOut();
    },

    alCambiarSesion(cb) {
      const { data } = sb.auth.onAuthStateChange((evento, sesion) => {
        // Diferido para no llamar a Supabase dentro del propio aviso.
        setTimeout(() => cb(evento, usuarioDe(sesion?.user)), 0);
      });
      return () => data.subscription.unsubscribe();
    },

    async soyAdmin() {
      return Boolean(await q(sb.rpc('es_admin')));
    },

    // ---------- Lecturas ----------
    leerEstado: () => q(sb.from('estado').select('fase, categoria_revelando').eq('id', 1).single()),
    leerProyectos: () => q(sb.from('proyectos').select(COLUMNAS.proyectos).order('orden').order('id')),
    leerCategorias: () => q(sb.from('categorias').select(COLUMNAS.categorias).order('orden').order('id')),
    misVotos: () => q(sb.from('votos').select('categoria_id, proyecto_id')),

    async avance() {
      const filas = await q(sb.rpc('avance_votacion'));
      const f = (Array.isArray(filas) ? filas[0] : filas) || {};
      return { votos: Number(f.votos) || 0, votantes: Number(f.votantes) || 0 };
    },

    async resultados() {
      const filas = await q(sb.rpc('resultados'));
      return (filas || []).map((r) => ({
        categoria_id: Number(r.categoria_id),
        proyecto_id: Number(r.proyecto_id),
        votos: Number(r.votos),
      }));
    },

    // ---------- Votar ----------
    /** Guarda (o cambia) el voto y devuelve la fila que el servidor confirmó. */
    async votar(categoriaId, proyectoId, votanteId) {
      try {
        const fila = await q(
          sb.from('votos')
            .upsert(
              { votante: votanteId, categoria_id: categoriaId, proyecto_id: proyectoId },
              { onConflict: 'votante,categoria_id' },
            )
            .select('categoria_id, proyecto_id')
            .single(),
        );
        if (!fila || Number(fila.proyecto_id) !== Number(proyectoId)) {
          throw new ErrorApp('El servidor no confirmó tu voto. Inténtalo de nuevo.', 'datos');
        }
        return { categoria_id: Number(fila.categoria_id), proyecto_id: Number(fila.proyecto_id) };
      } catch (e) {
        if (e.tipo === 'permiso') throw new ErrorApp('La votación no está abierta en este momento.', 'permiso');
        throw e;
      }
    },

    // ---------- Administración ----------
    async cambiarEstado(cambios) {
      const filas = await q(sb.from('estado').update(cambios).eq('id', 1).select('fase, categoria_revelando'));
      if (!filas?.length) throw new ErrorApp('No tienes permiso para cambiar la fase.', 'permiso');
      return filas[0];
    },

    async guardarFila(tabla, fila) {
      if (!TABLAS_EDITABLES.has(tabla)) throw new ErrorApp('Tabla no permitida.', 'datos');
      const { id, ...valores } = fila;
      const consulta = id
        ? sb.from(tabla).update(valores).eq('id', id).select(COLUMNAS[tabla])
        : sb.from(tabla).insert(valores).select(COLUMNAS[tabla]);
      const filas = await q(consulta);
      if (!filas?.length) throw new ErrorApp('No se guardó: no tienes permiso o la fila ya no existe.', 'permiso');
      return filas[0];
    },

    async borrarFila(tabla, id) {
      if (!TABLAS_EDITABLES.has(tabla)) throw new ErrorApp('Tabla no permitida.', 'datos');
      const filas = await q(sb.from(tabla).delete().eq('id', id).select('id'));
      if (!filas?.length) throw new ErrorApp('No se borró: no tienes permiso o la fila ya no existe.', 'permiso');
    },

    async reiniciarVotos() {
      await q(sb.rpc('reiniciar_votos'));
    },

    // ---------- Tiempo real ----------
    /** Llama a cb(estado) cuando cambia la fase. Devuelve una función para dejar de escuchar. */
    escucharEstado(cb) {
      const canal = sb
        .channel(`estado-${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'estado' }, (cambio) => {
          if (cambio.new && cambio.new.fase) {
            cb({ fase: cambio.new.fase, categoria_revelando: cambio.new.categoria_revelando ?? null });
          }
        })
        .subscribe();
      const sondeo = setInterval(async () => {
        try {
          cb(await api.leerEstado());
        } catch {
          /* sin conexión: se reintenta en el siguiente ciclo */
        }
      }, SONDEO_MS);
      const alVolver = async () => {
        try {
          cb(await api.leerEstado());
        } catch {
          /* ignorado */
        }
      };
      window.addEventListener('online', alVolver);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') alVolver();
      });
      return () => {
        clearInterval(sondeo);
        window.removeEventListener('online', alVolver);
        sb.removeChannel(canal);
      };
    },
  };
  return api;
}
