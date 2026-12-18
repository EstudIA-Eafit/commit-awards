// Íconos SVG propios, de trazo, en una cuadrícula de 24×24.
// Se construyen con createElementNS: nunca se inserta SVG como texto HTML.

const SVG = 'http://www.w3.org/2000/svg';

export const ICONOS = {
  check: { nombre: 'Visto bueno', trazos: ['M12 2.5a9.5 9.5 0 1 0 0 19a9.5 9.5 0 1 0 0-19z', 'M7.5 12.5l3 3 6-6.5'] },
  paleta: {
    nombre: 'Paleta',
    trazos: [
      'M12 3a9 9 0 1 0 0 18c1.2 0 1.7-1 1.2-1.9-.6-1.1 0-2.3 1.3-2.3H17a4 4 0 0 0 4-4C21 7.3 17 3 12 3z',
      'M7.5 11h.01',
      'M10 7.2h.01',
      'M14.5 7.2h.01',
    ],
  },
  bombilla: {
    nombre: 'Bombilla',
    trazos: ['M9 18h6', 'M10 21h4', 'M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.1V16h5v-.1c0-.8.4-1.6 1.1-2.1A6 6 0 0 0 12 3z'],
  },
  escudo: { nombre: 'Escudo', trazos: ['M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z', 'M9 12l2 2 4-4'] },
  libro: { nombre: 'Libro', trazos: ['M3 5.5c3-1 6-.8 9 1.2v13.5c-3-2-6-2.2-9-1.2z', 'M21 5.5c-3-1-6-.8-9 1.2v13.5c3-2 6-2.2 9-1.2z'] },
  corazon: { nombre: 'Corazón', trazos: ['M12 20s-7-4.4-9-9a4.8 4.8 0 0 1 9-3 4.8 4.8 0 0 1 9 3c-2 4.6-9 9-9 9z'] },
  estrella: { nombre: 'Estrella', trazos: ['M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z'] },
  commit: { nombre: 'Commit', trazos: ['M2.5 12H8.5', 'M15.5 12h6', 'M12 8.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7z'] },
};

/** Claves que puede usar una categoría (deben coincidir con el CHECK de supabase.sql). */
export const ICONOS_DE_CATEGORIA = ['check', 'paleta', 'bombilla', 'escudo', 'libro', 'corazon', 'estrella'];

/** Devuelve un <svg> decorativo; si la clave no existe, usa la estrella. */
export function icono(clave, clase = 'icono') {
  const def = ICONOS[clave] || ICONOS.estrella;
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('class', clase);
  for (const d of def.trazos) {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    // Los "puntos" (h.01) se dibujan más gruesos.
    if (/h\.01$/.test(d)) path.setAttribute('stroke-width', '2.6');
    svg.append(path);
  }
  return svg;
}
