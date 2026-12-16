# App de Servicios Escolares (interfaz del personal)

Prototipo publicado como artefacto privado en claude.ai. Requiere iniciar sesión; los permisos se asignan por oficina en *Configuración › Personal y accesos*.

## Oficinas y módulos

| Oficina | Módulo (archivo) | Qué hace | Datos |
|---|---|---|---|
| Control Escolar | **Ventanilla** (`js/sistema.js`, sección PREINSCRIPCIONES) | Búsqueda por CURP; alta de quien no pudo sacar ficha; corrección de registros; recepción de documentos; inscribir. | Lee/escribe ALUMNOS_EXPEDIENTE e INSCRIPCIONES_PERIODO; base interna `preinscripciones`. |
| Control Escolar | **Inscripciones** (`js/matricula.js`) | Tablero de matrícula, aspirantes, inscripciones por periodo (confirmar reinscripciones), citas, comprobante, exportar SISEEMS. Selector de hoja (pruebas / real) para la jefatura. | Lee ALUMNOS_EXPEDIENTE, INSCRIPCIONES_PERIODO, CITAS_PREINSCRIPCION, CONFIG_GENERAL, CAT_CARRERAS; lee SALUD_EMERGENCIAS solo bajo demanda (jefatura). |
| Control Escolar | **Control Escolar** (`js/control-escolar.js`) | Inscripción directa, por formalizar, trámites, bajas, estatus académico, estadísticas. | Base interna `movimientos`, `bajas`, `tramites`, `alumnos`; escribe INSCRIPCIONES_PERIODO en inscripción directa. |
| Control Escolar | Expedientes, Alumnos (padrón), Listas | Expediente único compartido; padrón de ambos turnos; listas en Excel/Word. | `expedientes`, `alumnos`, `listas`. |
| Servicios Escolares | Justificantes, responsivas, circulares, actas, regularización, registro, estadísticas, docentes | Documentos oficiales con membrete y su registro. | `justificantes`, `incidencias`, `regularizacion`, `grupos`… |
| Orientación Educativa | Orientación, disciplinario | Reportes, contacto con familias, casos. | `contactos`, `bitacora`, `disciplina`, `academicas`. |
| Psicopedagógico | Agenda, justificantes de citas, carnets | Citas y seguimiento. | `citas`, `avisos_psico` (hoja «Control Psicología»). |
| Servicios Escolares y Vinculación | **Agenda de eventos** (`js/agenda.js`, en Inicio) | Eventos con fecha, hora, lugar, área del plantel, responsable, departamento y lista de «qué se necesita»; estados programado / hecho / cancelado con historial; pendientes con fecha límite y anotaciones. | Base interna `agenda`. |
| Configuración | Personal y accesos, ajustes | Roles por oficina, firmas, carpetas de Drive. | `sys/accesos`, `config/*`. |

## Agenda de eventos (Inicio)

La ven y editan la **Jefatura de Servicios Escolares** y la oficina **Vinculación** (rol `vinculacion`, se asigna en *Configuración › Personal y accesos*; su único apartado es Inicio). Las demás oficinas no la ven. Solo la jefatura elimina eventos; los demás los cancelan.

Colección `agenda` de la base interna (regla de acceso: lectura y escritura para usuarios con acceso de uso, `interact`). Cada documento tiene un campo `tipo`:

| tipo | Campos |
|---|---|
| `evento` | `titulo`, `fecha` (AAAA-MM-DD), `horaIni`, `horaFin` (HH:MM), `lugar`, `area` (área del plantel, lista sugerida y texto libre), `responsables` (lista: departamentos —Servicios Escolares, Vinculación, Orientación Educativa, Servicios Docentes, Dirección, Subdirección—, docentes de la colección `grupos` o texto libre; `responsable` guarda la misma lista unida por comas para compatibilidad), `descripcion`, `depto` (`SE`, `VIN`, `AMBOS`), `turno` (`Matutino`, `Vespertino`, `Ambos`), `necesita` [`{t, ok}`], `estado` (`programado`, `hecho`, `cancelado`), `motivoCancel`, `hechoEl` |
| `pendiente` | `texto`, `fecha` (límite, opcional), `depto`, `turno`, `hecho` |
| `nota` | `texto`, `depto` |

Todos llevan `creado`, `creadoPor` (oficina), `actualizado` e `hist` [`{f, quien, t}`] con los últimos 60 cambios (qué cambió, cuándo y qué oficina).

Vistas: semana, mes y lista de próximos eventos; filtros por departamento y por turno (un evento «Ambos» aparece en los dos). Cada turno tiene su marca de color (MAT, VES, AMBOS). Los eventos anteriores sin turno se tratan como «Ambos». En el sistema final corresponde a las tablas `evento`, `evento_requerimiento`, `pendiente` y `anotacion` de [esquema_propuesto.sql](esquema_propuesto.sql); el historial pasa a `bitacora`.

### Pendientes que se repiten (agenda, v117)

Documento `agenda/<id>` con `tipo:"recurrente"`: `texto`, `frec` (`diaria` = lunes a viernes, `semanal`, `quincenal`, `mensual`), `dias` (1 = lunes … 6 = sábado; semanal y quincenal), `diaMes` (mensual; si el mes es más corto, toca el último día), `desde` (AAAA-MM-DD; la quincena se cuenta desde esa semana), `turno`, `depto`, `activo` (pausa), `hechos` (mapa fecha → `{f, quien}`; se conservan 120 días) y `hist`. Las fechas que tocan no se guardan: se calculan al pintar (`tocaEn`, `fechasDe` en `js/agenda.js`). En «Pendientes» se muestra cada fecha de los últimos 14 días que aún no está en `hechos`; palomearla solo marca esa fecha.

## Bitácora del día (jefatura)

`js/bitacora-diaria.js`, menú Servicios Escolares › **Bitácora del día** (`data-v="diario"`). Solo la usa la Jefatura de Servicios Escolares (decisión de Yere, 2026-12-04); la colección `diario` no tiene regla de acceso, así que solo la cuenta administradora lee y escribe.

| Campo | Descripción |
|---|---|
| `fecha`, `hora` | Día y hora de la atención. La hora se toma del reloj al guardar y se puede corregir. |
| `quien` | `padre`, `alumno`, `docente`, `directivo`, `personal`, `externo`. |
| `medio` | Presencial, Llamada, Mensaje, Correo. |
| `persona`, `parentesco` | A quién se atendió (los tutores del expediente se ofrecen como atajo). |
| `alumno` | `{control, nombre, grupo, turno}` tomado del padrón; si no está en el padrón, solo `nombre` (y `alumnoTexto`). |
| `asunto`, `detalle`, `acuerdos` | Texto libre; `asunto` es obligatorio. |
| `estado`, `canalizadoA` | `atendido`, `pendiente` o `canalizado` (a un área). |
| `enAgenda` | `true` si se mandó a «Pendientes» de la agenda (`SJAgenda.agregarPendiente`). |
| `hist`, `creado`, `creadoPor`, `actualizado` | Historial de cambios (últimos 40). |

Seguimiento (v118): cada entrada guarda `seg: [{id, fecha, hora, t, quien, pendiente}]`, notas con fecha y hora automáticas. Se agregan desde la bitácora («+ Seguimiento», que también puede cambiar el `estado`) o desde un pendiente de la agenda («📝 Seguimiento»). El pendiente guarda `diarioId`: si ya está ligado a una entrada, la nota va ahí; si no, se crea una entrada nueva con el texto del pendiente como asunto y se liga. API: `SJDiario.seguimiento(id, texto, {pendiente, estado})`, `SJDiario.abrir(id)`.

Pendiente rápido ligado al caso (v119): la barra «⚡ Pendiente rápido» tiene «Ligar al caso». Por omisión elige la atención que se está capturando, la abierta o la guardada hace menos de 1 h. Si la atención aún no se guarda, el pendiente queda en espera (`UI.cola`) y se crea al guardarla. El pendiente se crea con `diarioId`, el nombre y grupo del alumno en el texto y el turno del alumno.

Canalización a las áreas (v121, `js/canalizaciones.js`, colección `canalizaciones`, API `window.SJCanal`): la jefatura canaliza una atención a Orientación Educativa o Control Escolar al anotarla (Estado «Canalizado» + área + indicación obligatoria, prioridad normal/urgente, fecha límite opcional, casilla «Compartir el detalle y los acuerdos», desmarcada por omisión) o desde el detalle («↗ Canalizar»; una atención puede ir a ambas áreas). Documento: `{diarioId, area:"orientacion"|"control", alumno, asunto, indicacion, detalle, prioridad, limite, estado:"enviado"|"recibido"|"en_atencion"|"atendido", resp:[{id, fecha, hora, t, quien, estado}], creado, creadoPor, hist}`. Solo viaja lo que la jefatura elige; `diario` sigue siendo solo de la jefatura. El área lo ve en su Inicio («Canalizados por la jefatura»: sin abrir, urgentes primero, vencidas en rojo; «✓ Enterado», responder y cambiar estado, abrir expediente). La sesión de la jefatura copia cada respuesta al `seg[]` de la atención (id `cn-<respId>`). Si hay alumno con expediente, se anota en su historial «Canalizado por la jefatura a <área>: <asunto>» (sin detalle). Regla de la base: `canalizaciones` lectura/escritura `interact`; en el sistema final conviene restringir la lectura al área destino y a la jefatura.

Vistas: día (abre en hoy, con pendientes de días anteriores) y consulta (búsqueda por alumno, número de control, persona o asunto; rango de fechas; estado). Impresión del día o de la consulta en Word/PDF con membrete. En el expediente, la pestaña Historial muestra las atenciones del alumno (`SJDiario.htmlAlumno`).

## Expediente: Resumen y estatus académico (v120)

**Resumen.** Primera pestaña del expediente para todas las oficinas, solo de consulta (`cuerpoResumen` en `js/sistema.js`). Indicadores: situación académica, materias adeudadas, estatus de inscripción y documentos faltantes (solo Control Escolar y jefatura), caso «Por formalizar» y su etapa (todas menos Psicopedagógico), reportes y justificantes (Orientación y jefatura), próxima cita psicopedagógica. Debajo: datos generales (tutor principal solo para quien tiene la pestaña Tutores), materias adeudadas por semestre, materias ya acreditadas, caso «Por formalizar» con sus pendientes y fecha compromiso (`SJRegul.pendientes`, `SJRegul.compromiso`), inscripción y las últimas 6 acciones del historial. Cada oficina ve solo lo que corresponde a sus pestañas (`VISTAS_EXP`).

**Estatus académico capturado en el expediente.** El expediente es la fuente única de las materias adeudadas: `expedientes/<control>.ce = {situacion, adeudadas:[{id, asignatura, semestre, periodo, via, estado, fecha, calif}], repite:{activo, semestre, ciclo, motivo}, beca, obs}`. Lo editan Control Escolar y la jefatura (`SECC.ce`).
- Captura por semestre: se elige el semestre (1º a 6º) y se marcan varias materias a la vez, con el mismo periodo y vía. El periodo en que se reprobó se calcula hacia atrás desde el periodo actual en notación SISEEMS (`1-2026` = ago 2026–ene 2027).
- Catálogo de materias (`catAsig`): horarios (`datos/horarios.js`, `HORARIOS_SJ`), listas de docentes por grupo (`grupos`) y materias ya capturadas en otros expedientes, sin repetir por acentos. Una materia que no esté se escribe a mano y queda disponible después. **Pendiente:** catálogo de planes de estudio por generación (MCCEMS y plan anterior), cuando la jefatura entregue los mapas curriculares.
- Al marcar «Acreditada» se pone la fecha del día si está vacía. Salir con cambios sin guardar pide confirmación.
- Al guardar (`guardarCEexp`): se recalcula la situación (`SJControl.calcular`: Repetidor, Irregular o Regular; las bajas se conservan); se agrega al historial el detalle de los cambios (`difCE`: materias agregadas o quitadas, cambios de estado, vía, calificación, repetidor, beca y observaciones); y se actualiza `alumnos/<control>.estatus` solo si el alumno está activo.
- Control Escolar › Estatus académico y la importación masiva siguen escribiendo el mismo campo `ce`.

API nueva: `SJControl.calcular(ce, alumno)`, `SJControl.asignaturas(semestre)`, `SJControl.VIAS`, `SJControl.periodo()`; `SJRegul.pendientes(caso)`, `SJRegul.compromiso(caso)`.

En el sistema final: tabla `materia_adeudada` (ver `esquema_propuesto.sql`) y `alumno.materias_adeudadas` como vista calculada, no como número capturado.

## «Mi seguimiento» para Orientación Educativa (v122)

Pantalla sencilla en Inicio para la orientadora (rol `orientacion`; la jefatura la ve plegable como «Vista de la orientadora»), en `js/mi-seguimiento.js` (`window.SJSeg`). Pensada para personal con poca experiencia tecnológica: letra y botones grandes, todo en una pantalla.
- Arriba, canalizaciones abiertas para Orientación (sustituye para ese rol a la caja «Canalizados por la jefatura»): «Ya lo vi» (estado `recibido`) y «Anotar lo que hice».
- Buscador del padrón (nombre o número de control, resultados mientras escribe) y lista «Alumnos con reportes esta semana» (colección `incidencias`, tipos `reporte*`/`suspension`, últimos 7 días, incluye reportes grupales).
- Hoja del alumno: tutores y teléfonos del expediente (enlaces `tel:`), reportes (`SJOrient.datosAlumno`, categorías rep/san/cas/aca), canalizaciones del alumno y contactos con la familia.
- Anotar en 4 pasos (medio, con quién, qué pasó, cómo quedó) con fecha y hora automáticas. Se guarda con `SJOrient.registrarBit` en la colección `bitacora` (la misma del expediente). Si viene de una canalización, además `SJCanal.responder` (estado `en_atencion` o `atendido` con la casilla «Ya quedó atendido»).

Compartir el detalle después (v122): la bitácora marca cada canalización «con detalle» o «sin detalle» y ofrece «Compartir el detalle» (`SJCanal.compartirDetalle(id, texto)`, con confirmación que muestra el texto).

Correcciones de lo ya canalizado (v123): una canalización es una copia; al editar la atención en la bitácora, `SJCanal.actualizar(id, {asunto, detalle, indicacion})` actualiza el asunto y, si se había compartido, el detalle. «Editar indicación» corrige la indicación y lo anota en el seguimiento. El documento guarda `editado` (fecha) y el área ve «La jefatura lo actualizó el …».

## Aviso semanal de citas sin avisar (v124)

`js/avisos-semana.js` (`window.SJAvisosSemana`) pone en Inicio la tarjeta «Avisos de citas de la semana» para el rol `psico` y, plegable, para la jefatura.
- Revisa las citas `Programada`/`Confirmada` de lunes a viernes, desde hoy (sábado y domingo cuentan como la semana siguiente). El viernes muestra también la semana siguiente.
- Una cita está avisada con las mismas reglas de «Avisos a alumnos» (`estadoAviso` en `sistema.js`: `Aviso_Medio` de la hoja, colección `avisos_psico`, correos automáticos).
- «Avisar ahora» abre Psicopedagógico › Avisos a alumnos filtrado a esa semana y a «Por avisar» (`SJPsi.semana(off)`). Esa pestaña tiene además los botones «Esta semana» y «Semana siguiente» y ahora también la ve el rol `psico`.
- API nueva en `window.SJPsi`: `sinAviso(off)`, `semana(off)`, `enlazado()`, `cargar()`, `estado()`. No guarda nada.

## Bitácora de Orientación (v125)

`js/bitacora-orientacion.js` (`window.SJBitOr`) sustituye la pestaña «Bitácora de contacto» de Orientación por «Bitácora de Orientación» y agrega botones a «Mi seguimiento». Usa la colección `bitacora` (la misma de los contactos con la familia) con el campo `tipo`:

| tipo | Campos | Dónde aparece |
|---|---|---|
| `contacto` (o sin tipo, registros anteriores) | medio, persona, resultado, motivo, notas, `intento` (anotado al tocar Llamar/WhatsApp), `telefono`, `casoId` | Historial y Reportes del expediente, bitácora de contacto |
| `emergente` | asunto (qué pasó), notas (qué se hizo) | Historial y Reportes (categoría «Casos emergentes») |
| `accion` | medio, persona (el alumno u otra persona que no es de la familia), resultado, notas | Historial y Reportes («Acciones de Orientación») |
| `pendiente` | notas, `limite`, `hecho {fecha,hora,por,nota}`, `casoId` opcional | «Mis pendientes», Historial cuando es de un alumno |

Todos llevan control, alumno, fecha, hora, `por` y `creado`; las correcciones guardan `editado` y `hist[]` con el texto anterior.
- Tarjeta de contacto: toma `expedientes/<control>.tutores[0..2]` (tutor principal, tutor secundario y contacto adicional autorizado para recoger = `CONTACTO_EMERG_1..3`) con todos sus teléfonos; si no hay, usa la colección `contactos` de Orientación. Cada «Llamar» o «WhatsApp» crea un registro `contacto` con `intento:true` y resultado vacío, y la orientadora marca «Contestó», «No contestó» o «Acordó que viene». Tras «No contestó» se resalta el siguiente contacto. Nunca muestra datos de salud.
- Caso emergente: el id del caso se genera al abrir el formulario, así que las llamadas hechas antes de guardar quedan ligadas por `casoId`.
- Vista por día, semana o todo; filtros por tipo y alumno; Word del periodo (`SJWord.word`) y Excel de todo. Solo la jefatura borra.
- «Mi seguimiento»: botones «Caso emergente», «Acción o contacto con padres», «Anotar pendiente»; lista «Mis pendientes» con «✓ Hecho»; la caja de canalizaciones se titula «Pendientes - Canalizado por Servicios Escolares» (pedido de la jefatura).

Tabla sugerida: `orientacion_registro` en `esquema_propuesto.sql`.

## Inicio de la orientadora: Hoy, calendario y citas con padres (v126)

`js/mi-seguimiento.js` se rehízo como la pantalla de trabajo de Orientación (la jefatura la ve plegable):
- «+ Agregar» (cita con padres, pendiente, caso emergente, acción o contacto) y «Caso emergente» directo. Un solo formulario (`SJBitOr.abrirForm(tipo, {ctx, control, motivo, origen, fecha})`) que llega prellenado desde una canalización, un reporte o la hoja del alumno; día y hora con botones rápidos.
- «Hoy»: citas del día y citas pasadas sin resultado («Asistió», «No asistió», «Reprogramar»), pendientes vencidos o de hoy y casos nuevos canalizados.
- Calendario semana/mes (lunes a sábado) con citas (morado) y pendientes con fecha; «+» en cada día agenda ese día.
- Canalizaciones: al mostrarse a la orientadora pasan a `recibido`; al agendar o anotar desde ellas se llama `SJCanal.responder(id, texto, "en_atencion"|"atendido")` con el resumen (p. ej. «Cita agendada con … el …»).

Nuevo tipo en la colección `bitacora`: `cita` {control, alumno, fecha (día de la cita), hora, persona, motivo, estado: programada | asistio | no_asistio | reprogramada | cancelada, origen {tipo: canal|reporte|cita, id}, agendada, resuelta, reprogramadaA}. `SJBitOr.citaResultado(id, estado)` actualiza la cita y, si asistió o no, crea un registro `contacto` (medio «Cita en el plantel», `casoId` = id de la cita) para la bitácora de contacto. `SJBitOr.reprogramar(id)` abre una cita nueva y marca la anterior `reprogramada`.

Agenda de la jefatura (`js/agenda.js`): casilla «Citas de Orientación» (solo rol `jefa`, preferencia en `localStorage sj_ag_or`) que dibuja las citas de Orientación en semana y mes; un clic abre el expediente. Vinculación no las ve.

Tabla sugerida: `orientacion_registro` con `tipo='CITA'`, `estado_cita`, `origen_tipo`, `origen_id`.

## Recordatorios de la orientadora (v127)

Caja «🔔 Recordatorios» en Mi seguimiento (`js/mi-seguimiento.js`), para anotar rápido algo que hacer y cuándo.

- Se guardan en la colección `bitacora` con `tipo: "recordatorio"`: `notas` (texto libre), `limite` (fecha AAAA-MM-DD), `hecho` (`{fecha,hora,por}` o vacío) y `control` vacío. **No** van al expediente ni al Historial del alumno.
- Captura: un campo de texto (Enter o «Guardar»), chips de día (por defecto el siguiente día hábil, sin domingo) y un selector de fecha.
- Vista: «Para mañana» (o «Para el lunes» en sábado), los de hoy y los vencidos sin hacer aparecen en «Hoy», y «Ver todos mis recordatorios» los agrupa (pasados sin hacer, por día, ya hechos). Cada uno se marca hecho o se borra.
- También salen en el calendario semana/mes con el chip 🔔.
- API: `SJBitOr.recordatorios()`, `nuevoRec(texto,limite)`, `marcarRec(id,bool)`, `borrarRec(id)`.
- Sin cambios de permisos.

## Correcciones de Orientación (v129 y v131)

- **v129:** Mi seguimiento y la Bitácora de Orientación no se vuelven a dibujar mientras haya un campo de texto enfocado, aunque esté vacío. Antes, en el celular, el teclado se cerraba cuando llegaba un cambio de la base. El repintado pendiente se hace al salir del campo (`focusout`).
- **v131, editar registros:** `SJBitOr.editar(id, ctx)` abre el mismo formulario con `F.editId`. Al guardar se actualizan solo los campos del tipo (cita: fecha, hora, persona, motivo; pendiente: notas, límite; emergente: asunto, notas; acción o contacto: medio, persona, resultado, notas) y se agregan `editado` y `hist[] = {f, por, antes:{campo: valor anterior}}`. Si cambia el día o la hora de una cita que viene de una canalización, se responde en la canalización «Cita cambiada al …». Los recordatorios se editan con `SJBitOr.editarRec(id, texto, limite)`.
- **v131, alumno al agendar:** si el texto del buscador coincide con un solo alumno, se elige solo; si coincide con varios, se pide tocarlo en la lista. «Elegir otro alumno» guarda el alumno anterior y lo restaura si no se elige a otro. Los formularios que vienen de una canalización conservan el número de control aunque el padrón aún no haya cargado, y la lista se actualiza cuando termina de cargar.

## Bitácora en el Inicio y atención a padres (v132)

- **Pestañas en Mi seguimiento:** «🏠 Mi día» y «📒 Bitácora». La segunda muestra la Bitácora de Orientación completa (`SJBitOr.pintar`) dentro del Inicio. La pestaña elegida se guarda en `localStorage` (`sj_ms_tab`).
- **Atención a padres:** tipo `atencion` en la colección `bitacora`, con `{medio, persona, asunto (lo que solicitó), notas (lo que se respondió o acordó), control, alumno, fecha, hora}`. Sale en el expediente y en la bitácora.
- **Cita con docente:** tipo `cita` con `con:"docente"`, `docente`, `asignatura` y `persona` (el padre que viene). Si se agenda desde una atención, lleva `origen {tipo:"atencion", id}`. Se puede crear con el mismo «Guardar» de la atención, desde una atención ya guardada (`SJBitOr.citaDocente(id, ctx)`) o desde el formulario de cita («¿La cita es con Orientación o con un docente?»).
- **Lista de docentes:** `SJBitOr.docentesDe(control)` muestra primero los docentes del grupo del alumno (listas por grupo, `buscarGrupoSJ` + `GRUPOS`, con su asignatura) y después el resto.
- El docente no recibe aviso automático. En el sistema final conviene una tabla `docente` y que la cita se ligue a ella.

## Citas de Orientación para Servicios Escolares (v133)

- En el formulario de cita de Orientación, «¿La cita es con…?» tiene tres opciones: Orientación, Servicios Escolares (`con:"se"`) y Un docente.
- La agenda de Inicio de la jefatura muestra siempre las citas `con:"se"` en azul, aunque la casilla «Citas de Orientación» esté apagada. Al tocar una se abre un panel con tres botones: «Atender y anotar en mi bitácora», «No asistió» y «Ver expediente». Vinculación no ve estas citas.
- «Atender» llama a `SJDiario.desdeCita(cita)`, que abre la Bitácora del día con el formulario ya lleno (fecha, hora, alumno, persona, parentesco y asunto «Cita agendada por Orientación: …»). Al guardar, la entrada de `diario` lleva `citaOrientacion` y se llama a `SJBitOr.atendidaSE(id, diarioId)`, que pone `diarioSE` en la cita y la marca como «asistió». Eso también crea el contacto «Acudió al plantel» en la bitácora de Orientación.

## Anotaciones del Inicio en la Bitácora del día (v134)

- Cuando la jefatura guarda una anotación (`agenda`, tipo `nota`), se crea también una entrada en `diario` con `nota:true`, `notaId`, la fecha y hora de ese momento y `asunto` con el texto. La nota guarda el `diarioId` de esa entrada. Si se edita la nota, se actualiza la entrada de la bitácora y queda en su historial. Si se borra la nota, la entrada se queda en la bitácora.
- Las anotaciones anteriores a este cambio que no tienen `diarioId` (y no son de Vinculación) se pasan una sola vez, con la fecha y hora de su creación.
- En la bitácora aparecen como «📝 Anotación», se cuentan aparte de las atenciones y salen al imprimir. Las anotaciones de Vinculación no se pasan a la bitácora.

## Materias adeudadas en vivo desde el expediente (v135)

- La única fuente de las materias adeudadas es `expedientes/<control>.ce.adeudadas` (pestaña «Estatus académico» del expediente).
- `SJControl.adeudoVivo(control)` devuelve `{n, lista, total}` con las materias no acreditadas, o `null` si el expediente aún no tiene materias capturadas (entonces se usa lo que ya tenía el registro, como antes). `SJControl.on(f)` avisa cuando cambian los expedientes.
- Regularización / «Por formalizar»: en los casos abiertos, `pend.adeudo` se calcula en memoria con la lista viva; si ya no quedan pendientes se marca como resuelto. En el formulario el texto y la casilla de entregado quedan bloqueados con la nota «📘 Se toma del expediente». Los casos cerrados conservan lo guardado.
- Trámites de Control Escolar: en los trámites abiertos, «Materias adeudadas (núm.)» se lee del expediente (solo lectura), se guarda ese número al guardar y se usa en el Excel del libro. Los trámites resueltos o denegados conservan su número.

## Pases de salida anticipada (v136)

- Módulo `js/pases-salida.js` (vista `pases`, `window.SJPases`). Lo usan la jefatura y Orientación Educativa (`OFICINAS.orientacion.v` incluye `pases`).
- Colección `pases` (regla db `interact/interact`): `{tipo: "individual"|"grupal", origen: "sistema"|"papel", folio (consecutivo por año, solo sistema), folioPapel, fecha, hora, turno, control, nombre, grupo{semestre,letra,especialidad,turno}, motivo, docente, asignatura, recoge{nombre,parentesco,tel}, alumnos[{control,nombre}], obs, estado ("" o "anulado"), anulado{f,motivo,of}, creado, por, editado, hist[{f,t,of}]}`.
- Folio impreso: `PS-V-001-2026` (V/M por turno). Los pases capturados de papel conservan su folio («Papel 0153»).
- Razones: sugeridas fijas por tipo y, además, las que se escriben en pases anteriores (ordenadas por uso). No hay catálogo aparte.
- «El docente no asistió / no dará la clase» (grupal) pide docente y materia: primero los docentes del grupo (colección `grupos`, `buscarGrupoSJ`), luego todos; materias del grupo y de `HORARIOS_SJ`.
- Pase individual: quien recoge se elige de `expedientes/<control>.tutores`; aviso si la persona no es tutor o contacto autorizado.
- Word con membrete (`SJWord.word`): individual con dos tantos y firmas del tutor, Orientación y Servicios Escolares; grupal con lista de alumnos. Bitácora de salida en Word y Excel (una fila por alumno).
- Expediente › Historial: «Salidas anticipadas» (`SJPases.htmlAlumno`, insertado por `SJBitOr.htmlAlumno`).

## Pases de salida en PDF con vista previa (v137)

- `js/pases-pdf.js` (`window.SJPasesPDF`: `vista(p,x,acciones)`, `descargar(p,x)`): dibuja cada pase una sola vez y lo manda a un `<canvas>` (vista previa) o a jsPDF (PDF carta vertical, márgenes de 1.5 cm, Helvetica, una página). El pase grupal agrega una hoja anexa con la lista de estudiantes que salen.
- Formatos definidos por la jefatura: «PASE DE SALIDA INDIVIDUAL» (datos del estudiante, motivo y destino, padre/madre/tutor legal con identificación y casilla de presencia, autorización y control, deslinde) y «PASE DE SALIDA GRUPAL» (datos del grupo, docente ausente con casilla, autorización y control, deslinde, referencia a la lista de asistencia). Si el pase grupal no es por ausencia del docente, la sección 2 es «Motivo de la salida» y el deslinde menciona ese motivo.
- Campos nuevos en `pases`: `regreso`, `sinRegreso`, `destino`, `tutor{nombre,parentesco,tel,idTipo,idNum,presente}`, `aula`, `horario`, `motivoAusencia`, `area` («Servicios Escolares» u «Orientación Educativa», según quien emite).
- Lo que no se captura queda como línea para llenarse a mano (firmas de Dirección, Prefectura, Servicios Docentes, hora verificada).
- v138: el recuadro de la leyenda se titula «NOTA IMPORTANTE». En el pase grupal, «Área que autoriza» incluye Servicios Docentes (marcada cuando faltó el docente) y «Persona que revisa y expide el pase» es Servicios Escolares (nombre y cargo de `cfgT`); el último recuadro es «Registro administrativo».

### Inicio de Control Escolar y solicitudes de información (v141)

- **«Mi día · Control Escolar»** (`js/mi-dia-control.js`, `SJCtrlDia`, caja `#mc-inicio`). El rol `control` lo ve abierto y la jefatura plegado. Contiene:
  - **Hoy**: lo urgente o vencido, lo nuevo de la jefatura y los recordatorios del día, más tres tarjetas: casos por formalizar (`SJRegul`), trámites abiertos (`SJControl.tramitesAbiertos()`) y pedidos de la jefatura. Cada tarjeta lleva a su pestaña con `SJControl.irA(sub)`.
  - **Lo que pide Servicios Escolares**: canalizaciones con `area:"control"`. Se marcan como «Enterado» al verlas.
  - **Recordatorios**: colección nueva `control_seg` con `{tipo:"recordatorio", notas, limite, hecho:{fecha,quien}|null}` y regla db `interact/interact`.
  - **Calendario** de semana o mes.
  - **Buscador de alumno** que abre el expediente.
- **Solicitudes de información** (`canalizaciones`): campos nuevos `tipo:"pendiente"|"info"` y `pide:[{id,t,hecho,resp,fecha,hora,quien}]`.
  - El área entrega cada dato por separado con `SJCanal.entregar(id,itemId,texto)`. Esto agrega una respuesta con `item`, que llega a la bitácora de la jefatura como seguimiento.
  - Cuando todos los datos están entregados, la canalización queda `atendido`.
  - La interfaz compartida es `SJCanal.pideHtml(c,puedeResp)` y `SJCanal.enlazarPide(raíz,repinta)`. También la usa «Mi seguimiento» de Orientación.
- **Jefatura**:
  - En su Inicio, la caja «Lo que pedí a las áreas» tiene «📨 Pedir información a Control Escolar / Orientación». Esto crea la canalización sin una atención en la bitácora (`diarioId` vacío).
  - En la bitácora, al canalizar, hay un campo nuevo «Información que necesitas» (un dato por renglón).

### Versiones 142 a 146 (2026-12-09)

- **v142 y v143 (`js/pases-pdf.js`)**:
  - En el pase grupal por falta de docente del turno vespertino, autoriza «ELISA DE LEO BAQUERO», Jefa de Servicios Docentes, turno vespertino.
  - Todos los nombres de firma salen en mayúsculas.
- **v144**:
  - Registro de justificantes: marcas `entregado{fecha,quien}` y `archivado{fecha,quien}`. Archivado significa que ya se recabaron las firmas de enterado, y también marca como entregado.
  - Filtro `#r-seg` y columnas nuevas en el CSV.
  - En la Bitácora de Orientación, el título «Contacto de tutor».
- **v145 (canalizar con los datos de la bitácora)**:
  - `datosCanal(x)` arma el `detalle` con fecha, hora y medio; quién acudió; lo que se trató; y los acuerdos.
  - Se envía siempre; ya no hay casilla para elegir.
  - La indicación es solo lo que debe hacer el área.
  - `sinc()` agrega los datos, una sola vez, a las canalizaciones abiertas que se enviaron sin detalle.
- **v146 (interfaz de la jefatura)**:
  - Bitácora:
    - Tarjetas ordenadas por actividad más reciente (`ultAct`), con filtros por estado.
    - «Pendiente rápido» plegado.
    - Detalle en bloques; el seguimiento muestra lo más reciente arriba.
    - Nueva función `SJDiario.nueva()`.
  - Inicio (`agenda.js`):
    - Tarjeta «Hoy» con acciones rápidas, números y la lista del día.
    - Pendientes y Anotaciones en pestañas, con pendientes ordenados por actividad (`actP`).
    - `ordenarInicio()` agrupa las vistas de Orientación y Control Escolar en «Cómo lo ven las oficinas».
  - Justificantes: «Elaborado» toma la fecha y hora de `creado`; en los registros sin `creado` usa `fechaEmision`.

### Versión 147: bitácora por estado (2026-12-09)

- **Vista por defecto «Por estado».** Es `UI.modo:"casos"` e incluye todas las fechas en cuatro pestañas: Abiertos (`estado:"pendiente"`; la clave no cambia), Canalizados, Atendidos y Cerrados. El estado `cerrado` es nuevo.
- **Aviso cuando el área ya atendió.** `porRevisar()` devuelve las atenciones canalizadas cuyas canalizaciones están todas en `atendido`. Se muestran en un aviso verde con los botones Marcar atendido, Cerrar y Ver.
- **Número en el Inicio.** La tarjeta «Hoy» del Inicio muestra cuántas hay por revisar con `SJDiario.porRevisar()`; al tocarlo, `SJDiario.irRevisar()` lleva al aviso.

### Versión 148: reingreso y cierre de justificantes «hasta nuevo aviso»

- En el Registro de justificantes, cada justificante abierto («a partir de… hasta nuevo aviso») muestra en la columna Periodo el botón **«📅 Registrar reingreso y cerrar»**.
- La ventana pide la fecha de reingreso (por defecto hoy) y calcula el último día de inasistencia como el día hábil anterior (se brinca fines de semana y días no laborables); se puede cambiar. Valida que el fin no sea anterior al inicio.
- Al guardar escribe en `justificantes/<id>`: `fin`, `reincorporacion`, `abierto: false`, `tipoPeriodo: "rango"` y `dias` (días hábiles). Los días dejan de contar.
- Los cerrados muestran «Reingresó dd/mm»; el total del registro indica cuántos siguen «hasta nuevo aviso».

### Versión 149: asuntos frecuentes, justificantes «Solo Word» y datos del expediente para Orientación

- **Bitácora del día (jefatura):** bajo el campo Asunto hay botones de asuntos frecuentes. La lista es compartida y vive en `config/asuntos_bitacora` (`{lista:[...], actualizado}`); si no existe, se usan 13 asuntos por defecto. «+ Agregar otro» y «Quitar de la lista» la modifican (escritura de admin). Al tocar un asunto se reemplaza el prefijo del texto y se conserva lo escrito después de «:».
- **Justificantes por actividad (Responsivas y actividades):** el botón «Solo Word (sin registrar)» no guarda nada en `justificantes`. Al terminar la descarga ofrece «Registrarlo ahora» con los mismos números de circular (sin volver a descargar el Word), para que aparezca en el Registro y se pueda marcar como entregado o archivado.
- **Expediente:** la pestaña «Datos generales» (`SECC.datos` en `sistema.js`) la editan jefatura, Control Escolar y Orientación. Orientación sigue sin ver teléfono de casa, secundaria y promedio; al guardar se conservan esos campos. El cambio queda en `hist` con el nombre de la oficina.

### Versión 150: nombre de los archivos de justificantes

- `nombreArchivo(r)` (`justificantes-nucleo.js`) arma `ALUMNO_FOLIO_FECHA.docx`, por ejemplo `RIOS_MARIO_3APROGTV_2026-12-11.docx`.
- El folio (`folioGrupo`) junta semestre, grupo, especialidad abreviada (`abrevEsp`) y turno (`TM`/`TV`). La fecha (`fechaElab`) es la fecha local de `creado`; si el justificante todavía no se guarda, se usa la de hoy.
- Desde el Registro, los de actividad se descargan como `ACTIVIDAD_<folio>_<fecha>.docx` y los psicopedagógicos como `ALUMNO_<folio>_<fecha>.docx`. Los que se hacen por grupo en Responsivas se llaman `JUSTIFICANTES_<actividad>_<fecha>.docx`.

### Versión 151: Solicitudes de regularización (extraordinario, intersemestral y recursamiento)

- Módulo nuevo `js/solicitudes-regularizacion.js` (`SJSolReg`, vista `solreg`, menú Control Escolar). Lo usan jefatura, Control Escolar y Orientación.
- Colección `solicitudes_reg` (regla db interact/interact): `{folio, tipo: extraordinario|intersemestral|recursamiento, periodo, fecha, origen: app|papel, folioPapel, control, nombre, grupo{semestre,letra,especialidad,turno}, materias[{id, matId, asignatura, semestre, fecha, hora, aula, docente, resultado: acreditada|no_acreditada|no_presento, calif}], solicitante{nombre,parentesco,tel}, req{pago,recibo,ident,tutor}, estado, motivo, obs, seg[], hist[]}`. El folio sale como `SR-E|I|R-001-AAAA` y es consecutivo por año.
- Etapas:
  1. `recibida`: Servicios Escolares revisa los requisitos.
  2. `revisada`: Control Escolar autoriza (`autorizada`) o no autoriza (`rechazada`, con motivo).
  3. `programada`: fecha, hora, aula y docente de cada materia.
  4. `concluida`: todas las materias tienen resultado. También existe `cancelada`.
- Liga con el expediente mediante `SJControl.regularizar(control, materia, datos)`, que escribe en `expedientes.ce.adeudadas` y recalcula `ce.situacion`. Si la materia no existía, la agrega.
  - Al autorizar: estado «En curso» y vía según el tipo.
  - Con el resultado: «Acreditada» o «No acreditada», con calificación.
  - Al cancelar una solicitud autorizada: regresa a «Pendiente».
- Cotejo:
  - alumno que no está en el padrón o que está de baja;
  - materia que no está registrada como adeudada o que ya está acreditada;
  - materia que también está en otra solicitud abierta.
- Pestaña «Situación de los alumnos»: regulares, irregulares, repetidores, irregulares sin solicitud y alumnos que no acreditaron, con filtros por turno, semestre y especialidad, y exportación a Excel.
- El PDF de la solicitud es un formato provisional y usa `window.SJPDFKit` de `pases-pdf.js`. Las solicitudes también aparecen en el Historial del expediente.

## Catálogo de materias de SISEEMS (v152)

- `js/materias-siseems.js` define `window.MATERIAS_SISEEMS` y `window.SJMaterias`. Tiene solo los **nombres de asignaturas** tal como aparecen en SISEEMS: tronco común y materias por especialidad (claves ENF, RRHH, CONT, PROG, CIA, IA, CISE, OFI). Se sacaron del reporte «detalle de calificaciones» del periodo SEMESTRAL 1 - 2026 y no contienen datos de alumnos. Por ahora cubre 1º, 3º y 5º semestre; 2º, 4º y 6º se agregan con el reporte del periodo febrero–julio.
- API: `SJMaterias.de(sem, especialidad)` (tronco común primero, luego módulos), `hay(sem)`, `todas(sem)`, `sems()`, `espKey(esp)`.
- La usan la «Nueva solicitud» de regularización (semestre + materia, con «Otra (escribir)»), Control Escolar › Estatus académico y la pestaña «Estatus académico» del expediente (`catAsig` en `sistema.js`). En semestres sin catálogo se sigue escribiendo a mano.
- Los nombres del catálogo se guardan **sin pasarlos a mayúsculas**. Las importaciones de adeudos usan el nombre del catálogo cuando coincide (`canonMat` en `control-escolar.js`); los nombres escritos a mano siguen en mayúsculas.
- `guardarCE` actualiza la copia vigente del expediente en memoria, para que varias regularizaciones seguidas (autorizar una solicitud con varias materias) no se pisen.

## Solicitudes de regularización: las hace el alumno (v153)

- Quien solicita es el **alumno**. No se piden datos ni firma del padre, madre o tutor. Solo se captura un teléfono de contacto del alumno, que es opcional.
- `solicitante` guarda `{nombre: nombre del alumno, parentesco: "ALUMNO(A)", tel}`. Los requisitos (`req`) son `pago`, `recibo` e `ident`.
- El PDF lleva la sección «4. Contacto del alumno(a)» y tres firmas: Solicita (alumno), Recibe (Servicios Escolares) y Autoriza (Control Escolar).

## Solicitudes de regularización: recibe, comprobante y seguimiento (v154)

- **Recibe:** la jefa de Servicios Escolares del turno. El nombre sale de `config/ajustes` (`firmante` o `firmanteM`, los mismos de los justificantes) y se guarda en `recibe{turno,nombre,cargo}`. Por defecto es la del turno del alumno y se puede cambiar en la captura o en el detalle. Su nombre va en la firma «Recibe» del PDF.
- **Solicitud en PDF:** ya no trae las columnas de fecha de aplicación ni de calificación.
- **Comprobante de regularización:** es un PDF que se genera al guardar la programación. Lleva fecha, hora, aula y docente de cada materia, con espacio para la calificación y la firma del docente. El alumno lo presenta el día de la aplicación y lo entrega en Control Escolar.
- **Resultado «No entregó (trabajos o evidencias)»:** se agregó a los resultados. En el expediente, «No se presentó» y «No entregó» quedan como «No acreditada».
- **Pestaña «⚠️ Seguimiento»:** junta los casos con resultado «No se presentó» o «No entregó» y las materias programadas cuya fecha ya pasó sin resultado. En cada caso se ve si pagó y con qué recibo. El estado del seguimiento se guarda en `materias[].segEstado`: Sin contactar, Contactado, Se comprometió a regularizar, Nueva solicitud o Cerrado. Las notas van en `seg[]` con `mat` = id de la materia. Se puede exportar en Excel.

## Solicitudes de regularización: calificación y pago en banco (v156)

- **Captura del resultado.** Para cada materia se elige una opción:
  - «Calificación numérica»: número entero del 5 al 10. Con 6 o más el resultado es `acreditada`; con 5, `no_acreditada`.
  - «Acreditada» o «No acreditada» sin calificación.
  - «No se presentó» o «No entregó».
- **Pago.** La escuela no recibe pagos: se pagan en el banco a la SEP. El campo `req.recibo` guarda el número de operación o la referencia del voucher.

### Regularización: Control Escolar, docentes y oferta del periodo (versiones 157 a 159)

- Control Escolar lleva todo el proceso de las solicitudes de regularización. La firma «Recibe» es la persona de la ventanilla de Control Escolar de cada turno. La jefatura escribe los nombres en «⚙️ Ventanilla de Control Escolar» (`config/solreg.ventanilla`).
- Los requisitos (voucher con número de operación e identificación) se marcan al crear la solicitud, así que sale impresa ya cotejada. Con los dos requisitos, la solicitud pasa directo a «Requisitos revisados».
- La solicitud se imprime en un ejemplar para el expediente de Control Escolar. El comprobante se lo queda el alumno como evidencia. El docente captura la calificación en SISEEMS.
- Extraordinario: se presenta con el docente con quien reprobó. La importación del detalle de SISEEMS guarda `docente` en `expedientes.ce.adeudadas[]`.
- Intersemestral: la pestaña «👩‍🏫 Materias y docentes» lista los docentes asignados a cada materia (colección `grupos`). El alumno puede elegir cualquiera, de cualquier turno.
- Pestaña «📅 Oferta del periodo». Colección `oferta_reg`: `{periodo, tipo ("" = cualquiera), asignatura, semestre, docente, turno, fecha, hora, aula, cupo, notas, creado, actualizado, por}`.
  - Se carga con una plantilla de Excel que llena Servicios Docentes (TIPO, ASIGNATURA, SEMESTRE, DOCENTE, TURNO, FECHA, HORA, AULA, CUPO, NOTAS) o se captura a mano.
  - Al reimportar, se actualiza por periodo, tipo, materia, docente, fecha y hora, sin duplicar. Las filas sin docente no se importan.
  - En «Nueva solicitud» y en «Programar», cada materia ofrece los horarios de la oferta (`materias[].ofertaId`). En el extraordinario solo aparecen los del docente con quien reprobó. El cupo cuenta las solicitudes que no están canceladas ni rechazadas.

## API interna entre módulos (prototipo)

`window.SJHoja` (en `matricula.js`) es la única puerta a la hoja de inscripciones:

| Función | Uso |
|---|---|
| `buscar(curp)` | Fila de ALUMNOS_EXPEDIENTE con esa CURP o `null`. |
| `alta(preinscripcion)` | Agrega la fila en ALUMNOS_EXPEDIENTE (ficha consecutiva) y el trámite PREINSCRITO en INSCRIPCIONES_PERIODO. Si la CURP ya existe no duplica. |
| `confirmarMov({periodo, curp, tipo, semestre, …})` | Crea o actualiza la fila de INSCRIPCIONES_PERIODO como INSCRITO. |
| `sincronizar()` | Trae registros del formulario a la app y regresa a la hoja lo resuelto en la app (etapa, número de control, carrera, turno, documentación y correcciones de ventanilla). |
| `siseems()` / `descargarSiseems(filas)` | Arma y descarga el layout SISEEMS. |

Todos los valores escritos se sanean (`= + - @` → se antepone apóstrofo) y las columnas se localizan por encabezado.

Confirmaciones: el visor del prototipo bloquea `confirm()` y `prompt()` del navegador (regresan «cancelar» sin mostrar nada). Toda pregunta de «¿Seguro?» usa `await SJAviso.confirmar(texto)` (regresa `true`/`false`) y `await SJAviso.preguntar(texto, valorInicial)` (regresa el texto o `null`), definidos en `js/avisos.js`. En el sistema final conviene un componente de diálogo equivalente.

## Permisos sugeridos para el sistema final

| Sección | Jefatura | Control Escolar | Orientación | Psicopedagógico | Vinculación |
|---|---|---|---|---|---|
| Datos personales y tutor | Leer/editar | Leer/editar | Leer | Leer | — |
| Trámite e inscripción | Leer/editar | Leer/editar | — | — | — |
| Salud y emergencias | Leer | Leer (contactos) | Leer (contactos) | Leer | — |
| Notas de cada oficina | Todas | Propias | Propias | Propias | — |
| Exportar SISEEMS | Sí | Sí | — | — | — |
| Agenda de eventos, pendientes y anotaciones | Leer/editar/eliminar | — | — | — | Leer/editar |

## Pendientes conocidos del prototipo

1. La casilla de documentos entregados de Ventanilla usa una lista propia; debe leerse de CONFIG_DOCUMENTOS por trámite.
2. `CAT_CARRERAS.CLAVE_SISEEMS` y los códigos de estado civil distintos de SOLTERO deben confirmarse con Control Escolar.
3. Expedientes, padrón y movimientos viven en la base interna del artefacto; en el sistema final pasan a las tablas `expediente`, `alumno`, `inscripcion`, `movimiento`.
