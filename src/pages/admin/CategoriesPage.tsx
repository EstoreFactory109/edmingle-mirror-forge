import React from 'react';
import { Link } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Search, Filter } from 'lucide-react';

const CategoriesPage: React.FC = () => {
  const [activeTab, setActiveTab] = React.useState<'category' | 'sub-category'>('category');

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Main Content */}
      <div className="p-6">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold">Categories</h1>
          <Button className="flex items-center gap-2">
            <Plus className="h-4 w-4" />
            Add Category
          </Button>
        </div>

        <Tabs defaultValue="category" value={activeTab} onValueChange={(value) => setActiveTab(value as 'category' | 'sub-category')}>
          <TabsList className="mb-6">
            <TabsTrigger value="category">Categories</TabsTrigger>
            <TabsTrigger value="sub-category">Sub Categories</TabsTrigger>
          </TabsList>

          <TabsContent value="category">
            {/* Add your categories content here */}
          </TabsContent>

          <TabsContent value="sub-category">
            {/* Add your sub-categories content here */}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default CategoriesPage;
