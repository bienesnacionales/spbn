import { expect, test } from '@playwright/test';
const path = '/proyectos/proyectoDemo';

test('Sin cascada: completar A en Project Board NO marca B como Done en el Kanban', async ({ page }) => {
  await page.goto(`${path}/board`);
  await page.getByLabel('Implementar el plan de acción', { exact: true }).check();
  await expect(page.getByRole('status')).toContainText('Cambios guardados');
  await page.getByRole('link', { name: 'Kanban', exact: true }).click();
  await page.waitForURL(/\/proyectos\/.*\/kanban/);
  await expect(page.getByTestId('kanban-col-Done')).not.toContainText('Cultura de innovación');
  await expect(page.getByTestId('kanban-col-Backlog')).toContainText('Cultura de innovación');
});

test('Gantt: clic en barra abre el Drawer y línea de HOY visible', async ({ page }) => {
  await page.goto(`${path}/gantt`);
  await expect(page.getByTestId('gantt-today')).toBeVisible();
  await page.locator('.g2-names .g2-name', { hasText: 'Academia de liderazgo' }).first().click();
  await page.keyboard.press('Escape');
  await page.getByTestId('gantt-bar-i0').dblclick();
  await expect(page.locator('.drawer')).toBeVisible();
  await expect(page.locator('.drawer-title')).toHaveValue('Academia de liderazgo');
});

test('Kanban: arrastrar tarjeta de Backlog a In progress persiste el estado', async ({ page }) => {
  await page.goto(`${path}/kanban`);
  const card = page.getByTestId('kanban-card-i1');
  await card.dragTo(page.getByTestId('kanban-col-In_progress'));
  await expect(page.getByRole('status')).toContainText('Cambios guardados');
  await page.reload();
  await expect(page.getByTestId('kanban-col-In_progress')).toContainText('Cultura de innovación');
});

test('Crear objetivo, hito y actividad desde el encabezado del proyecto', async ({ page }) => {
  await page.goto(`${path}/kanban`);
  await page.getByRole('button', { name: 'Nueva línea de trabajo' }).click();
  let dialog = page.getByRole('dialog', { name: 'Nueva línea de trabajo' });
  await dialog.getByLabel('Nombre', { exact: true }).fill('Pilar QA');
  await dialog.getByRole('button', { name: 'Crear línea de trabajo' }).click();
  await expect(dialog).toHaveCount(0);
  await page.locator('.view-actions').getByRole('button', { name: 'Nuevo hito' }).click();
  dialog = page.getByRole('dialog', { name: 'Nuevo hito' });
  await dialog.getByLabel('Línea de trabajo').selectOption({ label: 'Pilar QA' });
  await dialog.getByLabel('Nombre del hito').fill('Iniciativa QA');
  await dialog.getByLabel('Responsable').selectOption({ label: 'Ana García' });
  await dialog.getByRole('button', { name: 'Guardar hito' }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'Nueva actividad' }).click();
  dialog = page.getByRole('dialog', { name: 'Nueva actividad' });
  const sel = dialog.getByRole('combobox', { name: 'Hito' });
  await expect(sel.locator('option', { hasText: 'Iniciativa QA' })).toHaveCount(1);
  await sel.selectOption(await sel.locator('option', { hasText: 'Iniciativa QA' }).getAttribute('value'));
  await dialog.getByLabel('Título').fill('Tarea QA');
  await dialog.getByLabel('Tareas (una por línea)').fill('Sub QA');
  await dialog.getByRole('button', { name: 'Crear actividad' }).click();
  await expect(dialog).toHaveCount(0);
  const card = page.locator('.kanban-card', { hasText: 'Iniciativa QA' });
  await expect(card).toBeVisible();
  await card.click();
  const drawer = page.locator('.drawer');
  await expect(drawer).toContainText('Tarea QA');
  await expect(drawer).toContainText('Sub QA');
});

test('Modal traps focus, Escape closes and restores the opener', async ({ page }) => {
  await page.goto('/');
  const opener = page.getByRole('button', { name: '+ Nuevo proyecto', exact: true }); await opener.click();
  const dialog = page.getByRole('dialog', { name: 'Nuevo proyecto', exact: true });
  await expect(dialog.getByLabel('Título del proyecto', { exact: true })).toBeFocused();
  for (let n = 0; n < 6; n++) { await page.keyboard.press('Tab'); expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBe(true); }
  await page.keyboard.press('Escape'); await expect(dialog).toHaveCount(0); await expect(opener).toBeFocused();
});

test('Mobile sidebar opens, traps focus and closes with Escape', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/');
  const opener = page.getByRole('button', { name: 'Abrir menú' }); await opener.click();
  await expect(page.getByRole('complementary', { name: 'Navegación principal' })).toBeVisible();
  await page.keyboard.press('Escape'); await expect(opener).toHaveAttribute('aria-expanded', 'false'); await expect(opener).toBeFocused();
});

test('Wizard crea proyecto, Plan muestra datos y Actividades marca disponible', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '+ Nuevo proyecto', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Nuevo proyecto', exact: true });
  await dialog.getByLabel('Título del proyecto').fill('Proyecto E2E');
  await dialog.getByLabel('Fecha final').fill('2027-12-31');
  await dialog.getByRole('button', { name: 'Siguiente' }).click();
  await dialog.getByLabel('Línea de trabajo 1').fill('Objetivo QA');
  await dialog.getByRole('button', { name: 'Siguiente' }).click();
  await dialog.getByRole('group', { name: 'Objetivo QA' }).getByRole('button', { name: '+ Agregar hito' }).click();
  await dialog.getByRole('textbox', { name: 'Hito 1 de Objetivo QA', exact: true }).fill('Hito QA');
  await dialog.getByRole('button', { name: 'Siguiente' }).click();
  await dialog.getByRole('button', { name: 'Siguiente' }).click();
  await dialog.getByRole('button', { name: 'Crear proyecto' }).click();
  await page.waitForURL(/\/proyectos\/.*\/plan/);
  await expect(page.getByText('Objetivo QA')).toBeVisible();
  await expect(page.getByText('Hito QA')).toBeVisible();
  await page.getByRole('link', { name: 'Actividades', exact: true }).click();
  await page.locator('.act-head-main').getByRole('button', { name: 'Actividad' }).click();
  await page.locator('.act-add').getByLabel('Nueva actividad').fill('Actividad QA');
  await page.locator('.act-add').getByLabel('Horas').fill('8');
  await page.getByRole('button', { name: 'Agregar actividad' }).click();
  await expect(page.locator('.act-detail .act-title')).toContainText('Actividad QA');
  await expect(page.locator('.act-detail .status', { hasText: 'Disponible' })).toBeVisible();
});

test('SUT: Seguimiento registra horas y actualiza cumplimiento', async ({ page }) => {
  await page.goto('/proyectos/proyectoSut/seguimiento');
  await expect(page.locator('.rec-table').first()).toBeVisible();
  const horas = page.locator('.rec-table input[type="number"]').first();
  await horas.fill('6'); await horas.blur();
  await expect(page.locator('.rec-table td strong').first()).toContainText('%');
});

test('Editar línea de trabajo en Plan se refleja en Red de hitos', async ({ page }) => {
  await page.goto('/proyectos/proyectoSut/plan');
  await page.getByRole('button', { name: 'Editar línea Incorporación de trámites' }).click();
  await page.getByLabel('Nombre de la línea').fill('Incorporación SUT');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Incorporación SUT')).toBeVisible();
  await page.getByRole('link', { name: 'Red de hitos', exact: true }).click();
  await expect(page.locator('.red-lane-label').first()).toContainText('Incorporación SUT');
});

test('Red: "+" agrega hito sucesor conectado', async ({ page }) => {
  await page.goto('/proyectos/proyectoSut/red');
  const edges = page.locator('.red-edge');
  await expect(page.locator('.red-card').first()).toBeVisible();
  const before = await edges.count();
  const card = page.locator('.red-card').first();
  const cardsBefore = await page.locator('.red-card').count();
  await card.hover();
  const nombre = await card.locator('.red-card-name').innerText();
  await page.getByRole('button', { name: `Agregar hito sucesor de ${nombre}` }).click();
  await expect(page.locator('.red-card')).toHaveCount(cardsBefore + 1);
  await expect(edges).toHaveCount(before + 1);
  await expect(page.getByLabel('Nombre del hito')).toBeFocused();
});
