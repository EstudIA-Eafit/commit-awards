// Confeti en <canvas>. No hace nada si la persona prefiere menos movimiento.

import { prefiereMenosMovimiento } from './ui.js';

const COLORES = ['#f2c14e', '#5ee6b0', '#ff9ec4', '#8ec5ff', '#f4f1ea', '#c9a2ff'];

export function lanzarConfeti({ cantidad = 160, duracion = 3800, origen = 'arriba' } = {}) {
  if (prefiereMenosMovimiento()) return;

  const lienzo = document.createElement('canvas');
  lienzo.className = 'confeti';
  lienzo.setAttribute('aria-hidden', 'true');
  document.body.append(lienzo);
  const ctx = lienzo.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let ancho = 0;
  let alto = 0;
  const ajustar = () => {
    ancho = window.innerWidth;
    alto = window.innerHeight;
    lienzo.width = ancho * dpr;
    lienzo.height = alto * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  ajustar();
  window.addEventListener('resize', ajustar);

  const piezas = Array.from({ length: cantidad }, () => {
    const desdeAbajo = origen === 'centro';
    return {
      x: desdeAbajo ? ancho / 2 + (Math.random() - 0.5) * 80 : Math.random() * ancho,
      y: desdeAbajo ? alto * 0.6 : -20 - Math.random() * alto * 0.4,
      vx: desdeAbajo ? (Math.random() - 0.5) * 12 : (Math.random() - 0.5) * 2,
      vy: desdeAbajo ? -8 - Math.random() * 8 : 2 + Math.random() * 3,
      giro: Math.random() * Math.PI,
      vGiro: (Math.random() - 0.5) * 0.3,
      tam: 6 + Math.random() * 7,
      color: COLORES[Math.floor(Math.random() * COLORES.length)],
    };
  });

  const inicio = performance.now();
  function cuadro(ahora) {
    const t = ahora - inicio;
    ctx.clearRect(0, 0, ancho, alto);
    ctx.globalAlpha = t > duracion - 800 ? Math.max(0, (duracion - t) / 800) : 1;
    for (const p of piezas) {
      p.vy += 0.12;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.giro += p.vGiro;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.giro);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.tam / 2, -p.tam / 4, p.tam, p.tam / 2);
      ctx.restore();
    }
    if (t < duracion) requestAnimationFrame(cuadro);
    else {
      window.removeEventListener('resize', ajustar);
      lienzo.remove();
    }
  }
  requestAnimationFrame(cuadro);
}
