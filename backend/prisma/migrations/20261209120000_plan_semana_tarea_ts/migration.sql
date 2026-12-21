ALTER TABLE "Tarea" ADD COLUMN "iniciadaEn" TIMESTAMP(3);
ALTER TABLE "Tarea" ADD COLUMN "completadaEn" TIMESTAMP(3);
CREATE TABLE "PlanSemana" (
  "id" TEXT NOT NULL,
  "proyectoId" TEXT NOT NULL,
  "semana" TIMESTAMP(3) NOT NULL,
  "filas" JSONB NOT NULL,
  "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlanSemana_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PlanSemana_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PlanSemana_proyectoId_semana_key" ON "PlanSemana"("proyectoId", "semana");
