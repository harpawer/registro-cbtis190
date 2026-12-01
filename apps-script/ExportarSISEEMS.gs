/**
 * Exporta los nuevos ingresos INSCRITO del periodo al layout de SISEEMS (hoja "TODOS", 22 columnas)
 * y deja un .xlsx en Drive listo para subir.
 *
 * Fuente: INSCRIPCIONES_PERIODO (TIPO = NUEVO_INGRESO, ESTATUS = INSCRITO, PERIODO = PERIODO_NUEVO_INGRESO)
 *         + ALUMNOS_EXPEDIENTE (por CURP) + CAT_CARRERAS.CLAVE_SISEEMS para las tres opciones.
 * Los registros con datos obligatorios faltantes no se exportan: quedan en la pestaña REVISION_SISEEMS.
 *
 * CONFIG_GENERAL (opcionales): CCT (por defecto 30DCT0002Z), SISEEMS_CARPETA_ID (carpeta de Drive del .xlsx).
 */

const SIS_HOJA_REVISION = 'REVISION_SISEEMS';
const SIS_ENCABEZADOS = [
  '', 'NOMBRE', 'APATERNO', 'AMATERNO', 'FECHA_NACIMIENTO', 'CURP', 'ECIVIL',
  'CLAVE_ESTADO_NAC', 'CLAVE_MUNICIPIO_NAC', 'CLAVE_ESTADO_VIVE', 'CLAVE_MUNICIPIO_VIVE', 'CLAVE_LOCALIDAD_VIVE',
  'COLONIA_VIVE', 'CALLE_VIVE', 'CP_VIVE', 'TEL_CASA', 'CELULAR', 'CORREO',
  '1RA OPCION', '2DA OPCION', '3RA OPCION', 'NUMERO SEGURIDAD SOCIAL (NSS)'
];
const SIS_OBLIGATORIOS = [
  'NOMBRE', 'APATERNO', 'FECHA_NACIMIENTO', 'CURP', 'ECIVIL', 'CLAVE_ESTADO_NAC', 'CLAVE_MUNICIPIO_NAC',
  'CLAVE_ESTADO_VIVE', 'CLAVE_MUNICIPIO_VIVE', 'CLAVE_LOCALIDAD_VIVE', 'CP_VIVE', '1RA OPCION'
];
// Columnas que van como texto (conservan ceros); el resto como número o fecha, igual que la plantilla.
const SIS_TEXTO = ['', 'NOMBRE', 'APATERNO', 'AMATERNO', 'CURP', 'CLAVE_LOCALIDAD_VIVE', 'COLONIA_VIVE', 'CALLE_VIVE',
  'CORREO', '1RA OPCION', '2DA OPCION', '3RA OPCION', 'NUMERO SEGURIDAD SOCIAL (NSS)'];

// Código numérico de estado civil en SISEEMS. Solo SOLTERO = 1 se vio en la plantilla.
// Los demás se agregan cuando Control Escolar confirme el catálogo; mientras, esos registros quedan en revisión.
const SIS_ESTADO_CIVIL = { SOLTERO: 1 };

function exportarNuevoIngresoSISEEMS() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const cfg = leerConfigGeneral_();
  const periodo = String(cfg.PERIODO_NUEVO_INGRESO || '').trim();
  const cct = String(cfg.CCT || '30DCT0002Z').trim().toUpperCase();

  const inscritos = sis_filas_(ss.getSheetByName(HOJAS_SISTEMA.INSCRIPCIONES)).filter(r =>
    String(r.TIPO || '').trim().toUpperCase() === 'NUEVO_INGRESO' &&
    String(r.ESTATUS || '').trim().toUpperCase() === 'INSCRITO' &&
    String(r.PERIODO || '').trim() === periodo);
  if (!inscritos.length) {
    mp_avisar_('No hay nuevos ingresos con ESTATUS = INSCRITO en el periodo ' + periodo + '. No se generó archivo.');
    return;
  }

  const alumnos = {};
  sis_filas_(ss.getSheetByName(HOJAS_SISTEMA.ALUMNOS)).forEach(a => {
    const c = String(a.CURP || '').trim().toUpperCase();
    if (c) alumnos[c] = a;
  });
  const claves = {};
  sis_filas_(ss.getSheetByName(HOJAS_SISTEMA.CARRERAS)).forEach(c => {
    claves[mp_norm_(c.NOMBRE_CARRERA)] = String(c.CLAVE_SISEEMS || '').trim();
  });
  const claveCarrera = nombre => nombre ? (claves[mp_norm_(nombre)] || '') : '';

  const filas = [];
  const revision = [];
  const vistos = {};
  inscritos.forEach(ins => {
    const curp = String(ins.CURP || '').trim().toUpperCase();
    if (vistos[curp]) return;
    vistos[curp] = true;
    const a = alumnos[curp];
    if (!a) { revision.push([curp, ins.NOMBRE_COMPLETO_OFICIAL || '', 'No está en ALUMNOS_EXPEDIENTE']); return; }

    const dc = datosDeCurp_(curp) || {};
    const fecha = a.FECHA_NACIMIENTO instanceof Date ? a.FECHA_NACIMIENTO : (dc.fecha || '');
    const op1 = a.OPCION_CARRERA_1 || a.CARRERA_ASIGNADA;
    const v = {
      '': cct,
      'NOMBRE': sis_txt_(a.NOMBRE_S),
      'APATERNO': sis_txt_(a.APELLIDO_PATERNO),
      'AMATERNO': sis_txt_(a.APELLIDO_MATERNO),
      'FECHA_NACIMIENTO': fecha,
      'CURP': curp,
      'ECIVIL': SIS_ESTADO_CIVIL[String(a.ESTADO_CIVIL || '').trim().toUpperCase()] || '',
      'CLAVE_ESTADO_NAC': sis_num_(a.CLAVE_ESTADO_NAC || dc.claveEstado),
      'CLAVE_MUNICIPIO_NAC': sis_num_(a.CLAVE_MUNICIPIO_NAC),
      'CLAVE_ESTADO_VIVE': sis_num_(a.CLAVE_ESTADO_VIVE),
      'CLAVE_MUNICIPIO_VIVE': sis_num_(a.CLAVE_MUNICIPIO_VIVE),
      'CLAVE_LOCALIDAD_VIVE': sis_localidad_(a.CLAVE_LOCALIDAD_VIVE),
      'COLONIA_VIVE': sis_txt_(a.COLONIA_FRACC_ALUMNO),
      'CALLE_VIVE': sis_txt_(a.CALLE_NUMERO_ALUMNO),
      'CP_VIVE': sis_num_(a.CP_ALUMNO),
      'TEL_CASA': sis_num_(a.TEL_CASA_10D),
      'CELULAR': sis_num_(a.TEL_ALUMNO_10D),
      'CORREO': String(a.CORREO_ALUMNO || '').trim().toLowerCase(),
      '1RA OPCION': claveCarrera(op1),
      '2DA OPCION': claveCarrera(a.OPCION_CARRERA_2),
      '3RA OPCION': claveCarrera(a.OPCION_CARRERA_3),
      'NUMERO SEGURIDAD SOCIAL (NSS)': String(a.NSS || '').replace(/\D/g, '')
    };

    let faltan = SIS_OBLIGATORIOS.filter(k => v[k] === '' || v[k] == null);
    if (op1 && !v['1RA OPCION']) faltan = faltan.filter(k => k !== '1RA OPCION').concat(['CLAVE_SISEEMS de ' + String(op1).toUpperCase() + ' en CAT_CARRERAS']);
    if (faltan.length) {
      revision.push([curp, a.NOMBRE_COMPLETO_OFICIAL || ins.NOMBRE_COMPLETO_OFICIAL || '', 'Faltan: ' + faltan.join(', ')]);
      return;
    }
    filas.push(SIS_ENCABEZADOS.map(h => v[h]));
  });

  sis_escribirRevision_(ss, revision);
  if (!filas.length) {
    mp_avisar_('Ningún registro está completo. Revisa la pestaña ' + SIS_HOJA_REVISION + ' (' + revision.length + ' pendientes).');
    return;
  }

  const nombre = cct + '_NUEVO_INGRESO_' + periodo + '_' +
    Utilities.formatDate(new Date(), 'America/Mexico_City', 'yyyyMMdd_HHmm');
  const url = sis_crearXlsx_(nombre, filas, String(cfg.SISEEMS_CARPETA_ID || '').trim());
  mp_avisar_('Archivo para SISEEMS generado: ' + filas.length + ' alumnos.\n' + url +
    (revision.length ? '\n\n' + revision.length + ' registro(s) no se incluyeron: revisa la pestaña ' + SIS_HOJA_REVISION + '.' : ''));
}

/** Crea una hoja temporal con el layout, la exporta a .xlsx en Drive y borra la temporal. Regresa la URL del .xlsx. */
function sis_crearXlsx_(nombre, filas, carpetaId) {
  const temp = SpreadsheetApp.create('TEMP_' + nombre);
  try {
    const hoja = temp.getSheets()[0].setName('TODOS');
    const n = filas.length + 1;
    SIS_ENCABEZADOS.forEach((h, j) => {
      if (SIS_TEXTO.indexOf(h) >= 0) hoja.getRange(1, j + 1, n, 1).setNumberFormat('@');
    });
    hoja.getRange(2, SIS_ENCABEZADOS.indexOf('FECHA_NACIMIENTO') + 1, filas.length, 1).setNumberFormat('dd/mm/yyyy');
    hoja.getRange(1, 1, n, SIS_ENCABEZADOS.length).setValues([SIS_ENCABEZADOS].concat(filas));
    SpreadsheetApp.flush();

    const resp = UrlFetchApp.fetch(
      'https://docs.google.com/spreadsheets/d/' + temp.getId() + '/export?format=xlsx',
      { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } });
    const blob = resp.getBlob().setName(nombre + '.xlsx');
    const carpeta = carpetaId ? DriveApp.getFolderById(carpetaId) : DriveApp.getRootFolder();
    return carpeta.createFile(blob).getUrl();
  } finally {
    DriveApp.getFileById(temp.getId()).setTrashed(true);
  }
}

function sis_escribirRevision_(ss, revision) {
  const hoja = ss.getSheetByName(SIS_HOJA_REVISION) || ss.insertSheet(SIS_HOJA_REVISION);
  hoja.clearContents();
  const enc = [['CURP', 'NOMBRE', 'QUÉ FALTA', 'FECHA_REVISION']];
  hoja.getRange(1, 1, 1, 4).setValues(enc).setFontWeight('bold');
  hoja.setFrozenRows(1);
  if (revision.length) {
    const ahora = new Date();
    hoja.getRange(2, 1, revision.length, 4).setValues(revision.map(r => r.concat([ahora])));
  }
}

function sis_filas_(hoja) {
  if (!hoja || hoja.getLastRow() < 2) return [];
  const datos = hoja.getDataRange().getValues();
  const h = datos[0].map(x => String(x).trim());
  return datos.slice(1).map(f => {
    const o = {};
    h.forEach((k, j) => { if (k) o[k] = f[j]; });
    return o;
  });
}

/** Texto en mayúsculas sin el apóstrofo de saneo. */
function sis_txt_(v) {
  return String(v == null ? '' : v).replace(/^'/, '').trim().toUpperCase();
}

/** Número sin ceros a la izquierda (como en la plantilla), o '' si no hay dígitos. */
function sis_num_(v) {
  const d = String(v == null ? '' : v).replace(/\D/g, '');
  return d ? Number(d) : '';
}

/** Localidad INEGI como texto de al menos 3 dígitos ('0001' → '001'), como en la plantilla. */
function sis_localidad_(v) {
  const d = String(v == null ? '' : v).replace(/\D/g, '');
  return d ? String(Number(d)).padStart(3, '0') : '';
}
