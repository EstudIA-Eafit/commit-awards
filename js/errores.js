// Errores con un mensaje claro en español, listo para mostrar a la persona.

export class ErrorApp extends Error {
  /**
   * @param {string} mensaje Texto para la persona usuaria.
   * @param {'red'|'permiso'|'datos'|'config'|'otro'} tipo
   */
  constructor(mensaje, tipo = 'otro') {
    super(mensaje);
    this.name = 'ErrorApp';
    this.tipo = tipo;
  }
}

const MSJ_RED = 'Sin conexión con el servidor. Revisa tu internet e inténtalo de nuevo.';

/** Convierte cualquier error (de Supabase, de red, etc.) en un ErrorApp. */
export function traducirError(error) {
  if (error instanceof ErrorApp) return error;
  const msg = String(error?.message ?? error ?? '');
  const codigo = String(error?.code ?? '');

  if (!navigator.onLine || /failed to fetch|networkerror|load failed|network request failed|fetcherror/i.test(msg)) {
    return new ErrorApp(MSJ_RED, 'red');
  }
  if (/anonymous sign-ins are disabled/i.test(msg)) {
    return new ErrorApp('El inicio de sesión anónimo no está activado en Supabase. Avísale a quien organiza.', 'config');
  }
  if (/rate limit|too many requests|security purposes/i.test(msg) || error?.status === 429) {
    return new ErrorApp('Demasiados intentos seguidos. Espera unos minutos e inténtalo de nuevo (el envío de correos tiene un límite por hora; entrar con contraseña no lo usa).', 'red');
  }
  if (/invalid login credentials/i.test(msg)) {
    return new ErrorApp('Correo o contraseña incorrectos.', 'permiso');
  }
  if (/email not confirmed/i.test(msg)) {
    return new ErrorApp('Ese usuario no está confirmado. En Supabase, créalo marcando "Auto Confirm User" o confírmalo en Authentication → Users.', 'config');
  }
  if (/email logins are disabled|email provider is disabled|signups not allowed/i.test(msg)) {
    return new ErrorApp('El acceso con correo está desactivado en Supabase (Authentication → Sign In / Providers → Email).', 'config');
  }
  if (/resultados aún no están disponibles/i.test(msg)) {
    return new ErrorApp('Los resultados aún no están disponibles.', 'permiso');
  }
  if (codigo === '42501' || /row-level security|permission denied|not authorized/i.test(msg)) {
    return new ErrorApp('No tienes permiso para esta acción en este momento.', 'permiso');
  }
  if (codigo === '23503') {
    return new ErrorApp('Ese proyecto o categoría ya no existe. Recarga la página.', 'datos');
  }
  if (codigo === '23514' || codigo === '22001') {
    return new ErrorApp('Algún dato no es válido: revisa la longitud de los textos y que el enlace empiece por https://.', 'datos');
  }
  if (/invalid api key|no api key/i.test(msg)) {
    return new ErrorApp('La clave de Supabase en config.js no es válida.', 'config');
  }
  return new ErrorApp(msg || 'Ocurrió un error inesperado. Inténtalo de nuevo.', 'otro');
}
