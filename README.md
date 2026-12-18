# Commit Awards · *Celebramos la mejor versión*

Sitio estático para la noche de premiación del cierre del curso de
programación. Las personas que estudian votan desde el celular por los mejores
trabajos finales en varias categorías, y quien organiza proyecta una gala con la
revelación de los ganadores.

| Página | Para qué sirve | Quién la abre |
| --- | --- | --- |
| `index.html` | Votación, pensada para celular | Estudiantes (escaneando el QR) |
| `gala.html` | Pantalla para proyectar y compartir en Zoom | Quien organiza |
| `admin.html` | Panel: proyectos, categorías, fases, resultados | Quien organiza (con su correo) |

- **Sin compilación ni dependencias instaladas:** HTML, CSS y JavaScript en
  módulos simples. Supabase y el generador de QR se cargan desde jsDelivr en
  versiones exactas y con verificación de integridad (SRI).
- **Datos:** Supabase (Postgres con RLS, inicio de sesión anónimo para votar,
  enlace mágico por correo para el panel y Realtime para cambiar de fase).
- **Privacidad:** no se pide nombre, correo ni ningún dato personal a quienes
  votan. Nadie puede leer los votos de otra persona; solo hay conteos.

```
commit-awards/
├─ index.html  gala.html  admin.html
├─ config.example.js ← plantilla; config.js se genera al publicar (no se sube)
├─ .github/         flujo de publicación que genera config.js desde los secretos
├─ supabase.sql     ← todo lo que se ejecuta en el editor SQL de Supabase
├─ css/             base.css, votar.css, gala.css, admin.css
└─ js/              cliente.js, datos.js, simulado.js, ui.js, iconos.js,
                    commit.js, confeti.js, errores.js, votar.js, gala.js, admin.js
```

---

## 1. Crear el proyecto en Supabase

1. Entra a <https://supabase.com>, crea una cuenta y luego **New project**.
   Elige un nombre (por ejemplo `commit-awards`), una contraseña para la base
   de datos (guárdala, aunque este sitio no la usa) y la región más cercana.
   Espera un par de minutos a que termine de crearse.
2. Activa los métodos de inicio de sesión en **Authentication → Sign In /
   Providers**:
   - **Anonymous sign-ins** (inicio de sesión anónimo): actívalo y guarda.
     Es lo que da a cada celular su propio usuario sin pedir datos.
   - **Email**: viene activado por defecto. Revisa que siga así. Lo usa el
     acceso al panel (contraseña o enlace mágico).
3. Abre **SQL Editor → New query**. Copia todo el contenido de
   [`supabase.sql`](supabase.sql) y, **antes de ejecutarlo**, cambia
   `TU-CORREO-AQUI` (al final del archivo) por el correo con el que vas a
   entrar al panel. Pulsa **Run**.
   - Crea las tablas `proyectos`, `categorias`, `votos`, `estado` y `admins`,
     las políticas de seguridad (RLS), las funciones de conteo, las 6
     categorías iniciales y activa Realtime en la tabla `estado`.
   - Se puede volver a ejecutar sin perder datos ni duplicar categorías.
   - Si olvidaste cambiar el correo, ejecuta solo esta línea con el tuyo:
     `insert into public.admins (correo) values (lower('tu@correo.com'));`
     (si el marcador queda sin cambiar, el archivo no inserta nada).

> Si el editor muestra una advertencia sobre "operaciones destructivas", es por
> las líneas `drop policy if exists` (solo reemplazan políticas con el mismo
> nombre). Puedes confirmar.

4. Crea tu usuario de administración con contraseña, para entrar al panel sin
   depender del correo: **Authentication → Users → Add user → Create new
   user**. Escribe el **mismo correo** que pusiste en `supabase.sql`, una
   contraseña, marca **Auto Confirm User** y pulsa **Create user**.
   - Así no se envía ningún correo, no aplica el límite de envíos por hora y
     no dependes de las Redirect URLs.
   - Si el usuario ya existe (pedir un enlace mágico lo crea sin contraseña),
     bórralo en esa lista (menú de la fila → **Delete user**) y créalo de nuevo
     con contraseña. Es seguro: tu permiso de admin depende del correo en la
     tabla `admins`, no del usuario.
   - Nadie más puede entrar al panel aunque se cree una cuenta: solo los
     correos de la tabla `admins` ven algo.

## 2. Copiar la URL y la clave pública

1. En Supabase, pulsa el botón **Connect** (arriba en el panel del proyecto) o
   ve a **Project Settings → API Keys**.
2. Copia la **Project URL** (tiene la forma `https://abcdefghijkl.supabase.co`).
3. Copia la clave **pública**. Según tu proyecto puede llamarse
   **Publishable key** (empieza por `sb_publishable_`) o, en la pestaña de
   claves heredadas, **anon public**. Cualquiera de las dos funciona. Supabase
   recomienda la *publishable* porque las claves heredadas se retirarán más
   adelante.
4. **No las pegues en el código.** Las guardarás como secretos del repositorio
   de GitHub en el paso 3, y la publicación genera `config.js` con ellas. El
   archivo `config.js` está en `.gitignore`: el repositorio solo trae la
   plantilla `config.example.js`.

**¿Qué protege el secreto y qué no?**

- El secreto evita que la clave quede escrita en el código y en el historial de
  git. Pero la clave pública (*anon* / *publishable*) **sigue siendo visible**
  en el sitio publicado: el navegador de cada estudiante la necesita para
  hablar con Supabase, y cualquiera puede verla con las herramientas del
  navegador. No es un problema: está hecha para eso.
- Lo que alguien puede hacer con ella lo deciden las políticas RLS de
  `supabase.sql`: leer proyectos, categorías y la fase, y guardar *sus propios*
  votos mientras la votación esté abierta. Nada más.
- La clave **`service_role`** (o una **Secret key**, `sb_secret_...`) se salta
  todas las políticas RLS: con ella se podría leer quién votó qué, cambiar
  votos o borrar la base de datos. **Nunca** va en el sitio, en `config.js`, en
  GitHub ni en los secretos de este repositorio. La publicación falla a
  propósito y el sitio se niega a arrancar si detectan una. Si alguna vez la
  expones por error, cámbiala de inmediato en **Project Settings → API Keys**.

## 3. Publicar en GitHub Pages (con GitHub Actions)

1. En GitHub, crea un repositorio **público** llamado `commit-awards` (sin
   README, porque ya existe uno aquí).
2. Guarda los dos valores como secretos: en el repositorio, ve a **Settings →
   Secrets and variables → Actions → New repository secret** y crea:

   | Name | Secret |
   | --- | --- |
   | `SUPABASE_URL` | la Project URL, por ejemplo `https://abcdefghijkl.supabase.co` |
   | `SUPABASE_ANON_KEY` | la clave pública (`sb_publishable_...` o *anon public*) |

3. Activa Pages con Actions: **Settings → Pages → Build and deployment →
   Source → GitHub Actions**.
4. Súbelo desde esta carpeta (cambia `<usuario>` por tu usuario de GitHub):

   ```bash
   git remote add origin https://github.com/<usuario>/commit-awards.git
   git push -u origin main
   ```

5. Cada vez que subes cambios a `main`, el flujo
   [`.github/workflows/publicar.yml`](.github/workflows/publicar.yml) copia solo
   los archivos del sitio, genera `config.js` con los secretos y publica. Sigue
   su avance en la pestaña **Actions**. Si creaste los secretos después del
   primer `push`, vuelve a publicar desde **Actions → Publicar en GitHub Pages
   → Run workflow**. Si falta un secreto, o si pusiste por error una clave
   secreta, el flujo falla con un mensaje que lo explica.
6. Al terminar, el sitio queda en `https://<usuario>.github.io/commit-awards/`:
   - Votación: `https://<usuario>.github.io/commit-awards/`
   - Gala: `https://<usuario>.github.io/commit-awards/gala.html`
   - Panel: `https://<usuario>.github.io/commit-awards/admin.html`

Todas las rutas del sitio son relativas, así que funciona dentro de la
subcarpeta `/commit-awards/` sin cambiar nada.

**Probar en tu computador contra Supabase real (opcional):** copia
`config.example.js` como `config.js`, completa los dos valores y sirve la
carpeta con `python -m http.server 8000`. Git ignora `config.js`, así que no
se sube.

## 4. Configurar las URL de redirección (solo si usas el enlace mágico)

Si entras al panel con contraseña (paso 1.4), este paso es opcional.

En Supabase, abre **Authentication → URL Configuration**:

1. **Site URL**: `https://<usuario>.github.io/commit-awards/`
2. **Redirect URLs** → **Add URL**:
   `https://<usuario>.github.io/commit-awards/admin.html`
3. Guarda.

El panel pide a Supabase que el enlace del correo regrese exactamente a
`admin.html`. Si esa dirección no está en **Redirect URLs**, Supabase te manda a
la *Site URL* y el panel no abre la sesión. Revisa que coincida letra por
letra: `https`, tu usuario y la barra después de `commit-awards`. Si quieres
probar el panel real desde tu computador, agrega también
`http://localhost:8000/admin.html`.

Tienes que saber esto del correo:

- El enlace caduca en 1 hora y solo se puede pedir uno cada 60 segundos.
- El servidor de correo incluido en Supabase envía muy pocos correos por hora.
  **Inicia sesión en el panel con tiempo antes de la gala**: la sesión queda
  guardada en ese navegador.
- Ábrelo en el mismo navegador y computador donde manejarás el panel y la gala.
- Si el correo no llega, revisa la carpeta de spam.

## 5. Ensayo previo (con dos dispositivos)

Hazlo con tu computador (panel y gala) y un celular (votación).

1. En el computador abre `admin.html`, entra con tu correo y contraseña y
   comprueba que aparece el panel. Carga 2 o 3 proyectos de prueba en
   **Proyectos**.
2. En otra pestaña del mismo navegador abre **Abrir la gala ↗**. Debes ver el
   QR, la dirección escrita y el contador en 0.
3. Escanea el QR con el celular. Elige un proyecto en "¿Cuál es tu proyecto?"
   y verás "La votación abre pronto".
4. En el panel pulsa **2 · Abrir votación** y confirma. El celular debe
   cambiar solo, en pocos segundos, a la primera categoría. Comprueba que tu
   proyecto no aparece entre las opciones.
5. Vota las categorías. Cada voto debe mostrar **✓ Voto guardado** y el
   contador de la gala debe subir. Prueba **Revisar mis votos**, cambia uno y
   termina con **Listo**.
6. Pulsa **3 · Cerrar votación**. El celular debe decir "La votación cerró,
   mira la pantalla principal".
7. Pulsa **4 · Empezar revelación**. En la gala, avanza con **→**: categoría,
   nominados, sobre (ábrelo con → o con el botón) y ganador. Revisa también la
   sección **Resultados** del panel.
8. Al terminar, pulsa **Reiniciar votos**, confirma dos veces (escribiendo
   `REINICIAR`) y borra los proyectos de prueba. La gala vuelve a la portada
   y todo queda en "Preparando".

**Prueba sin Supabase (modo simulado, solo en local).** Para ver el sitio sin
proyecto real, sirve la carpeta en tu computador y agrega `?demo=1`:

```bash
python -m http.server 8000
# http://localhost:8000/admin.html?demo=1  (cualquier correo entra; uno con "noadmin" no)
# http://localhost:8000/gala.html?demo=1
# http://localhost:8000/?demo=1            (cada pestaña es un votante distinto)
# http://localhost:8000/?demo=1&fallos=1   (1 de cada 3 votos falla a propósito)
```

Los datos de prueba viven en el navegador y las pestañas se sincronizan entre
sí. En el panel simulado hay botones para **Simular 12 votantes** y
**Restablecer datos de prueba**. Fuera de `localhost`, por ejemplo en GitHub
Pages, `?demo` se ignora.

## 6. Guion para el día de la gala

**Antes de empezar (30 minutos antes)**

1. En el computador que comparte pantalla, abre `admin.html` y comprueba que la
   sesión sigue iniciada. Si no, entra con tu correo y contraseña.
2. Carga o revisa los proyectos (nombre, autores y enlace) y el orden de las
   categorías. Si quedaron votos del ensayo, usa **Reiniciar votos**.
3. Con **Abrir la gala ↗** abre la gala en otra ventana, ponla en pantalla
   completa con **F** y compártela en Zoom (comparte esa ventana, no el panel).

**Durante la gala**

1. **Preparando:** la gala muestra el QR y la dirección. Pide que la escaneen y
   que elijan su proyecto (o "No expuse hoy").
2. **2 · Abrir votación** cuando todas las personas estén listas. Vigila el
   contador de votos y votantes en la gala o en el panel.
3. **3 · Cerrar votación** cuando el número de votantes se estabilice. Avisa
   un minuto antes.
4. **4 · Empezar revelación.** Vuelve a la ventana de la gala y avanza con
   **→** (o **PageDown** si usas un presentador). **←** retrocede. Cada
   categoría avanza así: presentación, nominados (en orden aleatorio), sobre y
   ganador con confeti y conteo. Los empates se muestran como ganadores
   compartidos.
5. Al final aparece el **Cuadro de honor**, con todos los ganadores como una
   historia de commits.

**Si algo falla**

| Síntoma | Qué hacer |
| --- | --- |
| Un celular dice "No se guardó tu voto" | Que revise su conexión y vuelva a tocar la opción. Solo cuenta lo que muestra "✓ Voto guardado". |
| Un celular no cambia de fase | Espera unos 15 segundos (revisa solo) o pide que recargue la página. Sus votos se conservan. |
| La gala se recargó o se cerró | Ábrela de nuevo. Retoma el paso en que iba (o la categoría guardada si se abrió en el navegador del panel). |
| La gala muestra "Reconectando…" | Revisa el internet del computador. El contador vuelve solo. |
| No puedes entrar al panel | Entra con correo y contraseña (paso 1.4). Si dice "Correo o contraseña incorrectos", cambia la contraseña desde **Authentication → Users**. |
| El enlace mágico no llega o caducó | Espera 60 segundos y pide otro. Revisa el spam y las **Redirect URLs** del paso 4. |
| "Sin acceso" en el panel | El correo no está en `admins`: agrégalo con la línea del paso 1. |
| "El inicio de sesión anónimo no está activado" | Activa **Anonymous sign-ins** (paso 1). |
| Muchas personas en la misma red no pueden entrar | Supabase limita los inicios de sesión anónimos por IP (30 por hora). Súbelo en **Authentication → Rate Limits**. |
| Hay más votantes que personas | Alguien votó desde dos dispositivos. Revisa con calma; los resultados del panel muestran los conteos por categoría. |

## Seguridad, en breve

- RLS activa en todas las tablas. Proyectos, categorías y fase: todos leen y
  solo los admins escriben.
- Votos: cada dispositivo solo puede crear y cambiar los suyos, y solo con la
  votación **abierta** (un voto por categoría). Nadie lee votos ajenos, ni
  siquiera los admins: solo ven conteos.
- `avance_votacion()` solo devuelve totales. `resultados()` solo responde con
  la votación cerrada o revelando, o a un admin. Ten en cuenta que, desde que
  cierras la votación, cualquiera con la URL del sitio podría consultar los
  conteos.
- "Nadie vota por sí mismo" se controla en la página, porque el servidor no
  sabe quién es quién: no se piden datos personales.
- Todo dato de la base se muestra como texto (`textContent`), nunca como HTML.
