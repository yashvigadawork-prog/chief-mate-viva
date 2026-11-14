import { pwState } from '@/lib/voyage/core';
import { Unlock } from '@/components/voyage/unlock';
export const dynamic = 'force-dynamic';
export default async function Page() { return <Unlock isSet={(await pwState()).isSet} />; }
