ALTER TABLE "Persona" ADD COLUMN "unidad" TEXT;
ALTER TABLE "Persona" ADD COLUMN "email" TEXT;
ALTER TABLE "Perfil" ADD COLUMN "personaId" TEXT;
CREATE UNIQUE INDEX "Perfil_proyectoId_personaId_key" ON "Perfil"("proyectoId", "personaId");
ALTER TABLE "Perfil" ADD CONSTRAINT "Perfil_personaId_fkey" FOREIGN KEY ("personaId") REFERENCES "Persona"("id") ON DELETE SET NULL ON UPDATE CASCADE;
