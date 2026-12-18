// Plantilla de configuración de Commit Awards.
//
// - En GitHub Pages, config.js se genera solo al publicar, con los secretos
//   SUPABASE_URL y SUPABASE_ANON_KEY del repositorio (ver README.md).
// - Para probar en tu computador contra Supabase real: copia este archivo
//   como config.js (que git ignora) y completa los dos valores.
//
// - SUPABASE_URL: la "Project URL", por ejemplo https://abcdefghijkl.supabase.co
// - SUPABASE_ANON_KEY: la clave pública ("anon public" o "Publishable key",
//   que empieza por sb_publishable_). Es segura en un repositorio público
//   porque las políticas RLS de supabase.sql deciden qué puede hacer.
//
// NUNCA pongas aquí la clave service_role ni una "Secret key" (sb_secret_...).
// El sitio se niega a arrancar si detecta una.
window.COMMIT_AWARDS_CONFIG = {
  SUPABASE_URL: 'https://TU-PROYECTO.supabase.co',
  SUPABASE_ANON_KEY: 'TU-CLAVE-ANON-PUBLICA',
};
