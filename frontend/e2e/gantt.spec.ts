import { test, expect } from '@playwright/test';

test('Flujo Gantt: abrir panel lateral al hacer clic en barra', async ({ page }) => {
  await page.goto('http://localhost:3000');
  await page.waitForLoadState('networkidle');
  const firstProject = page.locator('.project-card').first();
  await firstProject.click();
  await page.waitForURL(/\/proyectos\/.*\/plan/);
  await page.getByRole('link', { name: 'Gantt', exact: true }).click();
  await page.waitForURL(/\/proyectos\/.*\/gantt/);
  await page.locator('.g2-names .g2-name').first().click();
  await page.keyboard.press('Escape');
  const ganttBar = page.locator('.g2-bar').first();
  await ganttBar.dblclick();
  await expect(page.locator('.drawer')).toBeVisible();
  await expect(page.locator('.drawer-content')).toContainText('Actividades');
});
