import { ConfidentialClientApplication } from '@azure/msal-node';
import { z } from 'zod';
export class Planner {
  private client?: ConfidentialClientApplication;
  readonly enabled: boolean;
  constructor() {
    const { MS_TENANT_ID: tenant, MS_CLIENT_ID: clientId, MS_CLIENT_SECRET: clientSecret, MS_PLANNER_PLAN_ID, MS_PLANNER_BUCKET_ID } = process.env;
    this.enabled = Boolean(tenant && clientId && clientSecret && MS_PLANNER_PLAN_ID && MS_PLANNER_BUCKET_ID);
    if (this.enabled && clientId && clientSecret) this.client = new ConfidentialClientApplication({ auth: { clientId, clientSecret, authority: `https://login.microsoftonline.com/${tenant}` } });
  }
  private async request(path: string, method = 'GET', body?: unknown, etag?: string): Promise<unknown> {
    if (!this.client) throw new Error('Planner disabled');
    const token = await this.client.acquireTokenByClientCredential({ scopes: ['https://graph.microsoft.com/.default'] });
    if (!token) throw new Error('Planner authentication failed');
    const response = await fetch(`https://graph.microsoft.com/v1.0${path}`, { method, headers: { Authorization: `Bearer ${token.accessToken}`, 'Content-Type': 'application/json', ...(etag ? { 'If-Match': etag } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error('Planner request failed');
    return response.status === 204 ? null : response.json();
  }
  async create(titulo: string): Promise<string> {
    return z.object({ id: z.string() }).parse(await this.request('/planner/tasks', 'POST', { title: titulo, planId: process.env.MS_PLANNER_PLAN_ID, bucketId: process.env.MS_PLANNER_BUCKET_ID })).id;
  }
  async read(id: string) {
    return z.object({ percentComplete: z.number().min(0).max(100), '@odata.etag': z.string() }).parse(await this.request(`/planner/tasks/${encodeURIComponent(id)}`));
  }
  async write(id: string, done: boolean, etag: string): Promise<void> {
    await this.request(`/planner/tasks/${encodeURIComponent(id)}`, 'PATCH', { percentComplete: done ? 100 : 0 }, etag);
  }
}
