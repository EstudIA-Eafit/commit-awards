// Genera config.js para la publicación a partir de los secretos del repositorio.
// Lo ejecuta .github/workflows/publicar.yml; recibe los valores por variables de entorno.
// Uso: node .github/scripts/generar-config.mjs <carpeta-de-salida>

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const salida = process.argv[2] || '_site';
const url = (process.env.SUPABASE_URL || '').trim();
const clave = (process.env.SUPABASE_ANON_KEY || '').trim();

function fallar(mensaje) {
  console.error(`::error::${mensaje}`);
  process.exit(1);
}

function rolDeJwt(texto) {
  try {
    const partes = texto.split('.');
    if (partes.length !== 3) return null;
    return JSON.parse(Buffer.from(partes[1], 'base64url').toString('utf8')).role ?? null;
  } catch {
    return null;
  }
}

if (!url || !clave) {
  fallar('Faltan los secretos SUPABASE_URL o SUPABASE_ANON_KEY (Settings → Secrets and variables → Actions).');
}
if (!/^https:\/\/\S+$/.test(url)) {
  fallar('SUPABASE_URL debe empezar por https:// (por ejemplo https://abcdefghijkl.supabase.co).');
}
if (clave.startsWith('sb_secret_') || rolDeJwt(clave) === 'service_role') {
  fallar('SUPABASE_ANON_KEY contiene una clave SECRETA (service_role / sb_secret_). Usa la clave pública y cambia la secreta en Supabase.');
}

const contenido =
  '// Generado automáticamente al publicar. No editar.\n' +
  `window.COMMIT_AWARDS_CONFIG = ${JSON.stringify({ SUPABASE_URL: url, SUPABASE_ANON_KEY: clave }, null, 2)};\n`;

writeFileSync(join(salida, 'config.js'), contenido);
console.log(`config.js generado en ${salida}/ para ${new URL(url).host}`);
