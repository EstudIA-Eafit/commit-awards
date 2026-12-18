// Utilidades de interfaz. Todo texto se inserta como texto (textContent /
// nodos de texto), nunca como HTML.

/**
 * Crea un elemento. props admite: texto, clase, on<Evento> (función) y
 * cualquier atributo. Los hijos pueden ser nodos o textos.
 */
export function el(etiqueta, props = {}, ...hijos) {
  const nodo = document.createElement(etiqueta);
  for (const [clave, valor] of Object.entries(props)) {
    if (valor === undefined || valor === null || valor === false) continue;
    if (clave === 'texto') nodo.textContent = String(valor);
    else if (clave === 'clase') nodo.className = valor;
    else if (clave.startsWith('on') && typeof valor === 'function') {
      nodo.addEventListener(clave.slice(2).toLowerCase(), valor);
    } else if (valor === true) nodo.setAttribute(clave, '');
    else nodo.setAttribute(clave, String(valor));
  }
  agregar(nodo, hijos);
  return nodo;
}

function agregar(nodo, hijos) {
  for (const h of hijos.flat(Infinity)) {
    if (h === null || h === undefined || h === false) continue;
    nodo.append(h instanceof Node ? h : document.createTextNode(String(h)));
  }
}

/** Reemplaza el contenido de un nodo por los hijos dados. */
export function vaciar(nodo, ...hijos) {
  nodo.replaceChildren();
  agregar(nodo, hijos);
  return nodo;
}

/** Solo acepta enlaces http(s); cualquier otra cosa devuelve null. */
export function urlSegura(valor) {
  if (!valor) return null;
  try {
    const u = new URL(String(valor));
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
}

export const prefiereMenosMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Avisos breves (toasts) ----------
export function avisar(texto, tipo = 'info', ms = 5000) {
  let zona = document.getElementById('avisos');
  if (!zona) {
    zona = el('div', { id: 'avisos', clase: 'avisos', 'aria-live': 'polite' });
    document.body.append(zona);
  }
  const aviso = el('div', { clase: `aviso aviso-${tipo}`, role: tipo === 'error' ? 'alert' : 'status' }, texto);
  zona.append(aviso);
  setTimeout(() => aviso.remove(), ms);
}

// ---------- Confirmación propia (sin confirm()) ----------
let contadorDialogos = 0;

/**
 * Muestra un diálogo modal y resuelve true si la persona confirma.
 * Con `palabra`, exige escribirla para habilitar la confirmación.
 */
export function confirmar({ titulo, mensaje, aceptar = 'Confirmar', cancelar = 'Cancelar', peligro = false, palabra = null }) {
  return new Promise((resolver) => {
    const n = ++contadorDialogos;
    const idTitulo = `dlg-titulo-${n}`;
    const idEntrada = `dlg-entrada-${n}`;
    const entrada = palabra
      ? el('input', { id: idEntrada, type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' })
      : null;
    const error = el('p', { clase: 'dialogo-error', role: 'alert' });
    const btnNo = el('button', { type: 'button', clase: 'btn btn-sec' }, cancelar);
    const btnSi = el('button', { type: 'submit', clase: peligro ? 'btn btn-peligro' : 'btn' }, aceptar);
    const form = el(
      'form',
      { method: 'dialog' },
      el('h2', { id: idTitulo }, titulo),
      el('p', {}, mensaje),
      palabra ? el('label', { for: idEntrada }, `Escribe ${palabra} para confirmar`) : null,
      entrada,
      error,
      el('div', { clase: 'dialogo-botones' }, btnNo, btnSi),
    );
    const dialogo = el('dialog', { clase: 'dialogo', 'aria-labelledby': idTitulo }, form);
    let confirmado = false;

    form.addEventListener('submit', (e) => {
      if (palabra && entrada.value.trim().toUpperCase() !== palabra) {
        e.preventDefault();
        error.textContent = `Escribe exactamente ${palabra}.`;
        entrada.focus();
        return;
      }
      confirmado = true;
    });
    btnNo.addEventListener('click', () => dialogo.close());
    dialogo.addEventListener('close', () => {
      dialogo.remove();
      resolver(confirmado);
    });

    document.body.append(dialogo);
    dialogo.showModal();
    (entrada || btnNo).focus();
  });
}

/** Deshabilita un botón mientras corre una tarea asíncrona. */
export async function conBotonOcupado(boton, tarea, textoOcupado = 'Un momento…') {
  const original = boton.textContent;
  boton.disabled = true;
  boton.setAttribute('aria-busy', 'true');
  if (textoOcupado) boton.textContent = textoOcupado;
  try {
    return await tarea();
  } finally {
    boton.disabled = false;
    boton.removeAttribute('aria-busy');
    if (textoOcupado) boton.textContent = original;
  }
}
