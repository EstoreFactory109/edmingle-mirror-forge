import { Megaphone, PanelsTopLeft } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import AdminFunnels from '@/pages/admin/Funnels';
import AdvertisementPages from '@/pages/admin/AdvertisementPages';

export default function Marketing() {
    const [searchParams, setSearchParams] = useSearchParams();
    const tab = searchParams.get('tab') === 'advertisements' ? 'advertisements' : 'funnels';

    return (
        <div className="space-y-5">
            <div>
                <h1 className="flex items-center gap-2 text-2xl font-semibold"><PanelsTopLeft className="h-6 w-6" /> Marketing</h1>
                <p className="mt-1 text-sm text-muted-foreground">Create and manage the pages that turn attention into course visits and enrollments.</p>
            </div>

            <Tabs value={tab} onValueChange={(value) => setSearchParams({ tab: value })}>
                <TabsList aria-label="Marketing tools">
                    <TabsTrigger value="funnels"><Megaphone className="mr-2 h-4 w-4" /> Funnels</TabsTrigger>
                    <TabsTrigger value="advertisements"><PanelsTopLeft className="mr-2 h-4 w-4" /> Advertisement pages</TabsTrigger>
                </TabsList>
                <TabsContent value="funnels"><AdminFunnels /></TabsContent>
                <TabsContent value="advertisements"><AdvertisementPages /></TabsContent>
            </Tabs>
        </div>
    );
}
