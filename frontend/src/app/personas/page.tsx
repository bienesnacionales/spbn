import { Planner } from '@/components/planner';
export const dynamic = 'force-dynamic';
export default function Page() { return <Planner mode={process.env.DATA_MODE === 'api' ? 'api' : 'mock'} view="personas" />; }
