const HOJAS_SISTEMA = {
  ALUMNOS: 'ALUMNOS_EXPEDIENTE',
  SALUD: 'SALUD_EMERGENCIAS',
  CITAS: 'CITAS_PREINSCRIPCION',
  SECUNDARIAS: 'CAT_SECUNDARIAS',
  CARRERAS: 'CAT_CARRERAS',
  CONFIG_GENERAL: 'CONFIG_GENERAL',
  CONFIG_DOCS: 'CONFIG_DOCUMENTOS',
  CONFIG_FORMATOS: 'CONFIG_FORMATOS',
  INSCRIPCIONES: 'INSCRIPCIONES_PERIODO'
};

function leerConfigGeneral_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hoja = ss.getSheetByName(HOJAS_SISTEMA.CONFIG_GENERAL);
  const cfg = {
    LUGAR: 'Ventanilla de Servicios Escolares, CBTis No. 190',
    INDICACIONES: 'Acude con tu madre, padre o tutor y trae tus documentos completos.',
    PERIODO_NUEVO_INGRESO: '2027-2028-1',
    PERIODO_REINSCRIPCION: '2026-2027-2',
    PAP_INSTITUCION: 'UGMEX'
  };
  if (!hoja || hoja.getLastRow() < 2) return cfg;

  const vals = hoja.getDataRange().getValues();
  for (let i = 1; i < vals.length; i++) {
    const k = String(vals[i][0] || '').trim();
    const v = vals[i][1];
    if (k) cfg[k] = v;
  }
  return cfg;
}

function partirPeriodo_(p) {
  const m = String(p || '').trim().match(/^(\d{4}-\d{4})-(\d+)$/);
  return m
    ? { periodo: m[0], ciclo: m[1], semestreDelCiclo: m[2] }
    : { periodo: String(p || ''), ciclo: '', semestreDelCiclo: '' };
}

function periodosVigentes_() {
  const cfg = leerConfigGeneral_();
  return {
    nuevoIngreso: partirPeriodo_(cfg.PERIODO_NUEVO_INGRESO),
    reinscripcion: partirPeriodo_(cfg.PERIODO_REINSCRIPCION),
    lugar: cfg.LUGAR,
    indicaciones: cfg.INDICACIONES,
    papInstitucion: cfg.PAP_INSTITUCION
  };
}

function normalizarTextoCURP(texto) {
  return String(texto || '')
    .trim()
    .toUpperCase()
    .replace(/Ñ/g, 'X')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z\s.]/g, '')
    .replace(/\s+/g, ' ');
}

function limpiarParticulasApellido(apellido) {
  const particulas = new Set([
    'DA', 'DAS', 'DE', 'DEL', 'DER', 'DI', 'DIE', 'DD',
    'EL', 'LA', 'LOS', 'LAS', 'LE', 'LES', 'MAC', 'MC', 'VAN', 'VON', 'Y'
  ]);
  const partes = normalizarTextoCURP(apellido).split(' ').filter(Boolean);
  for (let i = 0; i < partes.length; i++) {
    if (!particulas.has(partes[i])) return partes[i];
  }
  return partes[0] || '';
}

function obtenerDosLetrasPrimerApellido(apellidoPaterno) {
  const limpio = limpiarParticulasApellido(apellidoPaterno);
  if (!limpio) return '';
  const primeraLetra = limpio.charAt(0);
  const resto = limpio.slice(1);
  const matchVocal = resto.match(/[AEIOU]/);
  return primeraLetra + (matchVocal ? matchVocal[0] : 'X');
}

function obtenerLetraSegundoApellido(apellidoMaterno) {
  const limpio = limpiarParticulasApellido(apellidoMaterno);
  return limpio ? limpio.charAt(0) : 'X';
}

function obtenerInicialNombreCURP(nombres) {
  const ignorar = new Set(['MARIA', 'MA', 'MA.', 'JOSE', 'J', 'J.']);
  const partes = normalizarTextoCURP(nombres).split(' ').filter(Boolean);
  if (partes.length === 0) return '';
  if (partes.length > 1 && ignorar.has(partes[0])) {
    for (let i = 1; i < partes.length; i++) {
      if (!ignorar.has(partes[i])) return partes[i].charAt(0);
    }
  }
  return partes[0].charAt(0);
}

function evaluarConcordanciaCURP(curp, apellidoPaterno, apellidoMaterno, nombres) {
  const c = String(curp || '').trim().toUpperCase();
  if (c.length < 4) {
    return {
      estado: 'INCOMPLETA',
      concuerda: false,
      sugerirIntercambioApellidos: false,
      sugerirIntercambioNombres: false,
      mensaje: 'Ingresa al menos los primeros 4 caracteres de la CURP.'
    };
  }

  const curp4 = c.slice(0, 4);
  const curp2Pat = curp4.slice(0, 2);
  const curp1Mat = curp4.charAt(2);
  const curp1Nom = curp4.charAt(3);

  const pat2 = obtenerDosLetrasPrimerApellido(apellidoPaterno);
  const mat1 = obtenerLetraSegundoApellido(apellidoMaterno);
  const nom1 = obtenerInicialNombreCURP(nombres);
  const esperadoActual = pat2 + mat1 + nom1;

  const pat2Inv = obtenerDosLetrasPrimerApellido(apellidoMaterno);
  const mat1Inv = obtenerLetraSegundoApellido(apellidoPaterno);

  const partesNom = normalizarTextoCURP(nombres).split(' ').filter(Boolean);
  const nombresInv = partesNom.length >= 2
    ? [partesNom[1], partesNom[0], ...partesNom.slice(2)].join(' ')
    : '';
  const nom1Inv = nombresInv ? obtenerInicialNombreCURP(nombresInv) : nom1;

  const apellidosCoinciden = (curp2Pat === pat2) && (curp1Mat === mat1);
  const apellidosInvertidosCoinciden = Boolean(apellidoMaterno) && (curp2Pat === pat2Inv) && (curp1Mat === mat1Inv);
  const nombreCoincide = (curp1Nom === nom1);
  const nombreInvertidoCoincide = Boolean(nombresInv) && (curp1Nom === nom1Inv) && !nombreCoincide;

  if (apellidosCoinciden && nombreCoincide) {
    return {
      estado: 'CONCUERDA',
      concuerda: true,
      sugerirIntercambioApellidos: false,
      sugerirIntercambioNombres: false,
      esperado: esperadoActual,
      mensaje: 'Los apellidos y el nombre concuerdan con la CURP.'
    };
  }

  if (apellidosInvertidosCoinciden) {
    return {
      estado: 'APELLIDOS_INVERTIDOS',
      concuerda: false,
      sugerirIntercambioApellidos: true,
      sugerirIntercambioNombres: nombreInvertidoCoincide,
      esperado: pat2Inv + mat1Inv + (nombreInvertidoCoincide ? nom1Inv : nom1),
      mensaje: `Posible inversión de apellidos: la CURP inicia con "${curp2Pat}${curp1Mat}".`
    };
  }

  if (apellidosCoinciden && nombreInvertidoCoincide) {
    return {
      estado: 'NOMBRES_INVERTIDOS',
      concuerda: false,
      sugerirIntercambioApellidos: false,
      sugerirIntercambioNombres: true,
      esperado: pat2 + mat1 + nom1Inv,
      mensaje: `Revisa el orden de los nombres: la 4ª letra de la CURP es "${curp1Nom}".`
    };
  }

  const hayDosApellidosDistintos =
    normalizarTextoCURP(apellidoPaterno) !== '' &&
    normalizarTextoCURP(apellidoMaterno) !== '' &&
    normalizarTextoCURP(apellidoPaterno) !== normalizarTextoCURP(apellidoMaterno);

  return {
    estado: 'NO_CONCUERDA',
    concuerda: false,
    sugerirIntercambioApellidos: hayDosApellidosDistintos && !apellidosCoinciden,
    sugerirIntercambioNombres: partesNom.length >= 2 && !nombreCoincide,
    esperado: esperadoActual,
    mensaje: `Discrepancia con CURP (${curp4} vs. calculado ${esperadoActual}).`
  };
}

function evaluarRegularidadReingreso_(registroAlumno, payload) {
  const estatusTexto = [
    registroAlumno ? registroAlumno.ESTATUS_VALIDACION : '',
    registroAlumno ? registroAlumno.ESTATUS_DOCUMENTACION : '',
    payload ? payload.estatusAcademico : '',
    payload ? payload.observacionesAcademicas : ''
  ].join(' ').toUpperCase();

  const tieneBajaTemporal =
    estatusTexto.includes('BAJA TEMPORAL') ||
    estatusTexto.includes('BAJA_TEMPORAL') ||
    Boolean(payload && payload.bajaTemporal === true);

  const materiasAdeudadas = Number(
    (payload && payload.materiasAdeudadas !== undefined && payload.materiasAdeudadas !== '')
      ? payload.materiasAdeudadas
      : (registroAlumno && registroAlumno.MATERIAS_ADEUDADAS ? registroAlumno.MATERIAS_ADEUDADAS : 0)
  );

  const excedeMaterias = !isNaN(materiasAdeudadas) && materiasAdeudadas > 4;

  if (tieneBajaTemporal || excedeMaterias) {
    const motivos = [];
    if (tieneBajaTemporal) motivos.push('registro con baja temporal');
    if (excedeMaterias) motivos.push(`más de 4 materias adeudadas (${materiasAdeudadas})`);

    return {
      regular: false,
      motivos: motivos,
      mensaje: 'Tu situación académica requiere atención presencial en la Oficina de Control Escolar (' + motivos.join(' y ') + ').'
    };
  }

  return {
    regular: true,
    motivos: [],
    mensaje: 'Estatus regular verificado para continuar con el proceso de reingreso.'
  };
}

function construirListaDocumentos_(params) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hojaDocs = ss.getSheetByName(HOJAS_SISTEMA.CONFIG_DOCS);
  const hojaFmt = ss.getSheetByName(HOJAS_SISTEMA.CONFIG_FORMATOS);

  const tramite = String(params.tramite || '').toUpperCase();
  const carrera = String(params.carrera || '').trim().toUpperCase();
  const tipoProcedencia = String(params.tipoProcedencia || '').toUpperCase();
  const curpEnBD = Boolean(params.curpEnBD);

  const lista = [];

  if (hojaDocs && hojaDocs.getLastRow() >= 2) {
    const vals = hojaDocs.getDataRange().getValues();
    const headers = vals[0].map(h => String(h).trim());
    const idxDoc = headers.indexOf('DOCUMENTO');
    const idxOrig = headers.indexOf('ORIGINAL');
    const idxCop = headers.indexOf('COPIAS');
    const idxEsp = headers.indexOf('ESPECIFICACIONES');
    const idxCar = headers.indexOf('CARRERAS');

    for (let i = 1; i < vals.length; i++) {
      const docNombre = String(vals[i][idxDoc] || '').trim();
      if (!docNombre) continue;

      const carrerasRestringidas = idxCar >= 0 ? String(vals[i][idxCar] || '').trim().toUpperCase() : '';
      if (carrerasRestringidas && carrera && !carrerasRestringidas.includes(carrera)) {
        continue;
      }

      if (tramite !== 'NUEVO_INGRESO' && docNombre.toUpperCase().includes('CERTIFICADO DE SECUNDARIA')) {
        continue;
      }

      lista.push({
        documento: docNombre,
        original: idxOrig >= 0 ? String(vals[i][idxOrig] || 'No') : 'No',
        copias: idxCop >= 0 ? String(vals[i][idxCop] || '0') : '0',
        especificaciones: idxEsp >= 0 ? String(vals[i][idxEsp] || '') : ''
      });
    }
  }

  if (tramite === 'REINGRESO') {
    lista.unshift({
      documento: 'Historial académico original',
      original: 'Sí',
      copias: '1',
      especificaciones: 'Requerido para trámites de reingreso y validación de avance académico.'
    });
  }

  if (
    (tramite === 'REINSCRIPCION' || tramite === 'REINGRESO') &&
    !curpEnBD &&
    (tipoProcedencia === 'ESTATAL' || tipoProcedencia === 'OTRO_SUBSISTEMA')
  ) {
    lista.unshift({
      documento: 'Convalidación de estudios',
      original: 'Sí',
      copias: '1',
      especificaciones: 'Requerida al provenir de escuela estatal o de otro subsistema educativo.'
    });
  }

  if (hojaFmt && hojaFmt.getLastRow() >= 2) {
    const fVals = hojaFmt.getDataRange().getValues();
    const fHeaders = fVals[0].map(h => String(h).trim());
    const idxFmt = fHeaders.indexOf('FORMATO');
    const idxEnlace = fHeaders.indexOf('ENLACE');
    const idxTram = fHeaders.indexOf('TRAMITE');
    const idxAct = fHeaders.indexOf('ACTIVO');

    for (let i = 1; i < fVals.length; i++) {
      const activo = idxAct >= 0 ? String(fVals[i][idxAct] || '').trim().toUpperCase() : 'SI';
      if (activo !== 'SI') continue;
      const tFmt = idxTram >= 0 ? String(fVals[i][idxTram] || '').trim().toUpperCase() : 'AMBOS';
      const aplica =
        tFmt === 'AMBOS' ||
        (tramite === 'NUEVO_INGRESO' && tFmt.includes('NUEVO')) ||
        ((tramite === 'REINSCRIPCION' || tramite === 'REINGRESO') && tFmt.includes('REINSCRIP'));

      if (aplica && idxFmt >= 0) {
        lista.push({
          documento: String(fVals[i][idxFmt] || '').trim(),
          original: 'Sí',
          copias: '1',
          especificaciones: 'Formato oficial institucional impreso y firmado.',
          enlace: idxEnlace >= 0 ? String(fVals[i][idxEnlace] || '') : ''
        });
      }
    }
  }

  return lista;
}

function leerCatalogoHoja_(nombreHoja) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hoja = ss.getSheetByName(nombreHoja);
  if (!hoja || hoja.getLastRow() < 2) return [];
  const datos = hoja.getDataRange().getValues();
  const headers = datos[0].map(h => String(h).trim());
  return datos.slice(1).map(fila => {
    const obj = {};
    headers.forEach((h, i) => { obj[h] = fila[i]; });
    return obj;
  });
}

function doGet(e) {
  try {
    const p = (e && e.parameter) ? e.parameter : {};
    const action = p.action || 'ping';

    if (action === 'catalogos') {
      return responderJSON({
        ok: true,
        periodos: periodosVigentes_(),
        secundarias: leerCatalogoHoja_(HOJAS_SISTEMA.SECUNDARIAS),
        carreras: leerCatalogoHoja_(HOJAS_SISTEMA.CARRERAS)
      });
    }

    if (action === 'buscar') {
      const clave = String(p.clave || '').trim().toUpperCase();
      if (!clave) return responderJSON({ ok: false, mensaje: 'Ingresa una CURP o matrícula.' });

      const alumno = buscarAlumnoPorClave_(clave);
      const salud = alumno.encontrado ? buscarSaludPorCurp_(alumno.CURP) : null;
      return responderJSON({
        ok: true,
        data: {
          ...alumno,
          salud: salud
        }
      });
    }

    if (action === 'documentos') {
      const docs = construirListaDocumentos_({
        tramite: p.tramite,
        carrera: p.carrera,
        tipoProcedencia: p.tipoProcedencia,
        curpEnBD: p.curpEnBD === 'true'
      });
      return responderJSON({ ok: true, documentos: docs, config: periodosVigentes_() });
    }

    return responderJSON({
      ok: true,
      servicio: 'API Servicios Escolares CBTis 190',
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    return responderJSON({ ok: false, mensaje: 'Error en consulta: ' + err.message });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const payload = JSON.parse(raw);

    const curp = String(payload.curp || '').trim().toUpperCase();
    if (!curp || curp.length !== 18) {
      return responderJSON({ ok: false, mensaje: 'La CURP debe tener exactamente 18 caracteres.' });
    }

    const alumnoExistente = buscarAlumnoPorClave_(curp);
    const tramite = String(payload.tramite || 'NUEVO_INGRESO').toUpperCase();

    if (tramite === 'REINGRESO') {
      const reg = evaluarRegularidadReingreso_(alumnoExistente.encontrado ? alumnoExistente : null, payload);
      if (!reg.regular) {
        return responderJSON({
          ok: false,
          remitirControlEscolar: true,
          mensaje: reg.mensaje
        });
      }
    }

    const validacion = evaluarConcordanciaCURP(
      curp,
      payload.apellidoPaterno,
      payload.apellidoMaterno,
      payload.nombres
    );

    const resultadoAlumno = guardarOActualizarAlumno_({
      ...payload,
      curp: curp,
      alertaConcordanciaCurp: validacion.estado
    });

    const resultadoSalud = guardarOActualizarSalud_({
      ...payload,
      curp: curp
    });

    const documentos = construirListaDocumentos_({
      tramite: tramite,
      carrera: payload.carreraAsignada || payload.opcionCarrera1 || '',
      tipoProcedencia: payload.tipoProcedencia || '',
      curpEnBD: alumnoExistente.encontrado
    });

    return responderJSON({
      ok: true,
      idAlumno: resultadoAlumno.idAlumno,
      idSalud: resultadoSalud.idSalud,
      accion: resultadoAlumno.accion,
      alertaConcordanciaCurp: validacion.estado,
      documentos: documentos,
      comprobante: {
        folio: resultadoAlumno.idAlumno,
        curp: curp,
        nombreOficial: [payload.apellidoPaterno, payload.apellidoMaterno, payload.nombres].filter(Boolean).join(' ').toUpperCase(),
        tramite: tramite,
        semestres: Array.isArray(payload.semestresDestino) ? payload.semestresDestino.join(', ') : (payload.semestreDestino || ''),
        carrera: payload.carreraAsignada || payload.opcionCarrera1 || '',
        escuelaProcedencia: payload.escuelaProcedencia || '',
        tipoSangre: payload.tipoSangre || 'DESCONOCIDO',
        alergias: payload.alergias || 'NINGUNA',
        fechaRegistro: new Date().toLocaleString('es-MX')
      },
      mensaje: `Expediente y datos médicos ${resultadoAlumno.accion === 'ACTUALIZADO' ? 'actualizados' : 'guardados'} (ID: ${resultadoAlumno.idAlumno}).`
    });
  } catch (err) {
    return responderJSON({ ok: false, mensaje: 'No se pudo procesar el registro: ' + err.message });
  } finally {
    lock.releaseLock();
  }
}

function buscarAlumnoPorClave_(clave) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hoja = ss.getSheetByName(HOJAS_SISTEMA.ALUMNOS);
  if (!hoja || hoja.getLastRow() < 2) return { encontrado: false };

  const datos = hoja.getDataRange().getValues();
  const headers = datos[0].map(h => String(h).trim());
  const idxCurp = headers.indexOf('CURP');
  const idxMat = headers.indexOf('MATRICULA_NO_CONTROL');

  for (let i = 1; i < datos.length; i++) {
    const fila = datos[i];
    const vCurp = idxCurp >= 0 ? String(fila[idxCurp] || '').trim().toUpperCase() : '';
    const vMat = idxMat >= 0 ? String(fila[idxMat] || '').trim().toUpperCase() : '';
    if (vCurp === clave || (vMat && vMat === clave)) {
      const obj = { encontrado: true };
      headers.forEach((h, cIdx) => { obj[h] = fila[cIdx]; });
      return obj;
    }
  }
  return { encontrado: false };
}

function buscarSaludPorCurp_(curp) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hoja = ss.getSheetByName(HOJAS_SISTEMA.SALUD);
  if (!hoja || hoja.getLastRow() < 2) return null;

  const datos = hoja.getDataRange().getValues();
  const headers = datos[0].map(h => String(h).trim());
  const idxCurp = headers.indexOf('CURP');
  if (idxCurp < 0) return null;

  for (let i = 1; i < datos.length; i++) {
    if (String(datos[i][idxCurp] || '').trim().toUpperCase() === String(curp).trim().toUpperCase()) {
      const obj = {};
      headers.forEach((h, cIdx) => { obj[h] = datos[i][cIdx]; });
      return obj;
    }
  }
  return null;
}

function guardarOActualizarAlumno_(data) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hoja = ss.getSheetByName(HOJAS_SISTEMA.ALUMNOS);
  if (!hoja) throw new Error('No se encontró la hoja ALUMNOS_EXPEDIENTE.');

  const cfg = leerConfigGeneral_();
  const ahora = new Date();
  const apPat = String(data.apellidoPaterno || '').trim().toUpperCase();
  const apMat = String(data.apellidoMaterno || '').trim().toUpperCase();
  const nom = String(data.nombres || '').trim().toUpperCase();
  const nombreOficial = [apPat, apMat, nom].filter(Boolean).join(' ');

  const semestresStr = Array.isArray(data.semestresDestino) && data.semestresDestino.length
    ? data.semestresDestino.join(', ')
    : String(data.semestreDestino || '');

  const datos = hoja.getDataRange().getValues();
  const headers = datos[0].map(h => String(h).trim());
  const idxCurp = headers.indexOf('CURP');
  const idxId = headers.indexOf('ID_ALUMNO');

  let filaExistente = -1;
  let idAlumno = '';

  for (let i = 1; i < datos.length; i++) {
    const vCurp = idxCurp >= 0 ? String(datos[i][idxCurp] || '').trim().toUpperCase() : '';
    if (vCurp === data.curp) {
      filaExistente = i + 1;
      idAlumno = idxId >= 0 ? String(datos[i][idxId] || '').trim() : '';
      break;
    }
  }

  if (!idAlumno) {
    idAlumno = 'ALU-' + String(Math.max(datos.length, 1)).padStart(4, '0');
  }

  const mapa = {
    'ID_ALUMNO': idAlumno,
    'MATRICULA_NO_CONTROL': String(data.matricula || '').trim().toUpperCase(),
    'CURP': data.curp,
    'ETAPA_PROCESO': data.etapaProceso || 'Preinscrito / Ficha',
    'ESTATUS_VALIDACION': 'Pendiente revisión',
    'ALERTA_CONCORDANCIA_CURP': data.alertaConcordanciaCurp || 'PENDIENTE',
    'ESTATUS_DOCUMENTACION': 'Pendiente entrega',
    'APELLIDO_PATERNO': apPat,
    'APELLIDO_MATERNO': apMat,
    'NOMBRE_S': nom,
    'NOMBRE_COMPLETO_OFICIAL': nombreOficial,
    'NOMBRE_ELEGIDO': String(data.nombreElegido || '').trim().toUpperCase(),
    'SEMESTRE_ACTUAL': semestresStr || String(data.semestreActual || '1°'),
    'TURNO': String(data.turno || '').trim().toUpperCase(),
    'CARRERA_ASIGNADA': String(data.carreraAsignada || data.opcionCarrera1 || '').trim().toUpperCase(),
    'OPCION_CARRERA_1': String(data.opcionCarrera1 || '').trim().toUpperCase(),
    'OPCION_CARRERA_2': String(data.opcionCarrera2 || '').trim().toUpperCase(),
    'OPCION_CARRERA_3': String(data.opcionCarrera3 || '').trim().toUpperCase(),
    'NOMBRE_SECUNDARIA_CAPTURADO': String(data.escuelaProcedencia || '').trim().toUpperCase(),
    'CORREO_ALUMNO': String(data.correoAlumno || '').trim().toLowerCase(),
    'TEL_ALUMNO_10D': String(data.telAlumno || '').trim(),
    'NOMBRE_TUTOR_1': String(data.nombreTutor || '').trim().toUpperCase(),
    'PARENTESCO_TUTOR_1': String(data.parentescoTutor || 'TUTOR').trim().toUpperCase(),
    'TEL_TUTOR_1_10D': String(data.telTutor || '').trim(),
    'CORREO_TUTOR_1': String(data.correoTutor || '').trim().toLowerCase(),
    'ULTIMA_ACTUALIZACION': ahora,
    'PERIODO_ULTIMA_INSCRIPCION': cfg.PERIODO_REINSCRIPCION || ''
  };

  if (filaExistente > 0) {
    headers.forEach((h, idx) => {
      if (Object.prototype.hasOwnProperty.call(mapa, h) && mapa[h] !== '') {
        hoja.getRange(filaExistente, idx + 1).setValue(mapa[h]);
      }
    });
    return { idAlumno: idAlumno, accion: 'ACTUALIZADO' };
  } else {
    mapa['FECHA_REGISTRO'] = ahora;
    const filaNueva = headers.map(h => Object.prototype.hasOwnProperty.call(mapa, h) ? mapa[h] : '');
    hoja.appendRow(filaNueva);
    return { idAlumno: idAlumno, accion: 'CREADO' };
  }
}

function guardarOActualizarSalud_(data) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hoja = ss.getSheetByName(HOJAS_SISTEMA.SALUD);
  if (!hoja) return { idSalud: '' };

  const cfg = leerConfigGeneral_();
  const ahora = new Date();
  const datos = hoja.getDataRange().getValues();
  const headers = datos[0].map(h => String(h).trim());
  const idxCurp = headers.indexOf('CURP');
  const idxId = headers.indexOf('ID_SALUD');

  let filaExistente = -1;
  let idSalud = '';

  for (let i = 1; i < datos.length; i++) {
    if (idxCurp >= 0 && String(datos[i][idxCurp] || '').trim().toUpperCase() === data.curp) {
      filaExistente = i + 1;
      idSalud = idxId >= 0 ? String(datos[i][idxId] || '').trim() : '';
      break;
    }
  }

  if (!idSalud) {
    idSalud = 'SAL-' + String(Math.max(datos.length, 1)).padStart(4, '0');
  }

  const nombreAlumno = [data.apellidoPaterno, data.apellidoMaterno, data.nombres].filter(Boolean).join(' ').trim().toUpperCase();
  const tieneCondicion = (data.enfermedadesCronicas && String(data.enfermedadesCronicas).toUpperCase() !== 'NINGUNA') ||
    (data.alergias && String(data.alergias).toUpperCase() !== 'NINGUNA');

  const mapa = {
    'ID_SALUD': idSalud,
    'CURP': data.curp,
    'CICLO_ACTUALIZACION': cfg.PERIODO_REINSCRIPCION || '2026-2027-2',
    'FECHA_ACTUALIZACION': ahora,
    'CONTACTO_EMERG_1_NOMBRE': String(data.nombreTutor || '').trim().toUpperCase(),
    'CONTACTO_EMERG_1_PARENTESCO': String(data.parentescoTutor || 'TUTOR').trim().toUpperCase(),
    'CONTACTO_EMERG_1_TEL_10D': String(data.telTutor || '').trim(),
    'CONTACTO_EMERG_2_NOMBRE': String(data.contactoEmerg2Nombre || '').trim().toUpperCase(),
    'CONTACTO_EMERG_2_PARENTESCO': String(data.contactoEmerg2Parentesco || '').trim().toUpperCase(),
    'CONTACTO_EMERG_2_TEL_10D': String(data.contactoEmerg2Tel || '').trim(),
    'TIENE_CONDICION_MEDICA': tieneCondicion ? 'Sí' : 'No',
    'ENFERMEDADES_CRONICAS': String(data.enfermedadesCronicas || 'NINGUNA').trim().toUpperCase(),
    'ALERGIAS': String(data.alergias || 'NINGUNA').trim().toUpperCase(),
    'MEDICAMENTOS_USO_REGULAR': String(data.medicamentosUsoRegular || 'NINGUNO').trim().toUpperCase(),
    'RESTRICCIONES_MEDICAS': String(data.restriccionesMedicas || 'NINGUNA').trim().toUpperCase(),
    'DISCAPACIDAD_CONDICION_NEURO': String(data.discapacidadCondicion || 'NINGUNA').trim().toUpperCase(),
    'TIPO_SANGRE': String(data.tipoSangre || 'DESCONOCIDO').trim().toUpperCase(),
    'INSTITUCION_AFILIACION': String(data.institucionSalud || 'IMSS-BIENESTAR').trim().toUpperCase(),
    'NO_AFILIACION': String(data.noAfiliacion || 'NO TIENE').trim().toUpperCase(),
    'HOSPITAL_ATENCION_ALTERNA': String(data.hospitalAlterno || 'NINGUNO').trim().toUpperCase(),
    'CONSENTIMIENTO_DATOS_PERSONALES': 'SÍ',
    'CONSENTIMIENTO_ATENCION_EMERGENCIA': 'SÍ',
    'NOMBRE_FIRMANTE_TUTOR': String(data.nombreTutor || '').trim().toUpperCase(),
    'NOMBRE_FIRMANTE_ALUMNO': nombreAlumno
  };

  if (filaExistente > 0) {
    headers.forEach((h, idx) => {
      if (Object.prototype.hasOwnProperty.call(mapa, h)) {
        hoja.getRange(filaExistente, idx + 1).setValue(mapa[h]);
      }
    });
  } else {
    hoja.appendRow(headers.map(h => Object.prototype.hasOwnProperty.call(mapa, h) ? mapa[h] : ''));
  }

  return { idSalud: idSalud };
}

function responderJSON(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
