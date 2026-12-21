export interface TaskProgress { done: boolean; estado?: string; subtareas: { done: boolean }[] }
export const tareaProgress = (t: TaskProgress): number => t.estado === 'Hecha' ? 100 : t.subtareas.length
  ? t.subtareas.filter(s => s.done).length / t.subtareas.length * 100 : t.done ? 100 : 0;
export const iniciativaProgress = (tareas: TaskProgress[]): number => tareas.length
  ? tareas.filter(t => tareaProgress(t) === 100).length / tareas.length * 100 : 0;
export const estadoFromProgress = (p: number): 'Backlog' | 'Todo' | 'In_progress' | 'In_review' | 'Done' =>
  p === 100 ? 'Done' : p === 0 ? 'Backlog' : p < 50 ? 'Todo' : p < 80 ? 'In_progress' : 'In_review';
const colors = ['#2563eb', '#f59e0b', '#10b981', '#8b5cf6', '#ec4899'] as const;
export const pilarColor = (orden: number): string => colors[((orden % 5) + 5) % 5]!;
export function reachId(start: string, target: string, edges: { from: string; to: string }[]): boolean {
  const seen = new Set<string>([start]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    for (const edge of edges) if (edge.from === queue[i] && !seen.has(edge.to)) {
      if (edge.to === target) return true;
      seen.add(edge.to); queue.push(edge.to);
    }
  }
  return false;
}
export function timeTrackerPercent(fechaInicio: Date, fechaLimite: Date, now = new Date()): number {
  const total = fechaLimite.getTime() - fechaInicio.getTime();
  const elapsed = now.getTime() - fechaInicio.getTime();
  return Math.max(0, Math.min(100, (elapsed / total) * 100));
}
export function timeTrackerStatus(fechaInicio: Date, fechaLimite: Date, now = new Date()): 'green' | 'yellow' | 'red' {
  const pct = timeTrackerPercent(fechaInicio, fechaLimite, now);
  return pct > 90 ? 'red' : pct > 70 ? 'yellow' : 'green';
}
export function hasCycle(edges: { from: string; to: string }[], newEdge: { from: string; to: string }): boolean {
  const graph = new Map<string, string[]>();
  for (const e of edges) {
    if (!graph.has(e.from)) graph.set(e.from, []);
    graph.get(e.from)!.push(e.to);
  }
  if (!graph.has(newEdge.from)) graph.set(newEdge.from, []);
  graph.get(newEdge.from)!.push(newEdge.to);
  const visited = new Set<string>();
  const recStack = new Set<string>();
  function dfs(node: string): boolean {
    if (recStack.has(node)) return true;
    if (visited.has(node)) return false;
    visited.add(node);
    recStack.add(node);
    for (const neighbor of graph.get(node) ?? []) if (dfs(neighbor)) return true;
    recStack.delete(node);
    return false;
  }
  for (const node of graph.keys()) if (dfs(node)) return true;
  return false;
}
