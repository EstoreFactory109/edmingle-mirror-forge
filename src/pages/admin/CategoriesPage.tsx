
import * as React from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Edit2, Plus, ArrowUpDown, Layers, BookOpen, Calendar, FileText, MessageCircle, PlayCircle, Folder, Users, Frown } from 'lucide-react';

const navItems = [
  { name: 'Batches', path: '/admin/batches', icon: <Calendar className="h-5 w-5" /> },
  { name: 'Sessions', path: '/admin/sessions', icon: <Calendar className="h-5 w-5" /> },
  { name: 'Curriculum', path: '/admin/curriculum', icon: <FileText className="h-5 w-5" />, isBeta: true },
  { name: 'Question Bank', path: '/admin/question-bank', icon: <BookOpen className="h-5 w-5" /> },
  { name: 'Live Class Recordings', path: '/admin/recordings', icon: <PlayCircle className="h-5 w-5" /> },
  { name: 'Categories', path: '/admin/categories', icon: <Layers className="h-5 w-5" />, isActive: true },
  { name: 'Submissions', path: '/admin/submissions', icon: <Folder className="h-5 w-5" /> },
  { name: 'Feedback forms', path: '/admin/feedback', icon: <MessageCircle className="h-5 w-5" /> },
];

const edmingleLogo = (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="12" cy="12" r="12" fill="#007bff" />
    <text x="12" y="16" textAnchor="middle" fontSize="12" fill="white" fontFamily="sans-serif">e</text>
  </svg>
);

const CategoriesPage: React.FC = () => {
  const [activeTab, setActiveTab] = React.useState<'category' | 'sub-category'>('category');

  return (
    <div className="min-h-screen flex bg-gray-100">
      {/* Fake URL bar */}
      <div className="fixed top-0 left-0 w-full z-30 bg-white border-b border-gray-200 flex items-center px-6 py-2 shadow-sm" style={{ height: 44 }}>
        <span className="text-xs text-gray-500">ejm.edmingle.com/v2/app/#/organization/categories</span>
      </div>
      {/* Sidebar */}
      <aside className="bg-[#121212] text-white w-64 flex-shrink-0 flex flex-col fixed h-full z-20 pt-12" style={{ top: 44 }}>
        <div className="flex items-center px-6 py-6 border-b border-gray-800">
          <div className="w-10 h-10 rounded-full bg-purple-600 flex items-center justify-center text-lg font-bold mr-3">E</div>
          <span className="text-lg font-semibold">Ejm</span>
        </div>
        <nav className="flex-1 overflow-y-auto px-2 py-4">
          <ul className="space-y-2">
            {navItems.map(item => (
              <li key={item.name}>
                <Link
                  to={item.path}
                  className={`flex items-center px-3 py-2 rounded-md text-sm transition-all ${item.isActive ? 'bg-gray-800 text-white font-semibold shadow' : 'text-gray-300 hover:bg-gray-700 hover:text-white'}`}
                >
                  <span className="mr-3">{item.icon}</span>
                  <span>{item.name}</span>
                  {item.isBeta && (
                    <span className="ml-2 bg-blue-100 text-blue-600 text-xs px-2 py-0.5 rounded-full font-bold">BETA</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      {/* Main Content */}
      <main className="flex-1 ml-64 bg-white min-h-screen shadow-sm pt-12" style={{ minHeight: '100vh' }}>
        <div className="max-w-7xl mx-auto px-6 py-8">
          {/* Header and Tabs */}
          <div className="mb-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-3xl font-bold text-gray-900">
                  {activeTab === 'category' ? 'Category' : 'Sub-Categories'}
                </h1>
                <p className="text-gray-500 mt-1">Create custom fields for components across the platform</p>
              </div>
              {/* Tab Navigation */}
              <div className="flex space-x-8 ml-8">
                <button
                  className={`pb-2 text-lg font-medium border-b-2 transition-colors ${activeTab === 'category' ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-400 hover:text-blue-600'}`}
                  onClick={() => setActiveTab('category')}
                >
                  Category
                </button>
                <button
                  className={`pb-2 text-lg font-medium border-b-2 transition-colors ${activeTab === 'sub-category' ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-400 hover:text-blue-600'}`}
                  onClick={() => setActiveTab('sub-category')}
                >
                  Sub-Categories
                </button>
              </div>
            </div>
          </div>
          {/* Action Bar */}
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-4">
              <span className="text-gray-700 font-medium">
                {activeTab === 'category' ? 'All Category' : 'All Sub-Category'}
              </span>
              <span className="bg-gray-200 text-gray-700 text-xs px-2 py-0.5 rounded-full font-bold">01</span>
            </div>
            <div className="flex items-center gap-2">
              {activeTab === 'category' && (
                <button className="flex items-center px-3 py-2 rounded-md border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 mr-2">
                  <ArrowUpDown className="h-4 w-4 mr-2" /> Reorder
                </button>
              )}
              <button className="flex items-center bg-blue-600 text-white px-4 py-2 rounded-md shadow hover:bg-blue-700 transition">
                <Plus className="h-4 w-4 mr-2" />
                {activeTab === 'category' ? 'Add Category' : 'Add Sub-Category'}
              </button>
            </div>
          </div>
          {/* Table */}
          <div className="bg-white rounded-lg shadow p-0 overflow-x-auto border border-gray-100">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-[#f5f5f5]">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-12">#</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{activeTab === 'category' ? 'Category Name' : 'Sub-Category Name'}</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-32">Status</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-12">Edit</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b">
                  <td className="px-4 py-3">1</td>
                  <td className="px-4 py-3">Uncategorized</td>
                  <td className="px-4 py-3">
                    <span className="bg-green-500 text-white text-xs px-3 py-1 rounded-full font-bold">ACTIVE</span>
                  </td>
                  <td className="px-4 py-3">
                    <button className="p-2 rounded hover:bg-gray-100">
                      <Edit2 className="h-4 w-4 text-gray-500" />
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        {/* Footer */}
        <footer className="fixed bottom-4 right-8 flex items-center space-x-2 z-40">
          <span className="text-xs text-gray-400">Powered by edmingle</span>
          <span>{edmingleLogo}</span>
        </footer>
      </main>
    </div>
  );
};

export default CategoriesPage;
