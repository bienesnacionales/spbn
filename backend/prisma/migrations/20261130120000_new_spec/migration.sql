-- New spec: drop legacy tables/enums and recreate the model (Proyecto -> Pilar -> Iniciativa).
DROP TABLE IF EXISTS "Subtarea" CASCADE;
DROP TABLE IF EXISTS "Tarea" CASCADE;
DROP TABLE IF EXISTS "Conexion" CASCADE;
DROP TABLE IF EXISTS "Iniciativa" CASCADE;
DROP TABLE IF EXISTS "Pilar" CASCADE;
DROP TABLE IF EXISTS "Proyecto" CASCADE;
DROP TABLE IF EXISTS "Persona" CASCADE;
DROP TYPE IF EXISTS "Estado";
DROP TYPE IF EXISTS "Prioridad";

-- CreateEnum
CREATE TYPE "Prioridad" AS ENUM ('High', 'Medium', 'Low');

-- CreateEnum
CREATE TYPE "Estado" AS ENUM ('Backlog', 'Todo', 'In progress', 'In review', 'Done');

-- CreateTable
CREATE TABLE "Persona" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "rol" TEXT NOT NULL,
    "disponibilidadSemanal" INTEGER NOT NULL,

    CONSTRAINT "Persona_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Proyecto" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "fechaInicio" TIMESTAMP(3) NOT NULL,
    "fechaLimite" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Proyecto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pilar" (
    "id" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Pilar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Iniciativa" (
    "id" TEXT NOT NULL,
    "pilarId" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "estado" "Estado" NOT NULL DEFAULT 'Backlog',
    "prioridad" "Prioridad" NOT NULL DEFAULT 'Medium',
    "personaId" TEXT,
    "start" TIMESTAMP(3) NOT NULL,
    "end" TIMESTAMP(3) NOT NULL,
    "progress" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "horasEstimadas" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Iniciativa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tarea" (
    "id" TEXT NOT NULL,
    "iniciativaId" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "planner_task_id" TEXT,

    CONSTRAINT "Tarea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subtarea" (
    "id" TEXT NOT NULL,
    "tareaId" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Subtarea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Conexion" (
    "id" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "fromIniciativaId" TEXT NOT NULL,
    "toIniciativaId" TEXT NOT NULL,

    CONSTRAINT "Conexion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Conexion_fromIniciativaId_toIniciativaId_key" ON "Conexion"("fromIniciativaId", "toIniciativaId");

-- AddForeignKey
ALTER TABLE "Pilar" ADD CONSTRAINT "Pilar_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Iniciativa" ADD CONSTRAINT "Iniciativa_pilarId_fkey" FOREIGN KEY ("pilarId") REFERENCES "Pilar"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Iniciativa" ADD CONSTRAINT "Iniciativa_personaId_fkey" FOREIGN KEY ("personaId") REFERENCES "Persona"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tarea" ADD CONSTRAINT "Tarea_iniciativaId_fkey" FOREIGN KEY ("iniciativaId") REFERENCES "Iniciativa"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subtarea" ADD CONSTRAINT "Subtarea_tareaId_fkey" FOREIGN KEY ("tareaId") REFERENCES "Tarea"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conexion" ADD CONSTRAINT "Conexion_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conexion" ADD CONSTRAINT "Conexion_fromIniciativaId_fkey" FOREIGN KEY ("fromIniciativaId") REFERENCES "Iniciativa"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conexion" ADD CONSTRAINT "Conexion_toIniciativaId_fkey" FOREIGN KEY ("toIniciativaId") REFERENCES "Iniciativa"("id") ON DELETE CASCADE ON UPDATE CASCADE;
