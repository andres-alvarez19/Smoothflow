# Calidad con SonarQube

## Configuración

Se usa SonarQube Community Build en Docker (`http://localhost:9000`). El monorepo pnpm se analiza como **un solo proyecto** (`smoothflow`), definido en [`sonar-project.properties`](../sonar-project.properties):

| Workspace | Análisis estático | Cuenta para cobertura |
| --- | --- | --- |
| `apps/api` | Sí | Sí (`apps/api/coverage/lcov.info`) |
| `packages/shared` | Sí | **No**: tipos, DTOs y esquemas; no genera reporte de cobertura |
| `apps/web` | Sí | **No**: aún no tiene pruebas automatizadas |

Quedan fuera de la **cobertura** (no de los demás análisis) el código que no es lógica de producción: las pruebas BDD (`apps/api/features`), las utilidades de prueba (`src/test-support`), los scripts de build, `drizzle.config.ts` y `seed.ts`. Las migraciones SQL se excluyen del análisis. La regla `S2068` (contraseña en el código) se ignora solo en pruebas BDD y utilidades de prueba, porque usan datos ficticios.

El reporte `lcov.info` se genera con rutas relativas a la raíz del monorepo para que SonarQube ubique los archivos.

## Cómo reproducir el análisis

1. Instalar SonarScanner CLI (descarga en zip) y agregarlo al `PATH`.
2. En SonarQube: crear el proyecto con clave `smoothflow` y generar un token de análisis.
3. En la terminal, desde la raíz del repositorio:

```bash
pnpm install --frozen-lockfile
pnpm test:coverage
SONAR_TOKEN=<token> sonar-scanner -Dsonar.host.url=http://localhost:9000
```

## Quality Gate

El proyecto usa el gate por defecto, **Sonar way**, cuyas condiciones aplican solo al código nuevo:

| Condición (código nuevo) | Sonar way | Meta del avance |
| --- | --- | --- |
| Issues nuevos | 0 | 0 Blocker/Critical |
| Duplicación | ≤ 3 % | ≤ 3 % |
| Cobertura | ≥ 80 % | ≥ 70 % |
| Security Hotspots revisados | 100 % | – |

Sonar way es más estricto que las metas del avance. La meta de 0 Blocker/Critical sobre el código total se verifica directamente en los resultados.

**Código nuevo:** el primer análisis (versión 0.1.0) es la línea base; los cambios posteriores se consideran código nuevo. Community Build analiza una sola rama.

## Resultados

### Alcance de cada cifra de cobertura

Las cifras no son comparables entre sí, porque miden alcances distintos:

| Cifra | Alcance | Valor |
| --- | --- | --- |
| Vitest | Solo los módulos de los casos de uso UC1–UC5 y UC13 (301 líneas) | 82,4 % de líneas, 100 pruebas aprobadas |
| SonarQube, proyecto completo | Toda la API (cifras de antes de excluir `shared`; se actualizan en el siguiente análisis) | 31,8 % (líneas: 22,9 %) |
| SonarQube, código nuevo | Líneas modificadas desde la línea base | 66,0 % |

En los archivos que están en el alcance de Vitest, ambas herramientas coinciden (por ejemplo `auth.ts` y `patients.ts` al 100 %). La diferencia viene de archivos sin pruebas unitarias, como `use-cases/owner.ts`, las rutas HTTP y la infraestructura.

### Evolución de los análisis (versión 0.1.0)

| Métrica | 1.º: línea base | 3.º: configuración final |
| --- | --- | --- |
| Quality Gate | Passed (sin condiciones evaluadas) | **Error** |
| Cobertura del proyecto | 7,6 % | 31,8 % |
| Cobertura de código nuevo | Sin datos | 66,0 % (meta 70 %) |
| Duplicación del proyecto / código nuevo | 1,5 % / sin datos | 1,4 % / 0,0 % |
| Issues Blocker / Critical | 0 / 0 | 0 / 0 |
| Issues abiertos | 44 | 43 |
| Bugs / Vulnerabilidades / Code smells | 40 / 4 / 0 | 40 / 3 / 0 |
| Fiabilidad / Seguridad / Mantenibilidad | C / C / A | C / C / A |
| Security Hotspots | 0 | 0 |

> Agregar capturas del *dashboard* de cada análisis.

El segundo análisis (cobertura de código nuevo 17,4 %) usó una configuración que contaba las pruebas BDD como código de producción; se corrigió con las exclusiones descritas arriba.

### Cumplimiento de las metas

| Meta | Estado |
| --- | --- |
| 0 Blocker/Critical | **Cumplida** (0 y 0) |
| Duplicación en código nuevo ≤ 3 % | **Cumplida** (0,0 %) |
| Cobertura de código nuevo ≥ 70 % | **No cumplida**: 66,0 % |

El Quality Gate falla porque Sonar way exige 80 % de cobertura en código nuevo. Aun con el umbral de 70 % del avance, faltan 4 puntos.

La causa está identificada: de las 38 líneas nuevas medibles, 16 no tienen cobertura y 14 de ellas son la función `extractPgErrorCode` de `appointment.repository.ts`, que solo ejercitan las pruebas BDD (que no entran al reporte). Las otras 2 están en `timezone.ts`. Cubrir esa función con una prueba subiría la cobertura de código nuevo, según mi estimación, por encima del 90 %; se confirmará con el siguiente análisis.

### Issues encontrados

| Regla | Cantidad | Ubicación | Evaluación |
| --- | --- | --- | --- |
| `typescript:S9383` Promesas sin manejar | 40 | 39 en `apps/web`, 1 en `apps/api/src/index.ts` | Por corregir |
| `docker:S6471` Contenedor ejecutado como `root` | 2 | Dockerfiles de `api` y `web` | Por corregir |
| `typescript:S2068` Credencial en el código | 1 | `apps/api/src/test-support/builders.ts` | Falso positivo (dato ficticio) |

Las contraseñas de las pruebas BDD (`bdd-not-used` y similares) son datos ficticios y se ignoran con una regla en `sonar-project.properties`.

# Mejoras y Deuda Técnica

## Mejoras realizadas

- Importación de la cobertura de la API en SonarQube, con rutas relativas a la raíz del monorepo.
- Configuración de SonarQube para el monorepo analizado con SonarScanner CLI.
- Clasificación correcta del código: pruebas BDD, utilidades y scripts fuera de la cobertura, con lo que la cobertura de código nuevo pasó de 17,4 % a 66,0 %.

## Deuda técnica identificada

| # | Deuda | Impacto | Prioridad |
| --- | --- | --- | --- |
| 1 | Casos de uso de administración (`owner.ts`) y auditoría sin pruebas unitarias | La lógica de administración de personal no está verificada | Alta |
| 2 | Adaptadores e infraestructura sin cobertura (autenticación, cifrado, auditoría) | Riesgo en requisitos legales (Leyes 19.628 y 20.584) | Alta |
| 3 | Frontend sin pruebas automatizadas | Excluido de la cobertura; regresiones no detectadas | Media |
| 4 | El workflow de despliegue falla: falta el servidor (`missing server host`) | No hay despliegue automático | Media |
| 5 | `package.json` declara `vitest ^3.2.4`, pero un *override* instala 4.1.12 | Versión declarada engañosa | Baja |
| 6 | Los Dockerfiles usan pnpm 10.13.1 y el proyecto declara pnpm 12 | Instalaciones no reproducibles | Baja |
| 9 | Cobertura de la capa de repositorios solo vía pruebas BDD, que no se importan a SonarQube | Cobertura de código nuevo subestimada (66,0 %) | Media |
| 7 | 40 promesas sin manejar (`S9383`) | Errores que pueden pasar inadvertidos | Media |
| 8 | Contenedores Docker ejecutados como `root` (`S6471`) | Mayor impacto si el contenedor es comprometido | Media |

## Plan para el Avance 03

| Orden | Acción | Criterio de término |
| --- | --- | --- |
| 1 | Corregir las promesas sin manejar y usar usuarios sin privilegios en Docker; marcar los falsos positivos | 0 issues abiertos, 0 Blocker/Critical |
| 2 | Pruebas unitarias de `owner.ts` y `audit.ts`, y de `extractPgErrorCode` | ≥ 70 % en `use-cases` y ≥ 70 % en código nuevo |
| 3 | Pruebas de integración de autenticación, cifrado y auditoría | Flujos principales y de error cubiertos |
| 4 | Incorporar la cobertura de los escenarios BDD al reporte | lcov combinado importado en SonarQube |
| 5 | Pruebas del frontend (Vitest + Testing Library) y retiro de la exclusión `apps/web/**` | El frontend cuenta para la cobertura |
| 6 | Ordenar versiones (`packageManager`, `vitest`) y configurar el despliegue | CI y despliegue en verde |
