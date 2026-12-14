# Orquestador de agentes

Aplicación web para que tres agentes (Analista, Desarrollador y QA) analicen un proyecto, trabajen en cadena y reporten avance y calidad.

Esta entrega es la **fase 4**: conectar repositorios, escanearlos, preguntar sobre el código, consultar el informe y auditar la calidad con métricas del propio repositorio. Las tareas y la gestión de usuarios siguen para más adelante.

## Requisitos

- JDK 21
- Node.js 22
- MongoDB en `localhost:27017`

No hace falta Docker.

## Configuración

```bash
copy .env.example .env
```

Edita `.env` antes de arrancar:

| Variable | Uso |
| --- | --- |
| `MONGODB_URI` | Conexión. Por defecto `mongodb://localhost:27017/orquestador_agentes`. |
| `APP_ADMIN_EMAIL` | Correo del primer administrador. |
| `APP_ADMIN_PASSWORD` | Contraseña de al menos 12 caracteres. No se escribe en logs ni en respuestas. |
| `APP_ADMIN_DISPLAY_NAME` | Nombre visible. Si se omite, queda `Administrador`. |
| `GITHUB_CLIENT_ID` | Opcional. Vacío desactiva el botón de GitHub. |
| `GITHUB_CLIENT_SECRET` | Opcional. Se usa solo para el flujo OAuth. |
| `APP_TOKEN_KEY` | Opcional. 32 bytes en Base64 para cifrar el token del repositorio con AES-GCM. Sin esta clave, un repositorio público se puede conectar, y uno que traiga token se rechaza. |

El administrador se crea al arrancar solo si la colección `users` está vacía. Si ya hay personas, el arranque no cambia contraseñas ni roles.

## Arranque

1. Deja MongoDB escuchando en el puerto 27017.
2. En `backend`, con las variables de `.env` en el entorno:

```bash
mvnw.cmd spring-boot:run
```

3. En `frontend`:

```bash
npm install
npm run dev
```

4. Abre [http://localhost:5173](http://localhost:5173). Vite reenvía `/api` y el callback de GitHub al puerto 8080 conservando el host, para que la cookie de sesión quede en el mismo origen.

## GitHub OAuth

Crea una OAuth App en GitHub y pon el Client ID y el Client Secret en `.env`. La URL de callback es `http://localhost:5173/login/oauth2/code/github`.

Solo entra una persona cuyo correo de GitHub ya esté en la colección `users` y con estado `ACTIVE`. Esta fase no crea usuarios desde GitHub y no activa invitaciones pendientes. El token de acceso de GitHub se usa para leer el correo y se retira de la sesión; no se guarda.

## Pruebas

```bash
cd backend
mvnw.cmd verify

cd ../frontend
npm test
npm run build
```

En Windows el comando es `mvnw.cmd`. En Linux es `./mvnw`.

Las pruebas de servicios usan JUnit 5 y Mockito. El flujo de inicio de sesión arranca un MongoDB en memoria y no necesita Docker ni un servidor MongoDB instalado.

## Roles

| Rol | Puede |
| --- | --- |
| `ADMIN` | Gestionar usuarios, proyectos y conexiones. También aprueba cambios y usa el chat. |
| `MEMBER` | Crear tareas, aprobar cambios y usar el chat. |
| `READONLY` | Ver informes, calidad y registros. No cambia nada. |

La pantalla para invitar y cambiar roles llega en la fase 6. El enlace «¿Olvidaste tu contraseña?» se muestra deshabilitado: el acceso lo da un administrador.

## API

Con el backend en marcha, la documentación queda en [http://localhost:8080/swagger-ui.html](http://localhost:8080/swagger-ui.html). Los errores de la API usan `application/problem+json` (RFC 7807).

Salud del proceso: `GET /actuator/health`. No se publican `env` ni otras rutas que puedan mostrar configuración.

## Proyectos y escaneo

Un administrador abre **Proyectos**, indica la URL `https://github.com/propietario/repo`, la rama y, si el repositorio es privado, un token. El token se cifra con AES-GCM antes de guardarse y no vuelve en las respuestas. Cualquier persona con sesión ve la lista y el avance. Eliminar pide confirmación y borra también los escaneos y el historial del chat.

El escaneo clona la rama en una carpeta temporal, lee los archivos permitidos y borra esa carpeta al terminar, también si falla. No entra en `node_modules`, `.git` ni `dist`, y salta `.env`, `*.key` y `*.pem`. El resultado guardado es el resumen y la lista de rutas relativas, sin el contenido. El avance llega al navegador por server-sent events.

Genera la clave con 32 bytes aleatorios en Base64. En PowerShell:

```powershell
[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }))
```

## Chat

**Chat** usa el proyecto más reciente. Si no hay ninguno, la vista queda vacía. La barra muestra «Revisando» mientras el escaneo sigue y «Listo» cuando terminó. Un administrador o un miembro elige Analista, Desarrollador o QA y escribe la pregunta. El historial queda en la colección `chat_messages`.

La respuesta cita rutas que el último escaneo completado realmente leyó, siempre en la línea 1 (`src/App.java:1`). Si ese escaneo no leyó archivos, la respuesta lo dice y no inventa rutas. El cliente de lenguaje es una interfaz; esta fase usa una implementación simulada que no llama a un modelo externo. El agente Desarrollador no escribe en `main` y esta fase no aplica cambios.

## Informe

**Informe** lista los proyectos conectados. Si no hay ninguno, la vista queda vacía. Un administrador puede eliminar un proyecto desde aquí; la confirmación avisa de que también se borran los escaneos y el chat.

El avance general es Análisis × 0,25 + Desarrollo × 0,50 + QA × 0,25. Análisis copia el porcentaje del último escaneo. Desarrollo sigue en 0. QA usa la puntuación de la auditoría de calidad más reciente. Sin esa auditoría, QA queda en 0.

La gráfica muestra los archivos leídos de cada escaneo guardado en `scans`. La tabla lista esos mismos escaneos, del más reciente al más antiguo. **Descargar texto** y **Descargar PDF** generan el mismo informe.

## Calidad

Durante el escaneo, y antes de borrar la carpeta temporal, se miden los archivos ya leídos (como máximo 1 MiB por archivo). No se guarda el código. La auditoría queda en `quality_audits`, ligada al escaneo, y se borra con el proyecto.

Un archivo con más de 300 líneas es un hallazgo medio. Un `.java`, `.js`, `.jsx` o `.py` que no es una prueba y no tiene pareja (`FooTest.java`, `foo.test.js`, `foo.spec.jsx`, `test_foo.py` o `foo_test.py`) también es medio. Un `TODO` o `FIXME`, o menos de un 5 % de comentarios en un archivo de más de 50 líneas, es bajo. Dos archivos con el mismo contenido son un duplicado medio. Un nombre como `secrets.yml`, `credentials.json` o que contenga `secret`, `credential` o `password` es alto. `.env`, `*.key` y `*.pem` siguen sin leerse.

La puntuación parte de 100 y resta 15, 8 o 3 según la severidad, con mínimo 0. **Calidad** muestra esa nota y los hallazgos por severidad, con la ruta del archivo. El informe usa la misma nota como porcentaje de QA y añade los hallazgos altos a Riesgos.

## Qué queda fuera de esta fase

Pipeline, agentes que aplican cambios y la administración de usuarios.
