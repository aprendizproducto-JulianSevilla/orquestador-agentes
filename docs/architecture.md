# Arquitectura — fase 3

Monorepo con `backend` (Java 21, Spring Boot 3.5), `frontend` (React, Vite, JavaScript) y MongoDB. La base se llama `orquestador_agentes`. No usamos Docker ni migraciones SQL.

## Paquetes

Cada funcionalidad vive en su paquete, con controlador, servicio y repositorio separados. Los DTO no son entidades.

| Paquete | Contenido |
| --- | --- |
| `auth` | Correo/contraseña, GitHub OAuth, sesión. |
| `users` | Persona, rol, estado y política de permisos. Colección `users`. |
| `audit` | Quién hizo cada acción. Colección `audit_events`. |
| `config` | Seguridad, semilla del administrador y OAuth. |
| `crypto` | AES-256-GCM para el token del repositorio. |
| `projects` | URL de GitHub, rama y token cifrado. Colección `projects`. |
| `scans` | Clonado temporal, lectura y avance por SSE. Colección `scans`. |
| `chat` | Historial por proyecto y citas `archivo:1`. Colección `chat_messages`. |
| `reports` | Informe calculado al consultarlo. El historial reutiliza `scans`. |

`agents`, `tasks` y `quality` se agregan en las fases siguientes.

Los documentos usan el id asignado por la aplicación. El correo es único. `githubId` también, y el índice es disperso para permitir varias personas sin cuenta de GitHub. No hay transacciones de varios documentos: un MongoDB local en el puerto 27017 no es un replica set.

## Sesión

La sesión es una cookie HTTP (`SameSite=Lax`, `HttpOnly`). El navegador envía `X-XSRF-TOKEN`, leído de la cookie `XSRF-TOKEN`, en cada POST. No hay JWT.

El principal de la sesión es `UserPrincipal`: id, correo, nombre y rol. No incluye el hash de la contraseña ni el token de GitHub.

## Quién puede entrar

Estados: `INVITED`, `ACTIVE`, `DISABLED`. Solo `ACTIVE` inicia sesión.

El primer administrador se crea al arrancar si la colección `users` está vacía y `app.admin.email` tiene valor. La contraseña se guarda con BCrypt. El fallo de contraseña, de cuenta inactiva o de usuario desconocido responde con el mismo mensaje. La auditoría sí distingue la causa, con un código corto.

GitHub exige el scope `read:user` y `user:email`. Si el perfil no trae correo, se consulta `/user/emails` y se usa el verificado. Un correo que no está en `users` recibe `not_invited` y no se crea el documento.

## Errores

`ProblemDetail` con `type` `about:blank`, `title`, `status`, `detail`, `instance` y `code`. La validación añade `errors[]` con `field` y `message`. El cuerpo ilegible no se copia a la respuesta.

## Pruebas

Los servicios se prueban con Mockito. El flujo de login arranca un MongoDB en memoria. Las pruebas no usan Docker.

## Avance y cifrado

El avance general es Análisis × 0,25 + Desarrollo × 0,50 + QA × 0,25. Hoy Análisis copia el porcentaje del último escaneo y las otras dos áreas valen 0, así que un escaneo completado deja el total en 25 %. Hecho, Pendiente y Riesgos se arman con el repositorio, el escaneo y el conteo de mensajes; no hay una colección de hallazgos. El token del repositorio se guarda cifrado con AES-256-GCM y un IV nuevo por valor; el id del proyecto va como dato asociado. El escaneo persiste el resumen y las rutas relativas leídas. El contenido de los archivos se descarta al borrar la carpeta temporal.

El Markdown y el PDF salen del mismo texto del informe. La descarga queda auditada como `REPORT_EXPORTED`, con el formato y sin el cuerpo del archivo.

El chat usa esas rutas y cita cada archivo en la línea 1. `LlmClient` es la interfaz; `MockLlmClient` responde sin un modelo externo y el servicio descarta cualquier cita cuya ruta no esté en el escaneo o cuya línea no sea 1. El historial vive en `chat_messages` y se borra con el proyecto.
