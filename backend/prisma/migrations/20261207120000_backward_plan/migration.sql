-- Backward planning: proyecto objetivo/perfiles/metricas, iniciativa perfil, tarea horas/persona/perfil, relaciones entre actividades.

-- AlterTable
ALTER TABLE "Proyecto" ADD COLUMN "objetivo" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Proyecto" ADD COLUMN "perfiles" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Iniciativa" ADD COLUMN "perfil" TEXT;
ALTER TABLE "Iniciativa" ADD COLUMN "espera" TEXT;
ALTER TABLE "Iniciativa" ADD COLUMN "esperaHasta" TIMESTAMP(3);
ALTER TABLE "Tarea" ADD COLUMN "horas" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Tarea" ADD COLUMN "personaId" TEXT;
ALTER TABLE "Tarea" ADD COLUMN "perfil" TEXT;
ALTER TABLE "Tarea" ADD COLUMN "espera" TEXT;
ALTER TABLE "Tarea" ADD COLUMN "esperaHasta" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "Metrica" (
    "id" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "meta" TEXT NOT NULL,
    "unidad" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "Metrica_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RelacionActividad" (
    "id" TEXT NOT NULL,
    "fromTareaId" TEXT NOT NULL,
    "toTareaId" TEXT NOT NULL,

    CONSTRAINT "RelacionActividad_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RelacionActividad_fromTareaId_toTareaId_key" ON "RelacionActividad"("fromTareaId", "toTareaId");

-- AddForeignKey
ALTER TABLE "Metrica" ADD CONSTRAINT "Metrica_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tarea" ADD CONSTRAINT "Tarea_personaId_fkey" FOREIGN KEY ("personaId") REFERENCES "Persona"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RelacionActividad" ADD CONSTRAINT "RelacionActividad_fromTareaId_fkey" FOREIGN KEY ("fromTareaId") REFERENCES "Tarea"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RelacionActividad" ADD CONSTRAINT "RelacionActividad_toTareaId_fkey" FOREIGN KEY ("toTareaId") REFERENCES "Tarea"("id") ON DELETE CASCADE ON UPDATE CASCADE;
