/**
 * Álbum de la boda — Bernardo & Angie
 * Google Apps Script: recibe las fotos y las guarda en una carpeta de Drive,
 * y devuelve la lista de fotos para la galería.
 *
 * Cómo se usa: ver LEEME.md
 */

// ID de la carpeta de Drive donde se guardan las fotos
// (es lo que aparece al final de la URL de la carpeta: drive.google.com/drive/folders/ESTE_ID)
const FOLDER_ID = 'PEGA_AQUI_EL_ID_DE_LA_CARPETA';

// Tamaño máximo aceptado por foto (en caracteres base64, ~ 14 MB de texto = ~10 MB de foto)
const MAX_BASE64 = 14 * 1024 * 1024;

/** Recibe una foto: { autor, datos } con datos en base64 (JPEG) */
function doPost(e) {
  try {
    const cuerpo = JSON.parse(e.postData.contents);
    const datos = String(cuerpo.datos || '');

    if (!datos) throw new Error('No llegó ninguna foto');
    if (datos.length > MAX_BASE64) throw new Error('La foto es demasiado grande');

    const autor = limpiar(cuerpo.autor) || 'invitado';
    const marca = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyyMMdd_HHmmss');
    const nombre = marca + '_' + autor + '_' + Math.floor(Math.random() * 1000) + '.jpg';

    const bytes = Utilities.base64Decode(datos);
    const blob = Utilities.newBlob(bytes, 'image/jpeg', nombre);

    const carpeta = DriveApp.getFolderById(FOLDER_ID);
    const archivo = carpeta.createFile(blob);

    // Para que la galería pueda mostrar la foto sin pedir inicio de sesión
    try {
      archivo.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (errCompartir) {
      // Si la carpeta ya es pública, los archivos la heredan y esto no hace falta
    }

    return respuesta({ ok: true, id: archivo.getId() });
  } catch (err) {
    return respuesta({ ok: false, error: String(err.message || err) });
  }
}

/** Devuelve la lista de fotos (las más nuevas primero): ?offset=0&limite=24 */
function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    const offset = Math.max(0, parseInt(p.offset, 10) || 0);
    const limite = Math.min(60, Math.max(1, parseInt(p.limite, 10) || 24));

    const archivos = DriveApp.getFolderById(FOLDER_ID).getFiles();
    const todos = [];
    while (archivos.hasNext()) {
      const f = archivos.next();
      if (String(f.getMimeType()).indexOf('image/') === 0) {
        todos.push({ id: f.getId(), t: f.getDateCreated().getTime() });
      }
    }
    todos.sort(function (a, b) { return b.t - a.t; });

    return respuesta({
      ok: true,
      total: todos.length,
      files: todos.slice(offset, offset + limite),
    });
  } catch (err) {
    return respuesta({ ok: false, error: String(err.message || err) });
  }
}

/** Deja el nombre del invitado seguro para usarlo en el nombre del archivo */
function limpiar(texto) {
  return String(texto || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '') // quita tildes
    .replace(/[^A-Za-z0-9 _-]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 30);
}

function respuesta(objeto) {
  return ContentService
    .createTextOutput(JSON.stringify(objeto))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Ejecuta esta función UNA VEZ desde el editor (botón "Ejecutar")
 * para darle permiso al script de usar tu Drive.
 */
function autorizar() {
  const carpeta = DriveApp.getFolderById(FOLDER_ID);
  Logger.log('Carpeta lista: ' + carpeta.getName());
}
