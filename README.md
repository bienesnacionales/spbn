# SPBN · Sistema de Planificación de Bienes Nacionales

Plataforma web para planificar proyectos con **planificación inversa** ("Gantt invertida"): se parte del objetivo y la **fecha final** del proyecto y el sistema calcula hacia atrás las fechas de líneas de trabajo, hitos y actividades, según las horas de cada actividad y la disponibilidad real de las personas asignadas.

## Funcionalidades

- **Proyecto:** objetivo, fecha final, métricas (indicador, definición, unidad, línea base, meta y fechas), líneas de trabajo y equipo.
- **Personas:** directorio global de funcionarios del ministerio; cada persona se asigna a proyectos con un % de dedicación (la suma entre proyectos no puede superar 100 %).
- **Recursos:** equipo del proyecto, dedicación, carga y mapa de calor semanal por persona.
- **Red de hitos:** hitos por línea de trabajo y sus dependencias; botones **+** en los bordes para crear hitos ya conectados.
- **Actividades:** horas por persona, dependencias, espera, checklist y estado manual (Disponible, En curso, Hecha); vista "¿Qué puedo avanzar?".
- **Kanban, Gantt y Project Board:** Gantt con zoom, ruta crítica y resaltado de predecesores/sucesores.
- **Seguimiento:** plan semanal congelado contra horas ejecutadas, motivos de desvío y registro retroactivo.
- **Capacidad:** carga por persona.

## Stack

| Capa | Tecnología |
|---|---|
| Frontend | Next.js 16, React 19, TypeScript, Zustand, Tailwind/CSS |
| Backend | Node.js, Express 5, TypeScript, Prisma 7, Zod |
| Base de datos | PostgreSQL |
| Pruebas | Vitest, Playwright, Supertest |

Integración opcional con Microsoft Planner (`@azure/msal-node`), desactivada si las variables `MS_*` están vacías.

## Requisitos

- Node.js 24 LTS y npm.
- PostgreSQL 14+ (local o en Docker).

## Instalación

### 1. Base de datos

Con Docker:

```sh
docker run -d --name spbn-db -p 5434:5432 \
  -e POSTGRES_USER=planificador -e POSTGRES_PASSWORD=localdev -e POSTGRES_DB=planificador \
  postgres:16
docker exec spbn-db psql -U planificador -c "CREATE DATABASE planificador_test;"
```

O en un PostgreSQL local (en `psql`):

```sql
CREATE ROLE planificador LOGIN PASSWORD 'localdev' CREATEDB;
CREATE DATABASE planificador OWNER planificador;
CREATE DATABASE planificador_test OWNER planificador;
```

La contraseña `localdev` es solo para desarrollo local; cámbiala en cualquier otro entorno.

### 2. Backend (puerto 4000)

```sh
cd backend
npm ci
cp .env.example .env      # PowerShell: Copy-Item .env.example .env
```

Edita `backend/.env` (ajusta el puerto a 5434 si usas Docker):

```dotenv
DATABASE_URL=postgresql://planificador:localdev@localhost:5434/planificador
TEST_DATABASE_URL=postgresql://planificador:localdev@localhost:5434/planificador_test
API_KEY=una-clave-aleatoria-larga
FRONTEND_ORIGIN=http://localhost:3000
PORT=4000
```

```sh
npm run generate   # genera el cliente Prisma
npm run migrate    # aplica migraciones
npm run seed       # datos de ejemplo (opcional)
npm run dev
```

Comprobación: `http://localhost:4000/health` → `{"status":"ok"}`.

### 3. Frontend (puerto 3000)

```sh
cd frontend
npm ci
cp .env.example .env.local   # PowerShell: Copy-Item .env.example .env.local
```

Modos de datos en `frontend/.env.local`:

- **Demo (`DATA_MODE=mock`):** no necesita backend; los datos se guardan en el navegador.
- **API (`DATA_MODE=api`):** usa el backend y PostgreSQL.

```dotenv
DATA_MODE=api
BACKEND_URL=http://localhost:4000
BACKEND_API_KEY=la-misma-clave-API_KEY-del-backend
```

```sh
npm run dev
```

Abrir http://localhost:3000. Reinicia `npm run dev` después de cambiar el modo o las credenciales.

## Comprobaciones

```sh
# frontend
npx tsc --noEmit
npm test
npm run test:e2e        # requiere: npx playwright install chromium (modo mock)

# backend (usa la base _test; los tests borran sus datos)
npx tsc --noEmit
npm test
```

## Reglas de planificación

- **Única fecha ingresada:** la fecha final del proyecto. Las fechas de líneas, hitos y actividades se calculan.
- **Días laborables:** lunes a viernes.
- **Capacidad por persona:** `HH/día = horasSemana × dedicación % / 5`. Una persona no trabaja más horas por día que su capacidad; actividades de distintas personas corren en paralelo.
- **Horas de una actividad:** suma de las horas asignadas a sus personas. Si no tiene asignaciones, se usan las del responsable de la actividad o del hito.
- **Dependencias:** siempre fin-a-inicio, entre hitos (conexiones) y entre actividades del mismo hito, con holgura opcional en días; no se permiten ciclos.
- **Cálculo hacia atrás:** los hitos sin sucesores terminan en la fecha final; los demás terminan antes del inicio de sus sucesores. Si el inicio requerido ya pasó, el proyecto figura atrasado.
- **Proyección (nivelación):** simulación día a día desde hoy con las horas restantes y la capacidad de cada persona; calcula el fin proyectado y los días de atraso.
- **Disponibilidad:** una actividad está bloqueada si está en espera o si sus predecesoras no están terminadas. Se puede desbloquear manualmente (Disponible / En curso) y volver a respetar dependencias.
- **Progreso sin cascada:** el avance de una actividad sale de su checklist o de su estado; el de un hito, de sus actividades. Completar un hito no completa sus sucesores.
- **Seguimiento:** el plan de cada semana se congela la primera vez que se carga. Al marcar una actividad como Hecha se guarda la fecha y se registran sus horas restantes en la semana actual; las horas se pueden corregir o registrar a mano en cualquier semana.

## Seguridad

- No subir archivos `.env`; solo las plantillas `.env.example`.
- La clave `BACKEND_API_KEY` solo la conoce el servidor Next (nunca usar `NEXT_PUBLIC_`); el navegador llama a `/api/backend/...` y Next reenvía al backend.
- El proyecto no tiene login todavía: usarlo solo en red local o confiable hasta agregar autenticación.
- No exponer PostgreSQL públicamente.

## Estructura

```text
backend/    API Express, esquema y migraciones Prisma, seed y pruebas
frontend/   Aplicación Next.js (componentes, cálculo de planificación, estilos y pruebas)
```
