# Documentación técnica · Sistema de Inscripciones y Servicios Escolares · CBTis No. 190

Esta carpeta describe el **prototipo** que hoy funciona con Google (GitHub Pages + Apps Script + Google Sheets + una app interna en claude.ai) y sirve de base para el **sistema interno** que correrá en un servidor y hosting propios de la escuela.

| Documento | Contenido |
|---|---|
| [ARQUITECTURA.md](ARQUITECTURA.md) | Componentes del prototipo, quién usa cada uno y cómo se pasan los datos. Arquitectura propuesta para el servidor de la escuela. |
| [BASE_DE_DATOS.md](BASE_DE_DATOS.md) | Diagrama entidad-relación actual (pestañas de la hoja) y propuesto (tablas relacionales), y diccionario de datos. |
| [FLUJOS.md](FLUJOS.md) | Flujos de nuevo ingreso, reinscripción, reingreso, ventanilla, inscripción y exportación a SISEEMS, con los estados de cada trámite. |
| [APP_SERVICIOS_ESCOLARES.md](APP_SERVICIOS_ESCOLARES.md) | Módulos de la app del personal, oficinas y permisos, y qué datos lee o escribe cada módulo. |
| [esquema_propuesto.sql](esquema_propuesto.sql) | DDL de referencia (PostgreSQL) para el sistema interno. |

Reglas que el sistema final debe conservar (vienen de `CLAUDE.md`):

- Datos de menores y de salud (LGPDPPSO): ningún endpoint público devuelve datos de salud ni la fila completa de un alumno; las vistas internas requieren cuenta institucional.
- Un registro existente no se sobrescribe desde el formulario público; los cambios del público quedan como pendientes de revisión.
- El consentimiento se guarda tal como se envió (casilla, fecha y hora, versión del aviso).
- Periodos `AAAA-AAAA-N`; trámites `NUEVO_INGRESO`, `REINSCRIPCION`, `REINGRESO`; estatus del periodo `PREINSCRITO`, `INSCRITO`, `CANCELADO`.
- El formato de la matrícula oficial es el layout de **SISEEMS** (22 columnas, ver BASE_DE_DATOS.md).

> Ningún archivo de esta carpeta contiene datos reales. Los ejemplos usan CURP ficticias.
