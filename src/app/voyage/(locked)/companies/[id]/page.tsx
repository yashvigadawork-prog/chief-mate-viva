import { CompanyDetail } from '@/components/voyage/company-detail';
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <CompanyDetail id={Number((await params).id)} />; }
