const HOJAS_SISTEMA = {
  ALUMNOS: 'ALUMNOS_EXPEDIENTE',
  SALUD: 'SALUD_EMERGENCIAS',
  CITAS: 'CITAS_PREINSCRIPCION',
  SECUNDARIAS: 'CAT_SECUNDARIAS',
  BACHILLERATOS: 'CAT_BACHILLERATOS',
  BECAS: 'CAT_BECAS',
  CARRERAS: 'CAT_CARRERAS',
  CONFIG_GENERAL: 'CONFIG_GENERAL',
  CONFIG_DOCS: 'CONFIG_DOCUMENTOS',
  CONFIG_FORMATOS: 'CONFIG_FORMATOS',
  INSCRIPCIONES: 'INSCRIPCIONES_PERIODO'
};

// Lista cerrada de trámites; el servidor rechaza cualquier otro.
const TRAMITES_VALIDOS = ['NUEVO_INGRESO', 'REINSCRIPCION', 'REINGRESO'];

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

/**
 * Semestres a los que se reinscribe en el periodo vigente, según el último dígito
 * de PERIODO_REINSCRIPCION: -2 (febrero–julio) → 2, 4, 6; -1 (agosto–enero) → 3, 5.
 */
function semestresReinscripcion_() {
  const pp = partirPeriodo_(leerConfigGeneral_().PERIODO_REINSCRIPCION);
  if (pp.semestreDelCiclo === '2') return [2, 4, 6];
  if (pp.semestreDelCiclo === '1') return [3, 5];
  return [];
}

/**
 * Semestre al que se reinscribe un alumno.
 * SEMESTRE_ACTUAL puede guardar ya el semestre destino (lo escribe guardarOActualizarAlumno_),
 * así que si el valor ya está en la lista del periodo se respeta tal cual.
 * Pendiente (D.25): tomarlo de INSCRIPCIONES_PERIODO.
 */
function siguienteSemestre_(semActual) {
  const n = parseInt(semActual, 10) || 0;
  const lista = semestresReinscripcion_();
  if (lista.indexOf(n) >= 0) return n;
  if (lista.indexOf(n + 1) >= 0) return n + 1;
  const mayor = lista.filter(s => s > n)[0];
  return mayor || (n + 1);
}

/** Busca la carrera en CAT_CARRERAS (sin acentos ni mayúsculas) y regresa su nombre oficial, o '' si no existe. */
function carreraValida_(carrera) {
  const k = cyc_norm_(carrera);
  if (!k) return '';
  const catalogo = leerCatalogoHoja_(HOJAS_SISTEMA.CARRERAS);
  if (!catalogo.length) return String(carrera).trim().toUpperCase(); // sin catálogo cargado no se puede validar contra él
  const fila = catalogo.filter(c => cyc_norm_(c.NOMBRE_CARRERA) === k)[0];
  return fila ? String(fila.NOMBRE_CARRERA).trim().toUpperCase() : '';
}

/*
 * Fecha de nacimiento, edad, sexo y entidad a partir de la CURP.
 * La misma lógica está en app.js (datosDeCurp), que solo la muestra para confirmar.
 * Si cambias una, cambia la otra.
 */
const ENTIDADES_CURP = {
  AS: 'AGUASCALIENTES', BC: 'BAJA CALIFORNIA', BS: 'BAJA CALIFORNIA SUR', CC: 'CAMPECHE', CL: 'COAHUILA',
  CM: 'COLIMA', CS: 'CHIAPAS', CH: 'CHIHUAHUA', DF: 'CIUDAD DE MÉXICO', DG: 'DURANGO', GT: 'GUANAJUATO',
  GR: 'GUERRERO', HG: 'HIDALGO', JC: 'JALISCO', MC: 'ESTADO DE MÉXICO', MN: 'MICHOACÁN', MS: 'MORELOS',
  NT: 'NAYARIT', NL: 'NUEVO LEÓN', OC: 'OAXACA', PL: 'PUEBLA', QT: 'QUERÉTARO', QR: 'QUINTANA ROO',
  SP: 'SAN LUIS POTOSÍ', SL: 'SINALOA', SR: 'SONORA', TC: 'TABASCO', TS: 'TAMAULIPAS', TL: 'TLAXCALA',
  VZ: 'VERACRUZ', YN: 'YUCATÁN', ZS: 'ZACATECAS', NE: 'NACIDO(A) EN EL EXTRANJERO'
};
const SEXOS_CURP = { H: 'HOMBRE', M: 'MUJER', X: 'NO BINARIO' };
// Clave INEGI del estado (01–32) para cada código de entidad de la CURP; los códigos van en el orden de INEGI.
const CLAVE_ESTADO_CURP = Object.keys(ENTIDADES_CURP).filter(k => k !== 'NE')
  .reduce((o, k, i) => { o[k] = String(i + 1).padStart(2, '0'); return o; }, {});

function datosDeCurp_(curp) {
  const c = String(curp || '').toUpperCase();
  if (!/^[A-Z]{4}\d{6}[HMX][A-Z]{5}[A-Z\d]\d$/.test(c)) return null;
  const anio = (/\d/.test(c.charAt(16)) ? 1900 : 2000) + Number(c.slice(4, 6));
  const mes = Number(c.slice(6, 8));
  const dia = Number(c.slice(8, 10));
  const fecha = new Date(anio, mes - 1, dia);
  if (fecha.getMonth() !== mes - 1 || fecha.getDate() !== dia) return null;
  const hoy = new Date();
  let edad = hoy.getFullYear() - anio;
  if (hoy.getMonth() < mes - 1 || (hoy.getMonth() === mes - 1 && hoy.getDate() < dia)) edad--;
  return {
    fecha: fecha,
    edad: edad,
    sexo: SEXOS_CURP[c.charAt(10)] || '',
    entidad: ENTIDADES_CURP[c.slice(11, 13)] || '',
    claveEstado: CLAVE_ESTADO_CURP[c.slice(11, 13)] || '' // vacío si nació en el extranjero
  };
}

/**
 * ¿La CURP ya hizo este trámite?
 *   Primero se busca en INSCRIPCIONES_PERIODO una fila con esa CURP y el periodo del trámite (no cancelada).
 *   Además, para registros anteriores a esa pestaña:
 *   Nuevo ingreso: basta con que exista el registro.
 *   Reinscripción y reingreso: el registro existe y su último periodo es el periodo de reinscripción vigente
 *   (los alumnos de periodos anteriores sí pueden reinscribirse).
 */
function yaTieneTramite_(alumno, tramite, curp) {
  if (curp && buscarInscripcionPeriodo_(curp, periodoDeTramite_(tramite))) return true;
  if (!alumno || !alumno.encontrado) return false;
  if (tramite === 'NUEVO_INGRESO') return true;
  const vigente = String(leerConfigGeneral_().PERIODO_REINSCRIPCION || '').trim();
  return Boolean(vigente) && String(alumno.PERIODO_ULTIMA_INSCRIPCION || '').trim() === vigente;
}

/** Busca la secundaria por ID_SECUNDARIA en CAT_SECUNDARIAS. */
function secundariaPorId_(id) {
  const k = String(id || '').trim().toUpperCase();
  if (!k) return null;
  return leerCatalogoHoja_(HOJAS_SISTEMA.SECUNDARIAS).filter(s => String(s.ID_SECUNDARIA || '').trim().toUpperCase() === k)[0] || null;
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

/**
 * Lista de documentos y formatos para la página pública (action=documentos y doPost).
 * Usa los mismos filtros que el comprobante y el paquete de formatos:
 *   documentos → cyc_documentosDe_ (CONFIG_DOCUMENTOS, columnas CARRERAS y TRAMITES)
 *   formatos   → pf_plantillasDe_  (CONFIG_FORMATOS, por trámite y CARRERAS)
 * Así el Acuerdo de Enfermería solo aparece en Enfermería General.
 */
function construirListaDocumentos_(params) {
  const tramite = cyc_tramite_(params.tramite) || 'NUEVO_INGRESO';
  const carrera = String(params.carrera || '').trim().toUpperCase();
  const reins = tramite !== 'NUEVO_INGRESO';
  const info = {
    tramite: tramite,
    // Solo un reingreso puede venir de otra escuela; la reinscripción es siempre de alumnos de este plantel.
    otraEscuela: tramite === 'REINGRESO' && Boolean(params.otraEscuela),
    tipoProcedencia: String(params.tipoProcedencia || '').toUpperCase()
  };

  // CONFIG_DOCUMENTOS filtrado por carrera y trámite (columna TRAMITES); incluye la convalidación si aplica.
  const lista = [];
  cyc_documentosDe_(carrera, info).forEach(d => {
    const docNombre = String(d.DOCUMENTO || '').trim();
    if (!docNombre) return;
    const item = {
      documento: docNombre,
      original: String(d.ORIGINAL || 'No'),
      copias: String(d.COPIAS || '0'),
      especificaciones: String(d.ESPECIFICACIONES || '')
    };
    const enlace = String(d.ENLACE_FORMATO || '').trim();
    if (enlace) item.enlace = enlace;
    lista.push(item);
  });

  const d = { reins: reins, carrera: carrera, tramite: tramite };
  const plantillas = pf_plantillasDe_(d);
  const formatos = plantillas.length
    ? plantillas.map(r => ({
      nombre: String(r.FORMATO || '').replace(/^\d+\s*/, '').trim(),
      enlace: String(r.ENLACE || '').trim()
    }))
    : pf_listaFormatos_(d).map(t => ({ nombre: t.replace(/\s*\(.*\)$/, ''), enlace: '' })); // aún no hay plantillas: mismos nombres que el PDF

  formatos.forEach(f => {
    if (!f.nombre) return;
    lista.push({
      documento: f.nombre,
      original: 'Sí',
      copias: '1',
      especificaciones: 'Formato oficial institucional impreso y firmado.',
      enlace: f.enlace
    });
  });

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
        semestresReinscripcion: semestresReinscripcion_(),
        secundarias: leerCatalogoHoja_(HOJAS_SISTEMA.SECUNDARIAS),
        bachilleratos: leerCatalogoHoja_(HOJAS_SISTEMA.BACHILLERATOS),
        becas: leerCatalogoHoja_(HOJAS_SISTEMA.BECAS),
        carreras: leerCatalogoHoja_(HOJAS_SISTEMA.CARRERAS)
      });
    }

    if (action === 'buscar') {
      const clave = String(p.clave || '').trim().toUpperCase();
      if (!clave) return responderJSON({ ok: false, mensaje: 'Ingresa una CURP o matrícula.' });

      const alumno = buscarAlumnoPorClave_(clave);
      const salud = alumno.encontrado ? buscarSaludPorCurp_(alumno.CURP) : null;
      // Matrícula oficial vigente (MATRICULA_REFERENCIA): solo identificación, semestre, turno y carrera.
      const ref = typeof estaEnMatricula_ === 'function' ? estaEnMatricula_(clave) : null;
      const matricula = ref ? {
        MATRICULA: String(ref.MATRICULA || ''), APELLIDO_PATERNO: String(ref.APELLIDO_PATERNO || ''),
        APELLIDO_MATERNO: String(ref.APELLIDO_MATERNO || ''), NOMBRE_S: String(ref.NOMBRE_S || ''),
        SEMESTRE: String(ref.SEMESTRE || ''), TURNO: String(ref.TURNO || ''), CARRERA: String(ref.CARRERA || '')
      } : null;
      return responderJSON({
        ok: true,
        data: {
          ...alumno,
          salud: salud,
          matricula: matricula
        }
      });
    }

    if (action === 'documentos') {
      const carrera = carreraValida_(p.carrera);
      const docs = construirListaDocumentos_({
        tramite: p.tramite,
        carrera: carrera,
        tipoProcedencia: p.tipoProcedencia,
        otraEscuela: p.otraEscuela === 'true'
      });
      const resp = { ok: true, documentos: docs, config: periodosVigentes_() };
      if (!carrera) {
        resp.faltaEspecialidad = true;
        resp.mensaje = 'Elige tu especialidad para ver la lista completa de documentos.';
      }
      return responderJSON(resp);
    }

    // Catálogo INEGI (CatalogoInegi.gs): sin datos personales.
    if (action === 'municipios') {
      return responderJSON({ ok: true, municipios: municipiosDe_(p.estado) });
    }
    if (action === 'localidades') {
      return responderJSON({ ok: true, localidades: localidadesDe_(p.estado, p.municipio) });
    }

    if (action === 'disponibilidad') {
      // Solo días, horarios y lugares libres; no regresa datos personales.
      return responderJSON({ ok: true, dias: getDisponibilidad() });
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

/**
 * Guarda el expediente. Si el envío trae cita: { fecha: 'AAAA-MM-DD', horario: '09:00 a 10:00 hrs' },
 * la aparta con cupo. Al final genera el comprobante de ficha en PDF y lo regresa en la respuesta.
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  let r;
  try {
    lock.waitLock(15000);
    r = guardarRegistroConCandado_(e);
  } catch (err) {
    return responderJSON({ ok: false, mensaje: 'No se pudo procesar el registro: ' + err.message });
  } finally {
    lock.releaseLock();
  }
  if (!r.ok) return responderJSON(r);

  // El comprobante tarda unos segundos (Doc → PDF → correo): se genera ya sin el candado.
  try {
    const comp = generarComprobante(r.comprobante.curp, {
      tramite: r.comprobante.tramite,
      otraEscuela: r.comprobante.otraEscuela,
      tipoProcedencia: r.comprobante.tipoProcedencia
    });
    if (comp.ok) {
      r.comprobante.pdfBase64 = comp.pdfBase64;
      r.comprobante.nombreArchivo = comp.nombreArchivo;
      r.comprobante.enviadoA = comp.enviadoA;
      if (comp.cita) r.comprobante.cita = comp.cita;
    } else {
      r.comprobante.error = comp.error || 'No se pudo generar el comprobante en PDF.';
    }
  } catch (err) {
    r.comprobante.error = 'No se pudo generar el comprobante en PDF: ' + err.message;
  }
  return responderJSON(r);
}

/** Parte de doPost que escribe en la hoja. Debe llamarse con el candado del script tomado. */
function guardarRegistroConCandado_(e) {
  const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
  const payload = JSON.parse(raw);

  const curp = String(payload.curp || '').trim().toUpperCase();
  if (!curp || curp.length !== 18) {
    return { ok: false, mensaje: 'La CURP debe tener exactamente 18 caracteres.' };
  }

  const alumnoExistente = buscarAlumnoPorClave_(curp);
  const tramite = String(payload.tramite || 'NUEVO_INGRESO').toUpperCase();
  if (TRAMITES_VALIDOS.indexOf(tramite) < 0) {
    return { ok: false, mensaje: 'Trámite no válido. Recarga la página e intenta de nuevo.' };
  }
  const nuevo = tramite === 'NUEVO_INGRESO';
  const enMatricula = typeof estaEnMatricula_ === 'function' ? estaEnMatricula_(curp) : null;

  // Especialidad. En reinscripción y reingreso, la de la matrícula oficial prevalece sobre la elegida.
  // En nuevo ingreso se guardan las 3 opciones y CARRERA_ASIGNADA queda vacía hasta que Control Escolar asigne.
  const deMatricula = !nuevo && enMatricula ? carreraValida_(enMatricula.CARRERA) : '';
  const carrera = deMatricula || carreraValida_(payload.carreraAsignada || payload.opcionCarrera1);
  if (!carrera) {
    return { ok: false, faltaEspecialidad: true, mensaje: 'Elige una especialidad de la lista. Es obligatoria para continuar.' };
  }
  const opcion2 = nuevo ? carreraValida_(payload.opcionCarrera2) : '';
  const opcion3 = nuevo ? carreraValida_(payload.opcionCarrera3) : '';

  // Solo un reingreso puede venir de otra escuela: no está en esta base ni en la matrícula y dijo que no estudió aquí.
  const otraEscuela = tramite === 'REINGRESO' && !alumnoExistente.encontrado && !enMatricula && payload.estudioAqui !== true;

  // CONALEP es un subsistema separado: sus alumnos entran por nuevo ingreso (misma regla en app.js).
  const procedencia = String(payload.tipoProcedencia || '') + ' ' + String(payload.escuelaProcedencia || '');
  if (otraEscuela && /CONALEP/i.test(procedencia)) {
    return { ok: false, mensaje: 'Los alumnos de CONALEP deben tramitar Nuevo ingreso.' };
  }

  // Tres contactos de emergencia obligatorios (misma regla en app.js).
  const errContactos = validarContactos_(payload);
  if (errContactos) return { ok: false, mensaje: errContactos };

  // Un registro existente no se sobrescribe desde el formulario público (regla 3 de privacidad).
  if (yaTieneTramite_(alumnoExistente, tramite, curp)) {
    const ficha = String(alumnoExistente.NO_FICHA || '').trim();
    return {
      ok: false,
      yaRegistrado: true,
      noFicha: ficha,
      mensaje: (ficha ? 'Ya tienes la ficha ' + ficha + '. ' : 'Ya tienes un registro en este periodo. ') +
        'Para cualquier cambio acude a la Ventanilla de Servicios Escolares.'
    };
  }

  if (tramite === 'REINGRESO') {
    const reg = evaluarRegularidadReingreso_(alumnoExistente.encontrado ? alumnoExistente : null, payload);
    if (!reg.regular) {
      return { ok: false, remitirControlEscolar: true, mensaje: reg.mensaje };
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
    carreraAsignada: nuevo ? '' : carrera,
    opcionCarrera1: carrera,
    opcionCarrera2: opcion2,
    opcionCarrera3: opcion3,
    matricula: String(payload.matricula || (enMatricula && enMatricula.MATRICULA) || ''),
    alertaConcordanciaCurp: validacion.estado
  });

  const resultadoSalud = guardarOActualizarSalud_({
    ...payload,
    curp: curp
  });

  // Matrícula del periodo: una fila por trámite en INSCRIPCIONES_PERIODO (PREINSCRITO hasta que ventanilla confirme).
  try {
    registrarInscripcionPeriodo_({
      ...payload,
      curp: curp,
      tramite: tramite,
      carrera: carrera,
      noFicha: resultadoAlumno.noFicha,
      nombreOficial: [payload.apellidoPaterno, payload.apellidoMaterno, payload.nombres]
        .map(x => String(x || '').trim()).filter(Boolean).join(' ').toUpperCase()
    });
  } catch (err) {
    // El expediente ya quedó guardado; se registra el error para revisarlo en Ejecuciones.
    console.error('INSCRIPCIONES_PERIODO: ' + err);
  }

  let cita = null;
  let avisoCita = '';
  if (payload.cita && payload.cita.fecha && payload.cita.horario) {
    const rc = reservarCitaSinLock_(curp, payload.cita.fecha, payload.cita.horario);
    if (rc.ok) cita = { id: rc.id, fecha: rc.fecha, horario: rc.horario };
    else avisoCita = rc.error;
  }

  const documentos = construirListaDocumentos_({
    tramite: tramite,
    carrera: carrera,
    tipoProcedencia: payload.tipoProcedencia || '',
    otraEscuela: otraEscuela
  });

  const noFicha = resultadoAlumno.noFicha;
  const verbo = resultadoAlumno.accion === 'ACTUALIZADO' ? 'actualizados' : 'guardados';
  const resp = {
    ok: true,
    idAlumno: resultadoAlumno.idAlumno,
    noFicha: noFicha,
    idSalud: resultadoSalud.idSalud,
    accion: resultadoAlumno.accion,
    alertaConcordanciaCurp: validacion.estado,
    documentos: documentos,
    cita: cita,
    comprobante: {
      folio: noFicha,
      curp: curp,
      otraEscuela: otraEscuela,
      tipoProcedencia: payload.tipoProcedencia || '',
      nombreOficial: [payload.apellidoPaterno, payload.apellidoMaterno, payload.nombres].filter(Boolean).join(' ').toUpperCase(),
      tramite: tramite,
      semestres: Array.isArray(payload.semestresDestino) ? payload.semestresDestino.join(', ') : (payload.semestreDestino || ''),
      carrera: carrera,
      escuelaProcedencia: payload.escuelaProcedencia || '',
      tipoSangre: payload.tipoSangre || 'DESCONOCIDO',
      alergias: payload.alergias || 'NINGUNA',
      fechaRegistro: new Date().toLocaleString('es-MX')
    },
    mensaje: `Expediente y datos médicos ${verbo}. Número de ficha: ${noFicha}.`
  };
  if (avisoCita) {
    resp.avisoCita = avisoCita;
    resp.mensaje += ' No se pudo apartar la cita: ' + avisoCita;
  }
  return resp;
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

  const idxFicha = headers.indexOf('NO_FICHA');
  if (idxFicha < 0) throw new Error('Falta la columna NO_FICHA en ALUMNOS_EXPEDIENTE. Agrégala para poder asignar el número de ficha.');

  let filaExistente = -1;
  let idAlumno = '';
  let noFicha = '';

  for (let i = 1; i < datos.length; i++) {
    const vCurp = idxCurp >= 0 ? String(datos[i][idxCurp] || '').trim().toUpperCase() : '';
    if (vCurp === data.curp) {
      filaExistente = i + 1;
      idAlumno = idxId >= 0 ? String(datos[i][idxId] || '').trim() : '';
      noFicha = String(datos[i][idxFicha] || '').trim();
      break;
    }
  }

  // Número de ficha: único número que ve el aspirante (ID_ALUMNO queda como ID interno).
  // Consecutivo de 4 dígitos, máximo + 1; se asigna en los tres trámites y no cambia si ya existe.
  if (!noFicha) {
    const maximo = datos.slice(1).reduce((mx, fila) => {
      const n = parseInt(String(fila[idxFicha] || '').replace(/\D/g, ''), 10) || 0;
      return n > mx ? n : mx;
    }, 0);
    noFicha = String(maximo + 1).padStart(4, '0');
  }

  if (!idAlumno) {
    idAlumno = 'ALU-' + String(Math.max(datos.length, 1)).padStart(4, '0');
  }

  const dc = datosDeCurp_(data.curp) || {};
  const sec = secundariaPorId_(data.idSecundaria) || {};
  const promedio = Number(data.promedioSecundaria);
  const siNo = v => v === true ? 'SÍ' : (v === false ? 'NO' : '');

  // Datos para SISEEMS. Las claves INEGI se validan contra el catálogo; si no están, se guarda el nombre escrito.
  const digitos = (v, n) => { const t = String(v || '').replace(/\D/g, ''); return t.length === n ? t : ''; };
  const estadoNac = dc.claveEstado || '';
  const munNac = digitos(data.claveMunicipioNac, 3);
  const nombreMunNac = (estadoNac && munNac && nombreMunicipio_(estadoNac, munNac)) || '';
  const estadoVive = digitos(data.claveEstadoVive, 2);
  const munVive = digitos(data.claveMunicipioVive, 3);
  const nombreMunVive = (estadoVive && munVive && nombreMunicipio_(estadoVive, munVive)) || '';
  const locVive = digitos(data.claveLocalidadVive, 4);
  const nombreLocVive = (nombreMunVive && locVive && nombreLocalidad_(estadoVive, munVive, locVive)) || '';
  const cp = digitos(data.cp, 5);
  const municipioTexto = nombreMunVive || String(data.municipioVive || '').trim().toUpperCase();
  const estadoTexto = INEGI_ESTADOS[estadoVive] || '';
  const cpMunicipioEstado = [cp, municipioTexto, estadoTexto].filter(Boolean).join(', ') || String(data.cpMunicipioEstado || '').trim().toUpperCase();
  const txt = v => v ? "'" + v : ''; // con apóstrofo: Sheets guarda texto y conserva los ceros (028, 0001)
  const ESTADOS_CIVILES = ['SOLTERO', 'CASADO', 'UNION_LIBRE', 'OTRO'];
  const estadoCivil = ESTADOS_CIVILES.indexOf(String(data.estadoCivil || '').toUpperCase()) >= 0 ? String(data.estadoCivil).toUpperCase() : '';

  const mapa = {
    'ID_ALUMNO': idAlumno,
    'NO_FICHA': "'" + noFicha, // con apóstrofo para que Sheets lo guarde como texto y conserve los ceros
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
    'CARRERA_ASIGNADA': String(data.carreraAsignada || '').trim().toUpperCase(), // nuevo ingreso: la asigna Control Escolar
    'OPCION_CARRERA_1': String(data.opcionCarrera1 || '').trim().toUpperCase(),
    'OPCION_CARRERA_2': String(data.opcionCarrera2 || '').trim().toUpperCase(),
    'OPCION_CARRERA_3': String(data.opcionCarrera3 || '').trim().toUpperCase(),
    'NOMBRE_SECUNDARIA_CAPTURADO': String(data.escuelaProcedencia || '').trim().toUpperCase(),
    'TIENE_BECA': data.tieneBeca === true ? 'SÍ' : (data.tieneBeca === false ? 'NO' : ''),
    'NOMBRE_BECA': data.tieneBeca === true ? String(data.nombreBeca || '').trim().toUpperCase() : (data.tieneBeca === false ? 'NINGUNA' : ''),
    'FECHA_NACIMIENTO': dc.fecha || '',
    'EDAD_ACTUAL': dc.edad == null ? '' : dc.edad,
    'SEXO_CURP': dc.sexo || '',
    'ENTIDAD_NACIMIENTO': dc.entidad || '',
    'ID_SECUNDARIA': String(sec.ID_SECUNDARIA || '').trim(),
    'CCT_SECUNDARIA': String(sec.CCT || '').trim().toUpperCase(), // primera columna del layout de SISEEMS
    'TIPO_SECUNDARIA': String(sec.TIPO_SECUNDARIA || '').trim().toUpperCase(),
    'SOSTENIMIENTO_SECUNDARIA': String(sec.SOSTENIMIENTO || '').trim().toUpperCase(),
    'PROMEDIO_SECUNDARIA': promedio >= 6 && promedio <= 10 ? Math.round(promedio * 100) / 100 : '',
    'CALLE_NUMERO_ALUMNO': String(data.calleNumero || '').trim().toUpperCase(),
    'COLONIA_FRACC_ALUMNO': String(data.coloniaFracc || '').trim().toUpperCase(),
    'CP_MUNICIPIO_ESTADO_ALUMNO': cpMunicipioEstado,
    'ESTADO_CIVIL': estadoCivil,
    'CLAVE_ESTADO_NAC': txt(estadoNac),
    'CLAVE_MUNICIPIO_NAC': txt(nombreMunNac ? munNac : ''),
    'MUNICIPIO_NACIMIENTO': nombreMunNac || String(data.municipioNacimiento || '').trim().toUpperCase(),
    'CLAVE_ESTADO_VIVE': txt(estadoTexto ? estadoVive : ''),
    'CLAVE_MUNICIPIO_VIVE': txt(nombreMunVive ? munVive : ''),
    'MUNICIPIO_VIVE': municipioTexto,
    'CLAVE_LOCALIDAD_VIVE': txt(nombreLocVive ? locVive : ''),
    'LOCALIDAD_VIVE': nombreLocVive || String(data.localidadVive || '').trim().toUpperCase(),
    'CP_ALUMNO': txt(cp),
    'TEL_CASA_10D': txt(digitos(data.telCasa, 10)),
    'NSS': txt(digitos(data.nss, 11)),
    'MISMA_DIRECCION_TUTOR': siNo(data.mismaDireccionTutor),
    'DIRECCION_TUTOR_1': data.mismaDireccionTutor === true
      ? [data.calleNumero, data.coloniaFracc, cpMunicipioEstado].filter(Boolean).join(', ').toUpperCase()
      : String(data.direccionTutor || '').trim().toUpperCase(),
    'CORREO_ALUMNO': String(data.correoAlumno || '').trim().toLowerCase(),
    'TEL_ALUMNO_10D': String(data.telAlumno || '').trim(),
    'NOMBRE_TUTOR_1': String(data.nombreTutor || '').trim().toUpperCase(),
    'PARENTESCO_TUTOR_1': String(data.parentescoTutor || 'TUTOR').trim().toUpperCase(),
    'TEL_TUTOR_1_10D': String(data.telTutor || '').trim(),
    'CORREO_TUTOR_1': String(data.correoTutor || '').trim().toLowerCase(),
    'ULTIMA_ACTUALIZACION': ahora,
    'PERIODO_ULTIMA_INSCRIPCION': String(data.tramite || '').toUpperCase() === 'NUEVO_INGRESO'
      ? (cfg.PERIODO_NUEVO_INGRESO || '')
      : (cfg.PERIODO_REINSCRIPCION || '')
  };

  if (filaExistente > 0) {
    headers.forEach((h, idx) => {
      if (Object.prototype.hasOwnProperty.call(mapa, h) && mapa[h] !== '') {
        hoja.getRange(filaExistente, idx + 1).setValue(mapa[h]);
      }
    });
    return { idAlumno: idAlumno, noFicha: noFicha, accion: 'ACTUALIZADO' };
  } else {
    mapa['FECHA_REGISTRO'] = ahora;
    const filaNueva = headers.map(h => Object.prototype.hasOwnProperty.call(mapa, h) ? mapa[h] : '');
    hoja.appendRow(filaNueva);
    return { idAlumno: idAlumno, noFicha: noFicha, accion: 'CREADO' };
  }
}

/** Contacto 1 = tutor que inscribe; 2 y 3 = adultos autorizados. Ninguno es el alumno ni comparte celular. */
function validarContactos_(p) {
  const tel10 = /^\d{10}$/;
  const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/\s+/).filter(String).sort().join(' ');
  const alumno = norm([p.apellidoPaterno, p.apellidoMaterno, p.nombres].join(' '));
  const telAlumno = String(p.telAlumno || '').trim();
  const c = [
    { nombre: p.nombreTutor, tel: p.telTutor },
    { nombre: p.contactoEmerg2Nombre, tel: p.contactoEmerg2Tel },
    { nombre: p.contactoEmerg3Nombre, tel: p.contactoEmerg3Tel }
  ].map(x => ({ nombre: norm(x.nombre), tel: String(x.tel || '').trim() }));
  for (let i = 0; i < c.length; i++) {
    if (!c[i].nombre || !tel10.test(c[i].tel)) return 'Faltan datos del contacto ' + (i + 1) + ': se piden 3 contactos con nombre y celular de 10 dígitos.';
    if (c[i].nombre === alumno) return 'El contacto ' + (i + 1) + ' no puede ser el mismo alumno.';
    if (c[i].tel === telAlumno) return 'El celular del contacto ' + (i + 1) + ' no puede ser el mismo que el del alumno.';
    for (let j = 0; j < i; j++) {
      if (c[i].nombre === c[j].nombre || c[i].tel === c[j].tel) return 'Los contactos ' + (j + 1) + ' y ' + (i + 1) + ' se repiten. Se piden 3 personas distintas, cada una con su celular.';
    }
  }
  if (!(p.autorizaContactos && p.autorizaContactos.marcada === true)) return 'Falta que la madre, padre o tutor autorice a los contactos 2 y 3.';
  return '';
}

/** Antepone un apóstrofo si el texto empieza con = + - @, para que Sheets no lo lea como fórmula. */
function celda_(v) { const t = String(v == null ? '' : v).trim(); return /^[=+\-@]/.test(t) ? "'" + t : t; }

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

  const autoriza = Boolean(data.autorizaContactos && data.autorizaContactos.marcada === true);
  const fechaAutoriza = autoriza && data.autorizaContactos.fechaHora
    ? Utilities.formatDate(new Date(data.autorizaContactos.fechaHora), 'America/Mexico_City', 'yyyy-MM-dd HH:mm:ss')
    : '';

  const mapa = {
    'ID_SALUD': idSalud,
    'CURP': data.curp,
    'CICLO_ACTUALIZACION': cfg.PERIODO_REINSCRIPCION || '2026-2027-2',
    'FECHA_ACTUALIZACION': ahora,
    'CONTACTO_EMERG_1_NOMBRE': String(data.nombreTutor || '').trim().toUpperCase(),
    'CONTACTO_EMERG_1_PARENTESCO': String(data.parentescoTutor || 'TUTOR').trim().toUpperCase(),
    'CONTACTO_EMERG_1_TEL_10D': String(data.telTutor || '').trim(),
    'CONTACTO_EMERG_2_NOMBRE': celda_(String(data.contactoEmerg2Nombre || '').toUpperCase()),
    'CONTACTO_EMERG_2_PARENTESCO': celda_(String(data.contactoEmerg2Parentesco || '').toUpperCase()),
    'CONTACTO_EMERG_2_TEL_10D': String(data.contactoEmerg2Tel || '').trim(),
    'CONTACTO_EMERG_3_NOMBRE': celda_(String(data.contactoEmerg3Nombre || '').toUpperCase()),
    'CONTACTO_EMERG_3_PARENTESCO': celda_(String(data.contactoEmerg3Parentesco || '').toUpperCase()),
    'CONTACTO_EMERG_3_TEL_10D': String(data.contactoEmerg3Tel || '').trim(),
    // Lo que marcó el tutor, tal como llegó (regla 4 de privacidad): autoriza a los contactos 2 y 3 y la atención de emergencia
    'AUTORIZA_CONTACTOS_RECOGER': autoriza ? 'SÍ' : 'NO',
    'FECHA_AUTORIZA_CONTACTOS': autoriza ? fechaAutoriza : '',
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
    'CONSENTIMIENTO_ATENCION_EMERGENCIA': autoriza ? 'SÍ' : 'NO',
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
