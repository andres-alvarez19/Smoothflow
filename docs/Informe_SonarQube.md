# Calidad con SonarQube

## Configuración

Se usa SonarQube Community Build en Docker (`http://localhost:9000`). El monorepo pnpm se analiza como **un solo proyecto** (`smoothflow`), definido en [`sonar-project.properties`](../sonar-project.properties):

| Workspace | Análisis estático | Cuenta para cobertura |
| --- | --- | --- |
| `apps/api` | Sí | Sí: pruebas unitarias (`apps/api/coverage/lcov.info`) y escenarios BDD (`apps/api/coverage-bdd/lcov.info`) |
| `packages/shared` | Sí | **No**: tipos, DTOs y esquemas; no genera reporte de cobertura |
| `apps/web` | Sí | **No**: aún no tiene pruebas automatizadas |

Quedan fuera de la **cobertura** (no de los demás análisis) el código que no es lógica de producción: las pruebas BDD (`apps/api/features`), las utilidades de prueba (`src/test-support`), los scripts de build, `drizzle.config.ts` y `seed.ts`. Las migraciones SQL se excluyen del análisis. La regla `S2068` (contraseña en el código) se ignora solo en pruebas BDD y utilidades de prueba, porque usan datos ficticios.

El reporte `lcov.info` se genera con rutas relativas a la raíz del monorepo para que SonarQube ubique los archivos.

## Cómo reproducir el análisis

1. Instalar SonarScanner CLI (descarga en zip) y agregarlo al `PATH`.
2. En SonarQube: crear el proyecto con clave `smoothflow` y generar un token de análisis.
3. Levantar la base de datos de pruebas BDD y, desde la raíz del repositorio, ejecutar:

```bash
pnpm bdd:db:up
pnpm install --frozen-lockfile
pnpm test:coverage
pnpm test:bdd:coverage
SONAR_TOKEN=<token> sonar-scanner -Dsonar.projectKey=smoothflow -Dsonar.host.url=http://localhost:9000
```

`pnpm test:coverage` mide las pruebas unitarias (Vitest) y `pnpm test:bdd:coverage` mide los escenarios BDD (Cucumber) con `c8`. SonarQube combina ambos reportes: una línea cubierta por cualquiera de los dos cuenta como cubierta, sin duplicarse. El script de BDD conserva solo las líneas con sentencias ejecutables, para que comentarios y líneas en blanco no distorsionen el porcentaje.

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
| SonarQube, código nuevo | Líneas modificadas desde la línea base | **87,2 %** (líneas: 84,2 %) |
| SonarQube, proyecto completo | Toda la API, unitarias + BDD | 42,3 % (líneas: 35,3 %) |

En los archivos que están en el alcance de Vitest, ambas herramientas coinciden (por ejemplo `auth.ts` y `patients.ts` al 100 %). El proyecto completo es más bajo porque incluye código sin pruebas unitarias, como `use-cases/owner.ts`, las rutas HTTP y buena parte de la infraestructura. El frontend (`apps/web`) y `shared` están excluidos de la cobertura.

### Evolución de los análisis (versión 0.1.0)

| Métrica | Línea base | Solo pruebas unitarias | Unitarias + BDD |
| --- | --- | --- | --- |
| Quality Gate | Passed (sin condiciones evaluadas) | Error | **Passed** |
| Cobertura de código nuevo | Sin datos | 66,0 % | **87,2 %** |
| Cobertura del proyecto | 7,6 % | 31,8 % | 42,3 % |
| Duplicación del proyecto / código nuevo | 1,5 % / sin datos | 1,4 % / 0,0 % | 1,4 % / 0,0 % |
| Issues Blocker / Critical | 0 / 0 | 0 / 0 | 0 / 0 |
| Issues abiertos | 44 | 43 | 42 |
| Bugs / Vulnerabilidades / Code smells | 40 / 4 / 0 | 40 / 3 / 0 | 40 / 2 / 0 |
| Fiabilidad / Seguridad / Mantenibilidad | C / C / A | C / C / A | C / B / A |
| Security Hotspots | 0 | 0 | 0 |

> Agregar capturas del *dashboard* de la línea base y del análisis final.

Un análisis intermedio dio 17,4 % de cobertura de código nuevo porque contaba las pruebas BDD como código de producción; se corrigió con las exclusiones descritas arriba.

### Cumplimiento de las metas

| Meta | Resultado |
| --- | --- |
| 0 Blocker/Critical | **Cumplida** (0 y 0) |
| Duplicación en código nuevo ≤ 3 % | **Cumplida** (0,0 %) |
| Cobertura de código nuevo ≥ 70 % | **Cumplida** (87,2 %) |

El Quality Gate (Sonar way, que exige 80 % de cobertura) pasa en Passed.

**Cómo se llegó al 87,2 %.** Con solo pruebas unitarias la cobertura de código nuevo era 66,0 %: 14 de las 38 líneas nuevas eran la función `extractPgErrorCode` de `appointment.repository.ts`, que solo ejercitan los escenarios BDD. Al incorporar la cobertura BDD, esa función quedó cubierta salvo 4 líneas. Quedan 6 líneas nuevas sin cubrir (4 en ese archivo y 2 en `timezone.ts`).

**Alcance de la afirmación.** La cobertura BDD mide la ejecución de código por escenarios con aserciones reales sobre la base de datos de pruebas; complementa a las pruebas unitarias, no las reemplaza, y los escenarios cubren pocos casos límite.

### Issues encontrados

| Regla | Cantidad | Ubicación | Evaluación |
| --- | --- | --- | --- |
| `typescript:S9383` Promesas sin manejar | 40 | 39 en `apps/web`, 1 en `apps/api/src/index.ts` | Por corregir |
| `docker:S6471` Contenedor ejecutado como `root` | 2 | Dockerfiles de `api` y `web` | Por corregir |

La regla `S2068` (contraseña en el código) dio falsos positivos en pruebas BDD y utilidades de prueba, que usan datos ficticios como `bdd-not-used`. Se ignora solo en esas carpetas con una regla en `sonar-project.properties`; no quedan issues de este tipo abiertos.

# Mejoras y Deuda Técnica

## Mejoras realizadas

- Importación de la cobertura de la API en SonarQube, con rutas relativas a la raíz del monorepo.
- Configuración de SonarQube para el monorepo analizado con SonarScanner CLI.
- Clasificación correcta del código: pruebas BDD, utilidades y scripts fuera de la cobertura, con lo que la cobertura de código nuevo pasó de 17,4 % a 66,0 %.
- Incorporación de la cobertura de los escenarios BDD (`pnpm test:bdd:coverage`), que llevó la cobertura de código nuevo a 87,2 % y dejó el Quality Gate en Passed.

## Deuda técnica identificada

| # | Deuda | Impacto | Prioridad |
| --- | --- | --- | --- |
| 1 | Casos de uso de administración (`owner.ts`) y auditoría sin pruebas unitarias | La lógica de administración de personal no está verificada | Alta |
| 2 | Adaptadores e infraestructura sin cobertura (autenticación, cifrado, auditoría) | Riesgo en requisitos legales (Leyes 19.628 y 20.584) | Alta |
| 3 | Frontend sin pruebas automatizadas | Excluido de la cobertura; regresiones no detectadas | Media |
| 4 | El workflow de despliegue falla: falta el servidor (`missing server host`) | No hay despliegue automático | Media |
| 5 | `package.json` declara `vitest ^3.2.4`, pero un *override* instala 4.1.12 | Versión declarada engañosa | Baja |
| 6 | Los Dockerfiles usan pnpm 10.13.1 y el proyecto declara pnpm 12 | Instalaciones no reproducibles | Baja |
| 9 | La cobertura BDD depende de `c8` y de un filtro propio (`apps/api/scripts/bdd-coverage.mjs`) y requiere la base de datos de pruebas levantada | No se puede automatizar en CI sin un servicio de base de datos; mantenimiento adicional | Media |
| 7 | 40 promesas sin manejar (`S9383`) | Errores que pueden pasar inadvertidos | Media |
| 8 | Contenedores Docker ejecutados como `root` (`S6471`) | Mayor impacto si el contenedor es comprometido | Media |

## Plan para el Avance 03

| Orden | Acción | Criterio de término |
| --- | --- | --- |
| 1 | Corregir las promesas sin manejar y usar usuarios sin privilegios en Docker; marcar los falsos positivos | 0 issues abiertos, 0 Blocker/Critical |
| 2 | Pruebas unitarias de `owner.ts`, `audit.ts` y de `extractPgErrorCode` (hoy solo cubierta por BDD) | ≥ 70 % de cobertura unitaria en `use-cases` |
| 3 | Pruebas de integración de autenticación, cifrado y auditoría | Flujos principales y de error cubiertos |
| 4 | Automatizar la cobertura BDD en CI (servicio PostgreSQL) y análisis de SonarQube en el pipeline | Quality Gate verificado en cada pull request |
| 5 | Pruebas del frontend (Vitest + Testing Library) y retiro de la exclusión `apps/web/**` | El frontend cuenta para la cobertura |
| 6 | Ordenar versiones (`packageManager`, `vitest`) y configurar el despliegue | CI y despliegue en verde |
