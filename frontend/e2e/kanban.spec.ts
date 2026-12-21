import { test, expect } from '@playwright/test';

test('Flujo Kanban: arrastrar tarjeta entre columnas', async ({ page }) => {
  await page.goto('http://localhost:3000');
  await page.waitForLoadState('networkidle');
  const firstProject = page.locator('.project-card').first();
  await firstProject.click();
  await page.waitForURL(/\/proyectos\/.*\/plan/);
  await page.getByRole('link', { name: 'Kanban', exact: true }).click();
  await page.waitForURL(/\/proyectos\/.*\/kanban/);
  const backlogCard = page.locator('.kanban-column').first().locator('.kanban-card').first();
  const inProgressColumn = page.locator('.kanban-column').nth(2);
  await backlogCard.dragTo(inProgressColumn);
  await expect(page.locator('.toast')).toBeVisible();
});
