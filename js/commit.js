// Identificador corto "tipo commit" (7 caracteres hexadecimales).
// Es decorativo y estable: el mismo texto siempre produce el mismo hash.

export function hashCorto(texto) {
  let a = 0x811c9dc5;
  let b = 0x9e3779b9;
  for (const caracter of String(texto)) {
    const k = caracter.codePointAt(0);
    a = Math.imul(a ^ k, 0x01000193);
    b = Math.imul(b ^ k, 0x5bd1e995);
    b ^= b >>> 15;
  }
  const hex = (n) => (n >>> 0).toString(16).padStart(8, '0');
  return (hex(a) + hex(b)).slice(0, 7);
}

/** Hash del premio: categoría + proyecto ganador. */
export const hashDePremio = (categoria, proyecto) =>
  hashCorto(`${categoria.id}:${categoria.nombre}:${proyecto.id}:${proyecto.nombre}`);
