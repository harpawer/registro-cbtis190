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
| Configuración | Personal y accesos, ajustes | Roles por oficina, firmas, carpetas de Drive. | `sys/accesos`, `config/*`. |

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

## Permisos sugeridos para el sistema final

| Sección | Jefatura | Control Escolar | Orientación | Psicopedagógico |
|---|---|---|---|---|
| Datos personales y tutor | Leer/editar | Leer/editar | Leer | Leer |
| Trámite e inscripción | Leer/editar | Leer/editar | — | — |
| Salud y emergencias | Leer | Leer (contactos) | Leer (contactos) | Leer |
| Notas de cada oficina | Todas | Propias | Propias | Propias |
| Exportar SISEEMS | Sí | Sí | — | — |

## Pendientes conocidos del prototipo

1. La casilla de documentos entregados de Ventanilla usa una lista propia; debe leerse de CONFIG_DOCUMENTOS por trámite.
2. `CAT_CARRERAS.CLAVE_SISEEMS` y los códigos de estado civil distintos de SOLTERO deben confirmarse con Control Escolar.
3. Expedientes, padrón y movimientos viven en la base interna del artefacto; en el sistema final pasan a las tablas `expediente`, `alumno`, `inscripcion`, `movimiento`.
