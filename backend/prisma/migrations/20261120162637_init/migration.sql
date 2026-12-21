-- CreateEnum
CREATE TYPE "Prioridad" AS ENUM ('Alta', 'Media', 'Baja');

-- CreateEnum
CREATE TYPE "Estado" AS ENUM ('No iniciado', 'En proceso', 'Completado');

-- CreateTable
CREATE TABLE "Proyecto" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "fecha_deadline" TIMESTAMP(3) NOT NULL,
    "estado" "Estado" NOT NULL DEFAULT 'No iniciado',

    CONSTRAINT "Proyecto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pilar" (
    "id" TEXT NOT NULL,
    "proyecto_id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "orden" INTEGER NOT NULL,

    CONSTRAINT "Pilar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Iniciativa" (
    "id" TEXT NOT NULL,
    "pilar_id" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "objetivo" TEXT NOT NULL,
    "estado" "Estado" NOT NULL DEFAULT 'No iniciado',
    "prioridad" "Prioridad" NOT NULL DEFAULT 'Media',
    "responsable_id" TEXT NOT NULL,
    "lider_ejecucion" TEXT NOT NULL,
    "deadline" TIMESTAMP(3) NOT NULL,
    "startMes" INTEGER NOT NULL DEFAULT 0,
    "durationMes" INTEGER NOT NULL DEFAULT 1,
    "progress" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "posicion_x" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "posicion_y" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "Iniciativa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tarea" (
    "id" TEXT NOT NULL,
    "iniciativa_id" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "planner_task_id" TEXT,

    CONSTRAINT "Tarea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subtarea" (
    "id" TEXT NOT NULL,
    "tarea_id" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Subtarea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Conexion" (
    "id" TEXT NOT NULL,
    "proyecto_id" TEXT NOT NULL,
    "from_iniciativa_id" TEXT NOT NULL,
    "to_iniciativa_id" TEXT NOT NULL,

    CONSTRAINT "Conexion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Pilar_proyecto_id_orden_key" ON "Pilar"("proyecto_id", "orden");

-- CreateIndex
CREATE UNIQUE INDEX "Conexion_from_iniciativa_id_to_iniciativa_id_key" ON "Conexion"("from_iniciativa_id", "to_iniciativa_id");

-- AddForeignKey
ALTER TABLE "Pilar" ADD CONSTRAINT "Pilar_proyecto_id_fkey" FOREIGN KEY ("proyecto_id") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Iniciativa" ADD CONSTRAINT "Iniciativa_pilar_id_fkey" FOREIGN KEY ("pilar_id") REFERENCES "Pilar"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tarea" ADD CONSTRAINT "Tarea_iniciativa_id_fkey" FOREIGN KEY ("iniciativa_id") REFERENCES "Iniciativa"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subtarea" ADD CONSTRAINT "Subtarea_tarea_id_fkey" FOREIGN KEY ("tarea_id") REFERENCES "Tarea"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conexion" ADD CONSTRAINT "Conexion_proyecto_id_fkey" FOREIGN KEY ("proyecto_id") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conexion" ADD CONSTRAINT "Conexion_from_iniciativa_id_fkey" FOREIGN KEY ("from_iniciativa_id") REFERENCES "Iniciativa"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conexion" ADD CONSTRAINT "Conexion_to_iniciativa_id_fkey" FOREIGN KEY ("to_iniciativa_id") REFERENCES "Iniciativa"("id") ON DELETE CASCADE ON UPDATE CASCADE;
