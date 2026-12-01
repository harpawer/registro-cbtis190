/**
 * Matrícula del periodo: separa los trámites del semestre que inicia de la matrícula oficial.
 *
 *  - INSCRIPCIONES_PERIODO: una fila por trámite (nuevo ingreso, reinscripción, reingreso) y periodo.
 *    El formulario la escribe con ESTATUS = PREINSCRITO; ventanilla la cambia a INSCRITO al recibir
 *    los documentos completos (o CANCELADO). Solo los INSCRITO pasan a la matrícula oficial (SISEEMS).
 *  - MATRICULA_REFERENCIA: copia mínima (identificación, semestre, grupo, turno, carrera) de la matrícula
 *    oficial vigente, que vive en otro archivo. Se llena desde el menú y sirve para cotejar.
 *
 * El archivo de la matrícula se indica en CONFIG_GENERAL con la clave MATRICULA_REFERENCIA_ID
 * (ID de Drive de una hoja de Google, o de un .xls/.xlsx si está activado el servicio avanzado "Drive").
 */

const MP_HOJA_REFERENCIA = 'MATRICULA_REFERENCIA';
const MP_ESTATUS = ['PREINSCRITO', 'INSCRITO', 'CANCELADO'];
const MP_ENCABEZADOS_REFERENCIA = [
  'CURP', 'MATRICULA', 'APELLIDO_PATERNO', 'APELLIDO_MATERNO', 'NOMBRE_S',
  'SEMESTRE', 'GRUPO', 'TURNO', 'CARRERA', 'HOJA_ORIGEN', 'FECHA_IMPORTACION'
];

// Nombres posibles de cada columna en el archivo de la matrícula (se comparan sin acentos, espacios ni signos).
const MP_ALIAS_COLUMNAS = {
  CURP: ['CURP'],
  MATRICULA: ['MATRICULA', 'NOCONTROL', 'NUMCONTROL', 'NUMERODECONTROL', 'MATRICULANOCONTROL', 'NUMEROCONTROL'],
  APELLIDO_PATERNO: ['APATERNO', 'APELLIDOPATERNO', 'PRIMERAPELLIDO', 'PATERNO'],
  APELLIDO_MATERNO: ['AMATERNO', 'APELLIDOMATERNO', 'SEGUNDOAPELLIDO', 'MATERNO'],
  NOMBRE_S: ['NOMBRE', 'NOMBRES', 'NOMBRES', 'NOMBREALUMNO'],
  SEMESTRE: ['SEMESTRE', 'GRADO', 'SEM'],
  GRUPO: ['GRUPO'],
  TURNO: ['TURNO'],
  CARRERA: ['CARRERA', 'ESPECIALIDAD', 'NOMBRECARRERA', 'CLAVECARRERA']
};

/* ───────────────────────── Menú y edición en la hoja ───────────────────────── */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Servicios Escolares')
    .addItem('Preparar INSCRIPCIONES_PERIODO', 'prepararInscripcionesPeriodo')
    .addSeparator()
    .addItem('Importar matrícula de referencia', 'importarMatriculaReferencia')
    .addItem('Cotejar trámites con la matrícula', 'cotejarConMatricula')
    .addSeparator()
    .addItem('Exportar nuevos ingresos para SISEEMS', 'exportarNuevoIngresoSISEEMS')
    .addItem('Cargar catálogos INEGI (municipios y localidades)', 'cargarCatalogoInegi')
    .addToUi();
}

/** Al marcar ESTATUS = INSCRITO en INSCRIPCIONES_PERIODO se anota la fecha de confirmación. */
function onEdit(e) {
  if (!e || !e.range) return;
  const hoja = e.range.getSheet();
  if (hoja.getName() !== HOJAS_SISTEMA.INSCRIPCIONES || e.range.getRow() < 2) return;

  const headers = mp_encabezados_(hoja);
  const colEstatus = headers.indexOf('ESTATUS') + 1;
  const colFecha = headers.indexOf('FECHA_CONFIRMACION') + 1;
  if (!colEstatus || !colFecha) return;
  if (e.range.getColumn() > colEstatus || e.range.getLastColumn() < colEstatus) return;

  for (let r = e.range.getRow(); r <= e.range.getLastRow(); r++) {
    const estatus = String(hoja.getRange(r, colEstatus).getValue() || '').trim().toUpperCase();
    const celdaFecha = hoja.getRange(r, colFecha);
    if (estatus === 'INSCRITO' && !celdaFecha.getValue()) celdaFecha.setValue(new Date());
  }
}

/** Agrega la columna COTEJO_MATRICULA si falta y pone la lista de estatus en la columna ESTATUS. */
function prepararInscripcionesPeriodo() {
  const hoja = mp_hojaInscripciones_();
  const headers = mp_asegurarColumnas_(hoja, ['COTEJO_MATRICULA']);
  const colEstatus = headers.indexOf('ESTATUS') + 1;
  if (colEstatus) {
    const regla = SpreadsheetApp.newDataValidation()
      .requireValueInList(MP_ESTATUS, true)
      .setAllowInvalid(false)
      .build();
    hoja.getRange(2, colEstatus, Math.max(hoja.getMaxRows() - 1, 1), 1).setDataValidation(regla);
  }
  mp_avisar_('INSCRIPCIONES_PERIODO lista: estatus ' + MP_ESTATUS.join(', ') + ' y columna COTEJO_MATRICULA.');
}

/* ───────────────────────── Registro desde el formulario ───────────────────────── */

/** Periodo al que pertenece un trámite según CONFIG_GENERAL. */
function periodoDeTramite_(tramite) {
  const cfg = leerConfigGeneral_();
  return String((tramite === 'NUEVO_INGRESO' ? cfg.PERIODO_NUEVO_INGRESO : cfg.PERIODO_REINSCRIPCION) || '').trim();
}

/** Fila de INSCRIPCIONES_PERIODO con esa CURP y periodo que no esté cancelada, o null. */
function buscarInscripcionPeriodo_(curp, periodo) {
  const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJAS_SISTEMA.INSCRIPCIONES);
  if (!hoja || hoja.getLastRow() < 2 || !curp || !periodo) return null;
  const datos = hoja.getDataRange().getValues();
  const h = datos[0].map(x => String(x).trim());
  const iCurp = h.indexOf('CURP'), iPer = h.indexOf('PERIODO'), iEst = h.indexOf('ESTATUS');
  if (iCurp < 0 || iPer < 0) return null;
  const c = String(curp).trim().toUpperCase();
  for (let i = 1; i < datos.length; i++) {
    if (String(datos[i][iCurp] || '').trim().toUpperCase() !== c) continue;
    if (String(datos[i][iPer] || '').trim() !== periodo) continue;
    if (iEst >= 0 && String(datos[i][iEst] || '').trim().toUpperCase() === 'CANCELADO') continue;
    const obj = {};
    h.forEach((k, j) => { obj[k] = datos[i][j]; });
    return obj;
  }
  return null;
}

/**
 * Agrega la fila del trámite a INSCRIPCIONES_PERIODO (ESTATUS = PREINSCRITO) y la coteja con la matrícula.
 * Se llama desde guardarRegistroConCandado_, con el candado tomado.
 */
function registrarInscripcionPeriodo_(d) {
  const hoja = mp_hojaInscripciones_();
  const headers = mp_encabezados_(hoja);
  const datos = hoja.getLastRow() > 1 ? hoja.getRange(2, 1, hoja.getLastRow() - 1, headers.length).getValues() : [];

  const iId = headers.indexOf('ID_MOV');
  const maximo = iId < 0 ? 0 : datos.reduce((mx, f) => {
    const n = parseInt(String(f[iId] || '').replace(/\D/g, ''), 10) || 0;
    return n > mx ? n : mx;
  }, 0);
  const idMov = 'INS-' + String(maximo + 1).padStart(5, '0');

  const periodo = periodoDeTramite_(d.tramite);
  const pp = partirPeriodo_(periodo);
  const semestre = d.tramite === 'NUEVO_INGRESO'
    ? '1'
    : (Array.isArray(d.semestresDestino) && d.semestresDestino.length ? d.semestresDestino.join(', ') : String(d.semestreDestino || ''));

  const ref = mp_indiceReferencia_()[d.curp] || null;
  const fila = {
    ID_MOV: idMov,
    PERIODO: periodo,
    CICLO: pp.ciclo,
    SEMESTRE_DEL_CICLO: pp.semestreDelCiclo,
    CURP: d.curp,
    MATRICULA_NO_CONTROL: mp_texto_(String(d.matricula || '').trim().toUpperCase() || (ref ? ref.MATRICULA : '')),
    NOMBRE_COMPLETO_OFICIAL: mp_texto_(d.nombreOficial),
    TIPO: d.tramite,
    SEMESTRE: mp_texto_(semestre),
    TURNO: mp_texto_(String(d.turno || '').trim().toUpperCase()),
    CARRERA: mp_texto_(d.carrera),
    GRUPO: '',
    ESTATUS: 'PREINSCRITO',
    FECHA_SOLICITUD: new Date(),
    FECHA_CONFIRMACION: '',
    ORIGEN: 'FORMULARIO_WEB',
    OBSERVACIONES: d.noFicha ? 'FICHA ' + d.noFicha : '',
    COTEJO_MATRICULA: mp_resultadoCotejo_(d.tramite, d.nombreOficial, semestre, d.carrera, ref)
  };

  const valores = headers.map(h => Object.prototype.hasOwnProperty.call(fila, h) ? fila[h] : '');
  hoja.getRange(hoja.getLastRow() + 1, 1, 1, headers.length).setValues([valores]);
  return { idMov: idMov, periodo: periodo };
}

/** ¿La CURP está en la matrícula de referencia? Regresa sus datos mínimos o null. */
function estaEnMatricula_(curp) {
  return mp_indiceReferencia_()[String(curp || '').trim().toUpperCase()] || null;
}

/* ───────────────────────── Matrícula de referencia ───────────────────────── */

/** Copia a MATRICULA_REFERENCIA solo las columnas mínimas de la matrícula oficial vigente. */
function importarMatriculaReferencia() {
  const id = String(leerConfigGeneral_().MATRICULA_REFERENCIA_ID || '').trim();
  if (!id) {
    mp_avisar_('Falta la clave MATRICULA_REFERENCIA_ID en CONFIG_GENERAL con el ID de Drive del archivo de la matrícula.');
    return;
  }

  let temporal = null;
  let libro;
  try {
    libro = SpreadsheetApp.openById(id);
  } catch (err) {
    // Archivo de Excel: se convierte a una copia temporal de Hojas de cálculo (requiere el servicio avanzado Drive).
    if (typeof Drive === 'undefined') {
      mp_avisar_('El archivo no es una hoja de Google. Ábrelo en Drive y usa Archivo > Guardar como Hojas de cálculo de Google, ' +
        'y pon el ID de la copia en MATRICULA_REFERENCIA_ID (o activa el servicio avanzado "Drive API" en el editor de Apps Script).');
      return;
    }
    temporal = Drive.Files.copy({ name: 'TEMP_MATRICULA_REFERENCIA', mimeType: MimeType.GOOGLE_SHEETS }, id);
    libro = SpreadsheetApp.openById(temporal.id);
  }

  const ahora = new Date();
  const filas = [];
  const faltantes = [];
  try {
    libro.getSheets().forEach(hoja => {
      const vals = hoja.getDataRange().getValues();
      const iEnc = vals.slice(0, 15).findIndex(f => f.some(c => mp_norm_(c) === 'CURP'));
      if (iEnc < 0) return;
      const enc = vals[iEnc].map(mp_norm_);
      const idx = {};
      Object.keys(MP_ALIAS_COLUMNAS).forEach(k => {
        idx[k] = enc.findIndex(c => MP_ALIAS_COLUMNAS[k].indexOf(c) >= 0);
        if (idx[k] < 0 && faltantes.indexOf(k) < 0) faltantes.push(k);
      });
      for (let i = iEnc + 1; i < vals.length; i++) {
        const curp = String(vals[i][idx.CURP] || '').trim().toUpperCase();
        if (curp.length !== 18) continue;
        const v = k => idx[k] >= 0 ? mp_texto_(String(vals[i][idx[k]] == null ? '' : vals[i][idx[k]]).trim().toUpperCase()) : '';
        filas.push([curp, v('MATRICULA'), v('APELLIDO_PATERNO'), v('APELLIDO_MATERNO'), v('NOMBRE_S'),
          v('SEMESTRE'), v('GRUPO'), v('TURNO'), v('CARRERA'), hoja.getName(), ahora]);
      }
    });
  } finally {
    if (temporal) DriveApp.getFileById(temporal.id).setTrashed(true);
  }

  if (!filas.length) {
    mp_avisar_('No se encontró ninguna hoja con columna CURP en el archivo de la matrícula. No se cambió nada.');
    return;
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ref = ss.getSheetByName(MP_HOJA_REFERENCIA) || ss.insertSheet(MP_HOJA_REFERENCIA);
  ref.clearContents();
  ref.getRange(1, 1, 1, MP_ENCABEZADOS_REFERENCIA.length).setValues([MP_ENCABEZADOS_REFERENCIA]).setFontWeight('bold');
  ref.setFrozenRows(1);
  ref.getRange(2, 1, filas.length, MP_ENCABEZADOS_REFERENCIA.length).setValues(filas);

  mp_avisar_('Matrícula de referencia importada: ' + filas.length + ' alumnos.' +
    (faltantes.length ? ' Columnas no encontradas en el archivo: ' + faltantes.join(', ') + '.' : ''));
}

/** Vuelve a cotejar todas las filas de INSCRIPCIONES_PERIODO con MATRICULA_REFERENCIA. */
function cotejarConMatricula() {
  const hoja = mp_hojaInscripciones_();
  const headers = mp_asegurarColumnas_(hoja, ['COTEJO_MATRICULA']);
  if (hoja.getLastRow() < 2) { mp_avisar_('INSCRIPCIONES_PERIODO no tiene registros.'); return; }

  const indice = mp_indiceReferencia_();
  if (!Object.keys(indice).length) { mp_avisar_('Primero importa la matrícula de referencia.'); return; }

  const n = hoja.getLastRow() - 1;
  const datos = hoja.getRange(2, 1, n, headers.length).getValues();
  const i = k => headers.indexOf(k);
  const cot = [], mat = [];
  const cuenta = {};
  datos.forEach(f => {
    const curp = String(f[i('CURP')] || '').trim().toUpperCase();
    const ref = indice[curp] || null;
    const r = mp_resultadoCotejo_(String(f[i('TIPO')] || '').trim().toUpperCase(),
      f[i('NOMBRE_COMPLETO_OFICIAL')], f[i('SEMESTRE')], f[i('CARRERA')], ref);
    cuenta[r.split(':')[0]] = (cuenta[r.split(':')[0]] || 0) + 1;
    cot.push([r]);
    const actual = i('MATRICULA_NO_CONTROL') >= 0 ? f[i('MATRICULA_NO_CONTROL')] : '';
    mat.push([actual || (ref ? ref.MATRICULA : '')]);
  });

  hoja.getRange(2, i('COTEJO_MATRICULA') + 1, n, 1).setValues(cot);
  if (i('MATRICULA_NO_CONTROL') >= 0) hoja.getRange(2, i('MATRICULA_NO_CONTROL') + 1, n, 1).setValues(mat);
  mp_avisar_('Cotejo terminado. ' + Object.keys(cuenta).map(k => k + ': ' + cuenta[k]).join(' · '));
}

/**
 * Resultado del cotejo de un trámite contra la matrícula de referencia.
 *   Nuevo ingreso:   NUEVO INGRESO (no está en la matrícula, lo esperado) o YA ESTÁ EN MATRÍCULA (revisar).
 *   Reinscripción y reingreso: NO ESTÁ EN MATRÍCULA, COINCIDE o DIFERENCIAS: NOMBRE, SEMESTRE, CARRERA.
 */
function mp_resultadoCotejo_(tipo, nombre, semestre, carrera, ref) {
  if (tipo === 'NUEVO_INGRESO') return ref ? 'YA ESTÁ EN MATRÍCULA: revisar' : 'NUEVO INGRESO';
  if (!ref) return 'NO ESTÁ EN MATRÍCULA';

  const dif = [];
  const nombreRef = [ref.APELLIDO_PATERNO, ref.APELLIDO_MATERNO, ref.NOMBRE_S].join(' ');
  if (mp_norm_(nombreRef) && mp_norm_(nombre) && mp_norm_(nombreRef) !== mp_norm_(nombre)) dif.push('NOMBRE');

  if (tipo === 'REINSCRIPCION') {
    const sRef = parseInt(ref.SEMESTRE, 10);
    const sDest = parseInt(String(semestre || ''), 10);
    if (sRef && sDest && sDest !== sRef + 1) dif.push('SEMESTRE (matrícula ' + sRef + '°)');
  }

  const cRef = mp_norm_(ref.CARRERA), cTra = mp_norm_(carrera);
  if (cRef && cTra && cRef.indexOf(cTra) < 0 && cTra.indexOf(cRef) < 0) dif.push('CARRERA');

  return dif.length ? 'DIFERENCIAS: ' + dif.join(', ') : 'COINCIDE';
}

/* ───────────────────────── Auxiliares ───────────────────────── */

function mp_indiceReferencia_() {
  const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(MP_HOJA_REFERENCIA);
  const indice = {};
  if (!hoja || hoja.getLastRow() < 2) return indice;
  const datos = hoja.getDataRange().getValues();
  const h = datos[0].map(x => String(x).trim());
  for (let i = 1; i < datos.length; i++) {
    const obj = {};
    h.forEach((k, j) => { obj[k] = datos[i][j]; });
    const c = String(obj.CURP || '').trim().toUpperCase();
    if (c) indice[c] = obj;
  }
  return indice;
}

function mp_hojaInscripciones_() {
  const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJAS_SISTEMA.INSCRIPCIONES);
  if (!hoja) throw new Error('No se encontró la hoja INSCRIPCIONES_PERIODO.');
  return hoja;
}

function mp_encabezados_(hoja) {
  return hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0].map(h => String(h).trim());
}

/** Agrega al final los encabezados que falten (no renombra ni mueve los existentes). */
function mp_asegurarColumnas_(hoja, nombres) {
  const headers = mp_encabezados_(hoja);
  nombres.forEach(n => {
    if (headers.indexOf(n) >= 0) return;
    if (hoja.getMaxColumns() <= headers.length) hoja.insertColumnAfter(headers.length);
    hoja.getRange(1, headers.length + 1).setValue(n);
    headers.push(n);
  });
  return headers;
}

/** Mayúsculas sin acentos ni signos, para comparar nombres y encabezados. */
function mp_norm_(v) {
  return String(v == null ? '' : v).toUpperCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Z0-9Ñ]/g, '');
}

/** Evita que Sheets interprete como fórmula un texto que empieza con = + - @. */
function mp_texto_(v) {
  const s = String(v == null ? '' : v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function mp_avisar_(mensaje) {
  try { SpreadsheetApp.getUi().alert(mensaje); } catch (e) { console.log(mensaje); }
}
