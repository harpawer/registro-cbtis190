/**
 * CBTis No. 190 · Servicios Escolares
 * Citas para entrega de documentos y comprobante de ficha
 *
 * Parte del proyecto de Apps Script de la hoja «BD_SERVICIOS ESCOLARES_2026-2».
 * La página pública (GitHub Pages) llega a estas funciones por la API JSON de Codigo.gs:
 *
 *   getDisponibilidad()                      → días y horarios con lugares libres (doGet?action=disponibilidad)
 *   reservarCita(curp, fecha, hora)          → aparta la cita con cupo, con candado propio (uso desde el editor)
 *   reservarCitaSinLock_(curp, fecha, hora)  → igual, sin candado: la usa doPost, que ya tiene el candado tomado
 *   generarComprobante(curp, opciones)       → comprobante de ficha en PDF (doPost lo regresa al guardar;
 *                                              opciones: tramite, otraEscuela, tipoProcedencia, enviarCorreo)
 *   configurarHojas()                        → crea las pestañas de configuración (ejecútala una vez)
 *
 * descargarComprobante() y descargarFormatos() no se exponen en la API pública: buscan solo por CURP
 * (ver docs/PENDIENTES.md, punto A.5).
 *
 * La agenda (CONFIG_CITAS), la lista de documentos (CONFIG_DOCUMENTOS) y los datos generales
 * (CONFIG_GENERAL) se editan desde la app de Servicios Escolares › Matrícula y aspirantes en línea,
 * o directamente en la hoja.
 */

var CYC = {
  ZONA: 'America/Mexico_City',
  CARPETA: 'COMPROBANTES DE FICHA',
  PLANTEL: 'Centro de Bachillerato Tecnológico industrial y de servicios No. 190',
  DEPTO: 'Departamento de Servicios Escolares',
  ESTADOS_QUE_OCUPAN: ['programada', 'confirmada', 'atendida', 'reprogramada'] // «reprogramada» ocupa su nuevo lugar
};

/* ============ utilidades ============ */
function cyc_hoja_(nombre) { return SpreadsheetApp.getActive().getSheetByName(nombre); }
function cyc_iso_(v) {
  if (v instanceof Date && !isNaN(v)) return Utilities.formatDate(v, CYC.ZONA, 'yyyy-MM-dd');
  var s = String(v == null ? '' : v).trim(), m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : '';
}
function cyc_tabla_(nombre) {
  var sh = cyc_hoja_(nombre); if (!sh || sh.getLastRow() < 1) return { sh: sh, h: [], filas: [] };
  var v = sh.getDataRange().getValues(), h = v[0].map(function (x) { return String(x).trim(); });
  var filas = v.slice(1).map(function (r, i) { var o = { _fila: i + 2 }; h.forEach(function (k, j) { o[k] = r[j]; }); return o; });
  return { sh: sh, h: h, filas: filas };
}
function cyc_fechaLarga_(iso) {
  if (!iso) return '';
  var p = iso.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]);
  var dias = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  var meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  return dias[d.getDay()] + ' ' + d.getDate() + ' de ' + meses[d.getMonth()] + ' de ' + d.getFullYear();
}
function cyc_general_() {
  var o = { FOLDER: '', LUGAR: 'Ventanilla de Servicios Escolares, CBTis No. 190', INDICACIONES: '', ENVIAR_CORREO: 'SI' };
  cyc_tabla_('CONFIG_GENERAL').filas.forEach(function (r) { if (r.CLAVE) o[String(r.CLAVE).trim()] = String(r.VALOR || ''); });
  return o;
}

/* ============ 1. Disponibilidad para el formulario ============ */
function cyc_ocupados_() {
  var m = {};
  cyc_tabla_('CITAS_PREINSCRIPCION').filas.forEach(function (c) {
    var est = String(c.ESTADO_CITA || '').toLowerCase();
    if (CYC.ESTADOS_QUE_OCUPAN.indexOf(est) < 0) return;
    var k = cyc_iso_(c.FECHA_CITA) + '|' + String(c.HORARIO_CITA).trim();
    m[k] = (m[k] || 0) + 1;
  });
  return m;
}
/** Devuelve [{fecha:'2027-02-08', etiqueta:'lunes 8 de febrero de 2027', horarios:[{horario:'09:00 a 10:00 hrs', libres:7}]}] */
function getDisponibilidad() {
  var hoy = Utilities.formatDate(new Date(), CYC.ZONA, 'yyyy-MM-dd'), oc = cyc_ocupados_(), dias = {};
  cyc_tabla_('CONFIG_CITAS').filas.forEach(function (r) {
    var f = cyc_iso_(r.FECHA), h = String(r.HORARIO || '').trim(), cupo = Number(r.CUPO) || 0;
    if (!f || !h || f <= hoy || /^no$/i.test(String(r.ACTIVO).trim())) return;
    var libres = cupo - (oc[f + '|' + h] || 0); if (libres <= 0) return;
    (dias[f] = dias[f] || []).push({ horario: h, libres: libres });
  });
  return Object.keys(dias).sort().map(function (f) { return { fecha: f, etiqueta: cyc_fechaLarga_(f), horarios: dias[f] }; });
}

/* ============ 2. Apartar la cita (con candado para que dos personas no tomen el último lugar) ============ */
function reservarCita(curp, fecha, horario) {
  curp = String(curp || '').toUpperCase().trim(); fecha = cyc_iso_(fecha); horario = String(horario || '').trim();
  if (!curp || !fecha || !horario) return { ok: false, error: 'Falta la CURP, la fecha o el horario.' };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { return reservarCitaSinLock_(curp, fecha, horario); } finally { lock.releaseLock(); }
}
/* Aparta la cita. Quien la llame debe tener tomado el candado del script (reservarCita o doPost). */
function reservarCitaSinLock_(curp, fecha, horario) {
  curp = String(curp || '').toUpperCase().trim(); fecha = cyc_iso_(fecha); horario = String(horario || '').trim();
  if (!curp || !fecha || !horario) return { ok: false, error: 'Falta la CURP, la fecha o el horario.' };
  var conf = cyc_tabla_('CONFIG_CITAS').filas.filter(function (r) { return cyc_iso_(r.FECHA) === fecha && String(r.HORARIO).trim() === horario && !/^no$/i.test(String(r.ACTIVO).trim()); })[0];
  if (!conf) return { ok: false, error: 'Ese horario ya no está disponible. Elige otro.' };
  var t = cyc_tabla_('CITAS_PREINSCRIPCION'), oc = cyc_ocupados_();
  // si ya tenía cita activa, se marca como reprogramada y se libera su lugar
  var previa = t.filas.filter(function (c) { return String(c.CURP).toUpperCase() === curp && CYC.ESTADOS_QUE_OCUPAN.indexOf(String(c.ESTADO_CITA).toLowerCase()) >= 0; });
  var mismo = previa.filter(function (c) { return cyc_iso_(c.FECHA_CITA) === fecha && String(c.HORARIO_CITA).trim() === horario; })[0];
  if (mismo) return { ok: true, id: mismo.ID_CITA, fecha: fecha, horario: horario, yaExistia: true };
  if ((oc[fecha + '|' + horario] || 0) >= (Number(conf.CUPO) || 0)) return { ok: false, error: 'Ese horario se acaba de llenar. Elige otro.' };
  var cE = t.h.indexOf('ESTADO_CITA') + 1, cM = t.h.indexOf('MOTIVO_REPROGRAMACION') + 1;
  previa.forEach(function (c) { if (cE) t.sh.getRange(c._fila, cE).setValue('Cancelada'); if (cM) t.sh.getRange(c._fila, cM).setValue('El aspirante eligió otra fecha'); });
  var alu = cyc_tabla_('ALUMNOS_EXPEDIENTE').filas.filter(function (a) { return String(a.CURP).toUpperCase() === curp; })[0] || {};
  var n = t.filas.reduce(function (mx, c) { var x = +String(c.ID_CITA || '').replace(/\D/g, ''); return x > mx ? x : mx; }, 0) + 1;
  var id = 'CIT-' + ('000' + n).slice(-4);
  var fila = t.h.map(function (k) {
    return ({ ID_CITA: id, CURP: curp, NO_FICHA: alu.NO_FICHA ? "'" + alu.NO_FICHA : '', FECHA_CITA: fecha, HORARIO_CITA: horario, ESTADO_CITA: 'Programada', MOTIVO_REPROGRAMACION: '',
      FECHA_CREACION: Utilities.formatDate(new Date(), CYC.ZONA, 'dd/MM/yyyy H:mm:ss') })[k] || '';
  });
  var r = t.sh.getLastRow() + 1, cF = t.h.indexOf('FECHA_CITA') + 1;
  if (cF) t.sh.getRange(r, cF).setNumberFormat('@'); // la fecha se guarda como texto AAAA-MM-DD
  t.sh.getRange(r, 1, 1, fila.length).setValues([fila]);
  SpreadsheetApp.flush();
  return { ok: true, id: id, fecha: fecha, horario: horario };
}

/* ============ 3. Comprobante de ficha en PDF ============ */
function generarComprobante(curp, opciones) {
  opciones = opciones || {};
  curp = String(curp || '').toUpperCase().trim();
  var a = cyc_tabla_('ALUMNOS_EXPEDIENTE').filas.filter(function (x) { return String(x.CURP).toUpperCase() === curp; }).pop();
  if (!a) return { ok: false, error: 'No se encontró el registro de esa CURP.' };
  var citas = cyc_tabla_('CITAS_PREINSCRIPCION').filas.filter(function (c) { return String(c.CURP).toUpperCase() === curp && String(c.ESTADO_CITA).toLowerCase() !== 'cancelada'; });
  var cita = citas.pop(), G = cyc_general_();
  // carrera: la asignada; si aún no hay, la 1.ª opción
  var carrera = String(a.CARRERA_ASIGNADA || a.OPCION_CARRERA_1 || '').trim();
  var porOpcion = !String(a.CARRERA_ASIGNADA || '').trim();
  var colorFolder = cyc_colorFolder_(carrera);
  var folder = [String(G.FOLDER || '').trim(), colorFolder ? 'color ' + colorFolder : ''].filter(String).join(', ');
  if (folder && colorFolder && porOpcion) folder += ' (color de tu 1.ª opción; si te asignan otra carrera, usa el color de esa carrera)';
  // Trámite: lo manda doPost; si no viene (reimpresión), se deduce del periodo de la última inscripción.
  var tramite = cyc_tramite_(opciones.tramite) ||
    (String(a.PERIODO_ULTIMA_INSCRIPCION || '').trim() === String(periodosVigentes_().nuevoIngreso.periodo || '').trim() ? 'NUEVO_INGRESO' : 'REINSCRIPCION');
  var nuevo = tramite === 'NUEVO_INGRESO';
  var info = { tramite: tramite, otraEscuela: !!opciones.otraEscuela, tipoProcedencia: opciones.tipoProcedencia || '' };
  var docs = cyc_documentosDe_(carrera, info);
  var nombre = String(a.NOMBRE_COMPLETO_OFICIAL || [a.APELLIDO_PATERNO, a.APELLIDO_MATERNO, a.NOMBRE_S].join(' ')).trim();
  var ficha = String(a.NO_FICHA || '');

  var conFormatos = String(G.INCLUIR_FORMATOS || 'SI').toUpperCase() !== 'NO';
  // Arma la parte del comprobante (sin los formatos) con tamaño de letra multiplicado por k.
  var armar = function (k) {
    var fs = function (x) { return Math.max(7, Math.round(x * k)); };
    var doc = DocumentApp.create('Comprobante ficha ' + ficha + ' ' + nombre), b = doc.getBody();
    if (k < 1) b.setMarginTop(30).setMarginBottom(30).setMarginLeft(42).setMarginRight(42);
    else b.setMarginTop(42).setMarginBottom(42).setMarginLeft(54).setMarginRight(54);
    var st = {}; st[DocumentApp.Attribute.FONT_FAMILY] = 'Arial'; st[DocumentApp.Attribute.FONT_SIZE] = fs(10); b.setAttributes(st);
    var p = function (t, o) { o = o || {}; var x = b.appendParagraph(t); x.setAlignment(o.c ? DocumentApp.HorizontalAlignment.CENTER : DocumentApp.HorizontalAlignment.LEFT);
      x.editAsText().setFontSize(fs(o.sz || 10)).setBold(!!o.b).setForegroundColor(o.col || '#000000'); x.setSpacingAfter(Math.round((o.a == null ? 4 : o.a) * k)); return x; };
    // setText no devuelve el párrafo: cada llamada va por separado
    var p0 = b.getParagraphs()[0];
    p0.setText(CYC.PLANTEL);
    p0.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
    p0.editAsText().setBold(true).setFontSize(fs(11)).setForegroundColor('#6B1D2F');
    p(CYC.DEPTO, { c: true, sz: 10, a: 10 });
    p(nuevo ? 'COMPROBANTE DE FICHA DE PREINSCRIPCIÓN' : tramite === 'REINGRESO' ? 'COMPROBANTE DE REINGRESO' : 'COMPROBANTE DE REINSCRIPCIÓN', { c: true, b: true, sz: 14, a: 10 });
    var datos = [['Número de ficha', ficha], [nuevo ? 'Aspirante' : 'Alumno', nombre], ['CURP', curp], [porOpcion ? 'Carrera (1.ª opción)' : 'Carrera asignada', carrera],
      ['Fecha de la cita', cita ? cyc_fechaLarga_(cyc_iso_(cita.FECHA_CITA)) : 'Sin cita: acude en horario de ventanilla'], ['Horario', cita ? String(cita.HORARIO_CITA) : ''],
      ['Lugar', G.LUGAR], ['Folder', folder]].filter(function (r) { return r[1]; });
    var tb = b.appendTable(datos); tb.setBorderColor('#B8975A');
    for (var i = 0; i < tb.getNumRows(); i++) { var c0 = tb.getRow(i).getCell(0); c0.setBackgroundColor('#F3E7EA').setWidth(150); c0.editAsText().setBold(true); }
    tb.getRow(0).getCell(1).editAsText().setBold(true).setFontSize(fs(16)).setForegroundColor('#6B1D2F');
    var seccion = function (titulo, nota, lista) {
      if (!lista.length) return;
      p('', { a: 2 }); p(titulo, { b: true, sz: 11, a: nota ? 2 : 4 }); if (nota) p(nota, { sz: 8.5, col: '#555555', a: 4 });
      lista.forEach(function (d) {
        var cop = +d.COPIAS || 0, orig = /^s/i.test(String(d.ORIGINAL));
        // Las fotografías se entregan como piezas originales: no llevan copia ni cotejo
        var esFoto = String(d.CLAVE_APP || '').trim().toLowerCase() === 'fotos' || /FOTOGRAF/.test(cyc_norm_(d.DOCUMENTO));
        var como = esFoto ? (cop ? cop + (cop > 1 ? ' fotografías' : ' fotografía') : '')
          : [orig ? 'original' + (cop ? ' para cotejo' : '') : '', cop ? cop + (cop > 1 ? ' copias' : ' copia') : ''].filter(String).join(' y ');
        var li = b.appendListItem(d.DOCUMENTO + (como ? ' — ' + como : '') + (/^no$/i.test(String(d.OBLIGATORIO)) ? ' (opcional)' : ''));
        li.setGlyphType(DocumentApp.GlyphType.HOLLOW_BULLET); li.editAsText().setBold(true).setFontSize(fs(10)); li.setSpacingAfter(1);
        if (d.ESPECIFICACIONES) { var e = b.appendListItem(String(d.ESPECIFICACIONES)); e.setNestingLevel(1).setGlyphType(DocumentApp.GlyphType.BULLET); e.editAsText().setBold(false).setFontSize(fs(9)).setForegroundColor('#444444'); e.setSpacingAfter(3); }
        var url = String(d.ENLACE_FORMATO || '').trim();
        if (url) { var et = /consult/i.test(String(d.TIPO || '')) ? 'Consúltalo aquí: ' : 'Descarga el formato: '; var l = b.appendListItem(et + url); l.setNestingLevel(1).setGlyphType(DocumentApp.GlyphType.BULLET); var t = l.editAsText(); t.setFontSize(fs(9)).setBold(false).setForegroundColor('#1F5F8B'); t.setLinkUrl(et.length, et.length + url.length - 1, url); l.setSpacingAfter(3); }
      });
    };
    var tipo = function (d) { var x = String(d.TIPO || '').toLowerCase(); return /consult/.test(x) ? 'q' : /consent/.test(x) ? 'c' : /formato|firma/.test(x) ? 'f' : 'd'; };
    seccion('DOCUMENTOS QUE DEBES ENTREGAR', '', docs.filter(function (d) { return tipo(d) === 'd'; }));
    seccion('FORMATOS PARA LLENAR Y FIRMAR', 'Imprímelos, llénalos con tinta azul y fírmalos tú y tu madre, padre o tutor.', docs.filter(function (d) { return tipo(d) === 'f'; }));
    seccion('AUTORIZACIONES VOLUNTARIAS', 'No son requisito de inscripción. Puedes aceptarlas o no, y cambiar tu decisión después por escrito en Servicios Escolares.', docs.filter(function (d) { return tipo(d) === 'c'; }));
      if (conFormatos) {
      p('', { a: 2 }); p('FORMATOS QUE DEBES ENTREGAR FIRMADOS (vienen en las páginas siguientes, ya con tus datos)', { b: true, sz: 11, a: 2 });
      p('Todos son de entrega obligatoria. Imprímelos y revisa los datos. Los llena y firma tu madre, padre o tutor (tú firmas solo donde se indica); en las autorizaciones, el tutor marca si autoriza o no. Si falta una firma se registra como pendiente; no impide la inscripción.', { sz: 8.5, col: '#555555', a: 4 });
      pf_listaFormatos_(pf_datos_(a, tramite)).forEach(function (t) { var li = b.appendListItem(t); li.setGlyphType(DocumentApp.GlyphType.HOLLOW_BULLET); li.editAsText().setFontSize(fs(10)).setBold(true).setForegroundColor('#000000'); li.setSpacingAfter(2); });
    }
    seccion('PARA CONSULTAR (no es necesario imprimir)', '', docs.filter(function (d) { return tipo(d) === 'q'; }));
    if (G.INDICACIONES) { p('', { a: 2 }); p('INDICACIONES', { b: true, sz: 11 }); p(G.INDICACIONES, { sz: 9.5 }); }
    p('', { a: 2 });
    p('La inscripción es gratuita: ningún trámite se condiciona a pagos o cuotas. Que falte un documento no impide inscribirse; se registra como pendiente. ' +
      'Tus datos se tratan conforme a la Ley General de Protección de Datos Personales en Posesión de Sujetos Obligados. ' +
      'Generado el ' + Utilities.formatDate(new Date(), CYC.ZONA, "dd/MM/yyyy 'a las' HH:mm") + '.', { sz: 8, col: '#555555', a: 0 });
    pf_limpiarFinal_(b);
    doc.saveAndClose();
    return doc;
  };
  // Evita una última hoja con pocos renglones: si el comprobante pasa de una hoja,
  // se prueba una versión más compacta y se usa si ocupa menos hojas.
  var doc = armar(1);
  var hojas = cyc_hojasPdf_(doc);
  if (hojas > 1) {
    var compacto = armar(0.88);
    if (cyc_hojasPdf_(compacto) < hojas) { DriveApp.getFileById(doc.getId()).setTrashed(true); doc = compacto; }
    else DriveApp.getFileById(compacto.getId()).setTrashed(true);
  }
  doc = DocumentApp.openById(doc.getId());
  var b = doc.getBody();
  if (conFormatos) pf_agregarFormatos_(b, a, tramite, info);
  pf_limpiarFinal_(b);
  doc.saveAndClose();

  var pdf = DriveApp.getFileById(doc.getId()).getAs('application/pdf').setName('COMPROBANTE_FICHA_' + ficha + '_' + curp + '.pdf');
  var carpeta = cyc_carpeta_();
  // Si el aspirante reenvía el formulario, el comprobante anterior se manda a la papelera para no duplicarlo
  var previos = carpeta.getFilesByName(pdf.getName());
  while (previos.hasNext()) previos.next().setTrashed(true);
  var archivo = carpeta.createFile(pdf);
  DriveApp.getFileById(doc.getId()).setTrashed(true);

  var envio = '';
  var correos = [a.CORREO_TUTOR_1, a.CORREO_ALUMNO].map(function (x) { return String(x || '').trim(); }).filter(function (x) { return /@/.test(x); });
  if (opciones.enviarCorreo !== false && G.ENVIAR_CORREO !== 'NO' && correos.length) {
    try {
      MailApp.sendEmail({ to: correos.join(','), subject: 'Comprobante de ficha ' + ficha + ' · CBTis No. 190',
        body: 'Hola. Adjuntamos el comprobante de ficha de ' + nombre + ', con el día y la hora de la cita para entregar documentos y la lista de lo que debe llevar.\n\n' +
          (cita ? 'Cita: ' + cyc_fechaLarga_(cyc_iso_(cita.FECHA_CITA)) + ', ' + cita.HORARIO_CITA + '.\n\n' : '') + 'Departamento de Servicios Escolares, CBTis No. 190.',
        attachments: [archivo.getBlob()], name: 'Servicios Escolares CBTis 190' });
      envio = correos.join(', ');
    } catch (err) { envio = ''; }
  }
  return { ok: true, ficha: ficha, nombreArchivo: archivo.getName(), pdfBase64: Utilities.base64Encode(archivo.getBlob().getBytes()), enviadoA: envio,
    cita: cita ? { fecha: cyc_iso_(cita.FECHA_CITA), etiqueta: cyc_fechaLarga_(cyc_iso_(cita.FECHA_CITA)), horario: String(cita.HORARIO_CITA) } : null };
}
/** Número de hojas que ocupa un documento al convertirlo a PDF. */
function cyc_hojasPdf_(doc) {
  var pdf = DriveApp.getFileById(doc.getId()).getAs('application/pdf').getDataAsString();
  return (pdf.match(/\/Type\s*\/Page[^s]/g) || []).length;
}
/* ---- carrera: color de folder y documentos que le tocan ---- */
function cyc_norm_(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim(); }
function cyc_colorFolder_(carrera) {
  var k = cyc_norm_(carrera); if (!k) return '';
  var r = cyc_tabla_('CAT_CARRERAS').filas.filter(function (x) { return cyc_norm_(x.NOMBRE_CARRERA) === k; })[0];
  return r ? String(r.COLOR_FOLDER || '').trim() : '';
}
/* Clave de trámite: NUEVO_INGRESO, REINSCRIPCION o REINGRESO. Acepta también 'nuevo', 'NUEVO INGRESO', 'REINSCRIPCIÓN', etc. */
function cyc_tramite_(t) {
  var k = cyc_norm_(t).replace(/[\s-]+/g, '_');
  if (/^NUEVO/.test(k)) return 'NUEVO_INGRESO';
  if (/^REINGRESO/.test(k)) return 'REINGRESO';
  if (/^REINSCRIP/.test(k)) return 'REINSCRIPCION';
  return '';
}
/*
 * ¿Una fila de CONFIG_DOCUMENTOS (columna TRAMITES) o CONFIG_FORMATOS (columna TRAMITE) aplica a este trámite?
 * Lista separada por comas: NUEVO_INGRESO, REINSCRIPCION, REINGRESO, OTRA_ESCUELA.
 * Vacío, TODOS o AMBOS = todos los trámites. OTRA_ESCUELA = reinscripción o reingreso de un alumno que no está en la base.
 */
function cyc_aplicaTramite_(valor, tramite, otraEscuela) {
  var L = String(valor || '').split(/[,;|]/).map(function (x) { return cyc_norm_(x).replace(/[\s-]+/g, '_'); }).filter(String);
  if (!L.length || L.indexOf('TODOS') >= 0 || L.indexOf('AMBOS') >= 0) return true;
  if (otraEscuela && L.indexOf('OTRA_ESCUELA') >= 0) return true;
  return L.some(function (x) { return cyc_tramite_(x) === tramite; });
}
/*
 * Documentos que le tocan a una carrera y un trámite.
 *   info: { tramite, otraEscuela (true si es reinscripción/reingreso y no estaba en la base), tipoProcedencia }
 * CARRERAS vacío = aplica a todas; si no, lista separada por comas (ej. ENFERMERÍA GENERAL).
 * Sin trámite (llamadas antiguas) no se filtra por trámite.
 */
function cyc_documentosDe_(carrera, info) {
  info = info || {};
  var k = cyc_norm_(carrera), tramite = cyc_tramite_(info.tramite);
  var docs = cyc_tabla_('CONFIG_DOCUMENTOS').filas.filter(function (d) {
    if (!d.DOCUMENTO) return false;
    if (tramite && !cyc_aplicaTramite_(d.TRAMITES, tramite, info.otraEscuela)) return false;
    var L = String(d.CARRERAS || '').split(/[,;|]/).map(cyc_norm_).filter(String);
    return !L.length || L.indexOf(k) >= 0;
  }).sort(function (x, y) { return (+x.ORDEN || 0) - (+y.ORDEN || 0); });
  var proc = String(info.tipoProcedencia || '').toUpperCase();
  if (tramite && tramite !== 'NUEVO_INGRESO' && info.otraEscuela && (proc === 'ESTATAL' || proc === 'OTRO_SUBSISTEMA')) {
    docs.unshift({ DOCUMENTO: 'Convalidación de estudios', ORIGINAL: 'Sí', COPIAS: '1', OBLIGATORIO: 'Sí', TIPO: 'Documento',
      ESPECIFICACIONES: 'Requerida al provenir de escuela estatal o de otro subsistema educativo.' });
  }
  return docs;
}

/* El aspirante vuelve a descargar su comprobante (por ejemplo, ya con su carrera asignada) */
function descargarComprobante(curp) {
  return generarComprobante(curp, { enviarCorreo: false });
}

function cyc_carpeta_() {
  var padre = DriveApp.getFileById(SpreadsheetApp.getActive().getId()).getParents();
  padre = padre.hasNext() ? padre.next() : DriveApp.getRootFolder();
  var it = padre.getFoldersByName(CYC.CARPETA);
  return it.hasNext() ? it.next() : padre.createFolder(CYC.CARPETA); // privada: el PDF se entrega por descarga y por correo, no por enlace público
}

/* ============ 4. Crear las pestañas de configuración (ejecútala una vez desde el editor) ============ */
function configurarHojas() {
  var ss = SpreadsheetApp.getActive();
  var crea = function (n, enc, filas) {
    var sh = ss.getSheetByName(n); if (sh && sh.getLastRow() > 0) return;
    sh = sh || ss.insertSheet(n); sh.getRange(1, 1, 1, enc.length).setValues([enc]).setFontWeight('bold'); sh.setFrozenRows(1);
    filas = filas.map(function (r) { while (r.length < enc.length) r.push(''); return r; });
    if (filas.length) sh.getRange(2, 1, filas.length, enc.length).setValues(filas);
  };
  crea('CONFIG_CITAS', ['FECHA', 'HORARIO', 'CUPO', 'ACTIVO'], []);
  ss.getSheetByName('CONFIG_CITAS').getRange('A:A').setNumberFormat('@');
  var nss = 'Si no tienes tu NSS: entra a imss.gob.mx, busca el trámite «Asignación o localización del Número de Seguridad Social» o usa la app IMSS Digital. ' +
    'Solo necesitas la CURP del aspirante y un correo electrónico; el IMSS envía la constancia a ese correo. Imprime la constancia. El trámite es gratuito.';
  crea('CONFIG_DOCUMENTOS', ['ORDEN', 'DOCUMENTO', 'ORIGINAL', 'COPIAS', 'ESPECIFICACIONES', 'OBLIGATORIO', 'CLAVE_APP', 'CARRERAS', 'TIPO', 'ENLACE_FORMATO'], [
    [1, 'Acta de nacimiento', 'Sí', 2, 'Legible, sin tachaduras ni enmendaduras. Sirve la impresión del portal oficial de actas.', 'Sí', 'acta'],
    [2, 'CURP', 'No', 2, 'Formato actualizado, impreso desde gob.mx/curp.', 'Sí', 'curp'],
    [3, 'Certificado de secundaria o constancia de terminación con calificaciones', 'Sí', 2, 'Si tu secundaria aún no entrega el certificado, trae la constancia; el certificado se entrega cuando lo tengas. No te impide inscribirte.', 'Sí', 'cert'],
    [4, 'Comprobante de domicilio', 'No', 1, 'Reciente (no mayor a tres meses): luz, agua, teléfono o predial.', 'Sí', 'dom'],
    [5, 'Fotografías tamaño infantil', 'Sí', 4, 'Recientes, de frente, fondo blanco. Escribe el nombre al reverso.', 'Sí', 'fotos'],
    [6, 'INE del padre, madre o tutor', 'No', 2, 'Por ambos lados en la misma hoja.', 'Sí', 'ine'],
    [7, 'Constancia del Número de Seguridad Social (IMSS)', 'No', 2, nss, 'Sí', 'nss'],
    [8, 'Certificado médico', 'Sí', 0, 'Reciente, expedido por una institución de salud; que indique el tipo de sangre.', 'Sí', 'med'],
    [9, 'Este comprobante de ficha', 'Sí', 0, 'Impreso.', 'Sí', '']]);
  crea('CONFIG_GENERAL', ['CLAVE', 'VALOR'], [['FOLDER', ''], ['LUGAR', 'Ventanilla de Servicios Escolares, CBTis No. 190'],
    ['INDICACIONES', 'Acude con tu madre, padre o tutor. Ordena los documentos como aparecen en esta lista. Si te falta algún documento, preséntate de todos modos: se registra lo pendiente y te orientamos para completarlo; no es motivo para negarte la inscripción.'],
    ['ENVIAR_CORREO', 'SI']]);
}