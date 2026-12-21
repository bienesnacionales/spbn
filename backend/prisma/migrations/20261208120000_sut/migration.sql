-- SUT: perfiles con capacidad, asignaciones, actividades externas/sub-hitos, hitos externos, holgura, plantillas, registros, líneas base.

-- CreateTable
CREATE TABLE "Perfil" (
    "id" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "cantidad" INTEGER NOT NULL DEFAULT 1,
    "horasSemana" INTEGER NOT NULL DEFAULT 40,
    "dedicacion" INTEGER NOT NULL DEFAULT 100,

    CONSTRAINT "Perfil_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Asignacion" (
    "id" TEXT NOT NULL,
    "tareaId" TEXT NOT NULL,
    "perfilId" TEXT NOT NULL,
    "horas" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Asignacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Plantilla" (
    "id" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "etapas" JSONB NOT NULL,

    CONSTRAINT "Plantilla_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Registro" (
    "id" TEXT NOT NULL,
    "tareaId" TEXT NOT NULL,
    "perfilId" TEXT NOT NULL,
    "semana" TIMESTAMP(3) NOT NULL,
    "horas" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "motivo" TEXT,

    CONSTRAINT "Registro_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LineaBase" (
    "id" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "aprobadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "snapshot" JSONB NOT NULL,

    CONSTRAINT "LineaBase_pkey" PRIMARY KEY ("id")
);

-- Migrate Proyecto.perfiles (String[]) to Perfil rows, then drop the column
INSERT INTO "Perfil" ("id", "proyectoId", "nombre") SELECT 'pf' || md5(p.id || ':' || g.nombre), p.id, g.nombre FROM "Proyecto" p CROSS JOIN LATERAL unnest(p."perfiles") WITH ORDINALITY g(nombre, idx);
ALTER TABLE "Proyecto" DROP COLUMN "perfiles";

-- Iniciativa: perfil (name) -> perfilId, externo, orden
ALTER TABLE "Iniciativa" ADD COLUMN "perfilId" TEXT;
ALTER TABLE "Iniciativa" ADD COLUMN "externo" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Iniciativa" ADD COLUMN "orden" INTEGER NOT NULL DEFAULT 0;
UPDATE "Iniciativa" i SET "perfilId" = pf.id FROM "Perfil" pf JOIN "Pilar" pl ON pl."proyectoId" = pf."proyectoId" WHERE i."pilarId" = pl.id AND pf."nombre" = i."perfil";
ALTER TABLE "Iniciativa" DROP COLUMN "perfil";

-- Tarea: externa/actor/diasEspera/esHito; drop perfil
ALTER TABLE "Tarea" ADD COLUMN "externa" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Tarea" ADD COLUMN "actor" TEXT;
ALTER TABLE "Tarea" ADD COLUMN "diasEspera" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Tarea" ADD COLUMN "esHito" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Tarea" DROP COLUMN "perfil";

-- Holgura on relations
ALTER TABLE "Conexion" ADD COLUMN "holgura" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "RelacionActividad" ADD COLUMN "holgura" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE UNIQUE INDEX "Asignacion_tareaId_perfilId_key" ON "Asignacion"("tareaId", "perfilId");
CREATE UNIQUE INDEX "Registro_tareaId_perfilId_semana_key" ON "Registro"("tareaId", "perfilId", "semana");

-- AddForeignKey
ALTER TABLE "Perfil" ADD CONSTRAINT "Perfil_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Iniciativa" ADD CONSTRAINT "Iniciativa_perfilId_fkey" FOREIGN KEY ("perfilId") REFERENCES "Perfil"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Asignacion" ADD CONSTRAINT "Asignacion_tareaId_fkey" FOREIGN KEY ("tareaId") REFERENCES "Tarea"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Asignacion" ADD CONSTRAINT "Asignacion_perfilId_fkey" FOREIGN KEY ("perfilId") REFERENCES "Perfil"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Plantilla" ADD CONSTRAINT "Plantilla_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Registro" ADD CONSTRAINT "Registro_tareaId_fkey" FOREIGN KEY ("tareaId") REFERENCES "Tarea"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Registro" ADD CONSTRAINT "Registro_perfilId_fkey" FOREIGN KEY ("perfilId") REFERENCES "Perfil"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LineaBase" ADD CONSTRAINT "LineaBase_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;
