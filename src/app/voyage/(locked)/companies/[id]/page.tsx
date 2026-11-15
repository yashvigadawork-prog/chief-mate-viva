import { Suspense } from 'react';
import { CompanyDetail } from '@/components/voyage/company-detail';
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <Suspense><CompanyDetail id={Number((await params).id)} /></Suspense>; }
