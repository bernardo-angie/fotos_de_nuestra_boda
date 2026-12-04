/* ============================================================
   Álbum de la boda — Bernardo & Angie
   Configuración: solo cambia estas líneas
   ============================================================ */
const URL_SCRIPT = 'https://script.google.com/macros/s/AKfycbzFt6a4yZwvb_yH742z6NxZcSdGbr5pQfmKTjACW6KC4nS5Demh_jlP2kokhygOdmh4/exec'; // termina en /exec
const LADO_MAX   = 3000;  // píxeles del lado más largo (2000 = más liviana, 3000 = más calidad)
const CALIDAD    = 0.82;  // calidad JPEG de 0 a 1
const POR_PAGINA = 24;    // fotos que se cargan cada vez en la galería
const REINTENTOS = 2;     // veces que se reintenta una subida fallida

/* ---------- Elementos ---------- */
const $ = (id) => document.getElementById(id);
const inputArchivos = $('archivos');
const btnElegir     = $('btn-elegir');
const inputAutor    = $('autor');
const listaSubidas  = $('lista-subidas');
const galeria       = $('galeria');
const contador      = $('contador');
const mensajeGal    = $('mensaje-galeria');
const btnMas        = $('btn-mas');
const btnActualizar = $('btn-actualizar');
const visor         = $('visor');
const visorImg      = $('visor-img');
const visorDescarga = $('visor-descarga');

let offset = 0;
let total = 0;
let subiendo = false;

const configurado = () => !URL_SCRIPT.includes('PEGA_AQUI');

/* ============================================================
   SUBIR FOTOS
   ============================================================ */
btnElegir.addEventListener('click', () => {
  if (!configurado()) {
    alert('Falta pegar la URL del script en app.js (variable URL_SCRIPT).');
    return;
  }
  inputArchivos.click();
});

inputArchivos.addEventListener('change', async () => {
  const archivos = Array.from(inputArchivos.files || []);
  inputArchivos.value = '';
  if (archivos.length) await subirVarias(archivos);
});

async function subirVarias(archivos) {
  subiendo = true;
  btnElegir.disabled = true;
  const autor = inputAutor.value.trim().slice(0, 40);

  let subidas = 0;
  for (const archivo of archivos) {
    const fila = crearFila(archivo.name);
    try {
      await subirConReintentos(archivo, autor, (t) => fila.estado(t, 'cargando'));
      fila.estado('Lista ✓', 'ok');
      subidas++;
    } catch (err) {
      console.error(err);
      fila.estado('No se pudo subir', 'error');
    }
  }

  subiendo = false;
  btnElegir.disabled = false;
  if (subidas > 0) cargarGaleria(true);
}

function crearFila(nombre) {
  const li = document.createElement('li');
  const n = document.createElement('span');
  const e = document.createElement('span');
  n.className = 'nombre-archivo';
  n.textContent = nombre || 'foto';
  e.className = 'estado cargando';
  e.textContent = 'En cola…';
  li.append(n, e);
  listaSubidas.prepend(li);
  return {
    estado(texto, clase) {
      e.textContent = texto;
      e.className = 'estado ' + clase;
    },
  };
}

async function subirConReintentos(archivo, autor, avisar) {
  avisar('Reduciendo…');
  const blob = await comprimir(archivo);
  const datos = await aBase64(blob);

  let ultimoError;
  for (let intento = 0; intento <= REINTENTOS; intento++) {
    try {
      avisar(intento === 0 ? 'Subiendo…' : 'Reintentando…');
      const resp = await fetch(URL_SCRIPT, {
        method: 'POST',
        // Sin cabeceras personalizadas: así el navegador no hace preflight (CORS) con Apps Script
        body: JSON.stringify({ autor, datos }),
      });
      const json = await resp.json();
      if (!json.ok) throw new Error(json.error || 'Error del servidor');
      return;
    } catch (err) {
      ultimoError = err;
      await pausa(1500 * (intento + 1));
    }
  }
  throw ultimoError;
}

/* Reduce la foto en el navegador antes de subirla */
async function comprimir(archivo) {
  const img = await cargarImagen(archivo);
  const ancho = img.naturalWidth;
  const alto = img.naturalHeight;
  const escala = Math.min(1, LADO_MAX / Math.max(ancho, alto));

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(ancho * escala);
  canvas.height = Math.round(alto * escala);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; // por si la imagen trae transparencia
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('No se pudo reducir la foto'))),
      'image/jpeg',
      CALIDAD
    );
  });
}

function cargarImagen(archivo) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la foto')); };
    img.src = url;
  });
}

function aBase64(blob) {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => resolve(String(lector.result).split(',')[1]);
    lector.onerror = () => reject(new Error('No se pudo preparar la foto'));
    lector.readAsDataURL(blob);
  });
}

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

window.addEventListener('beforeunload', (e) => {
  if (subiendo) { e.preventDefault(); e.returnValue = ''; }
});

/* ============================================================
   GALERÍA
   ============================================================ */
const urlMiniatura = (id) => `https://drive.google.com/thumbnail?id=${id}&sz=w400`;
const urlGrande    = (id) => `https://drive.google.com/thumbnail?id=${id}&sz=w1600`;
const urlDescarga  = (id) => `https://drive.google.com/uc?export=download&id=${id}`;
const idValido     = (id) => /^[A-Za-z0-9_-]+$/.test(id);

async function cargarGaleria(reiniciar = false) {
  if (!configurado()) {
    mensajeGal.textContent = 'Falta conectar el álbum (URL_SCRIPT en app.js).';
    return;
  }
  if (reiniciar) {
    offset = 0;
    galeria.innerHTML = '';
  }

  btnMas.hidden = true;
  mensajeGal.textContent = 'Cargando fotos…';

  try {
    const url = `${URL_SCRIPT}?offset=${offset}&limite=${POR_PAGINA}&t=${Date.now()}`;
    const resp = await fetch(url);
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error || 'Error del servidor');

    total = json.total;
    json.files.filter((f) => idValido(f.id)).forEach((f) => galeria.appendChild(crearMiniatura(f.id)));
    offset += json.files.length;

    contador.textContent = total === 1 ? '1 foto' : `${total} fotos`;
    mensajeGal.textContent = total === 0 ? 'Todavía no hay fotos. ¡Sé el primero en subir una!' : '';
    btnMas.hidden = offset >= total;
  } catch (err) {
    console.error(err);
    mensajeGal.textContent = 'No se pudieron cargar las fotos. Revisa tu conexión y toca Actualizar.';
  }
}

function crearMiniatura(id) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'miniatura';
  b.setAttribute('aria-label', 'Abrir foto');

  const img = document.createElement('img');
  img.loading = 'lazy';
  img.alt = 'Foto de la boda';
  img.src = urlMiniatura(id);
  // La miniatura de una foto recién subida puede tardar unos segundos: se reintenta una vez
  img.addEventListener('error', () => {
    if (img.dataset.reintento) return;
    img.dataset.reintento = '1';
    setTimeout(() => { img.src = urlMiniatura(id) + '&r=' + Date.now(); }, 2500);
  });

  b.appendChild(img);
  b.addEventListener('click', () => abrirVisor(id));
  return b;
}

btnMas.addEventListener('click', () => cargarGaleria(false));
btnActualizar.addEventListener('click', () => cargarGaleria(true));

/* ============================================================
   VISOR
   ============================================================ */
function abrirVisor(id) {
  visorImg.src = urlGrande(id);
  visorDescarga.href = urlDescarga(id);
  visor.hidden = false;
  document.body.style.overflow = 'hidden';
}

function cerrarVisor() {
  visor.hidden = true;
  visorImg.src = '';
  document.body.style.overflow = '';
}

$('visor-cerrar').addEventListener('click', cerrarVisor);
visor.addEventListener('click', (e) => { if (e.target === visor) cerrarVisor(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !visor.hidden) cerrarVisor(); });

/* ---------- Inicio ---------- */
cargarGaleria(true);
