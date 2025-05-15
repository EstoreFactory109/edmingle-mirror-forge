
import * as React from 'react';
import { Search, Filter, FileText, Layers, BookOpen, Calendar, MessageCircle, PlayCircle, Folder, Edit2 } from 'lucide-react';

const TABS = [
  { key: 'not-evaluated', label: 'Not Evaluated' },
  { key: 'evaluated', label: 'Evaluated' },
  { key: 'all', label: 'All Submissions' },
];

const Submissions: React.FC = () => {
  const [activeTab, setActiveTab] = React.useState('not-evaluated');

  return (
    <div className="min-h-screen bg-white flex flex-col">
      <div className="max-w-7xl mx-auto px-6 py-8 w-full">
        {/* Header */}
        <div className="mb-2">
          <h1 className="text-2xl font-bold text-gray-900">Submissions</h1>
          <p className="text-gray-500 mt-1 text-base">
            Categorized view of all the assessment submissions on your branch.{' '}
            <a href="#" className="text-blue-600 font-medium hover:underline">Learn more</a>
          </p>
          <div className="text-xs text-gray-400 mt-1">Showing submissions of last 30 days</div>
        </div>
        {/* Search and Filter */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 my-6">
          <div className="flex w-full md:w-auto">
            <input
              type="text"
              placeholder="Search learners by name or email..."
              className="flex-1 px-4 py-2 rounded-l-md border border-gray-200 bg-gray-50 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-100 min-w-[260px]"
            />
            <button className="bg-[#0d6efd] text-white px-4 py-2 rounded-r-md flex items-center hover:bg-blue-700 transition">
              <Search className="h-4 w-4" />
            </button>
          </div>
          <button className="flex items-center px-4 py-2 rounded-md border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 ml-auto">
            <Filter className="h-4 w-4 mr-2 text-[#0d6efd]" />
            Filters
            <span className="ml-2 bg-[#0d6efd] text-white text-xs px-2 py-0.5 rounded-full font-bold">1</span>
          </button>
        </div>
        {/* Tabs */}
        <div className="flex space-x-8 border-b border-gray-200 mb-8">
          {TABS.map(tab => (
            <button
              key={tab.key}
              className={`pb-2 text-base font-medium transition-colors border-b-2 ${
                activeTab === tab.key
                  ? 'border-[#0d6efd] text-[#0d6efd]'
                  : 'border-transparent text-gray-400 hover:text-[#0d6efd]'
              }`}
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        {/* Empty State */}
        <div className="flex flex-col items-center justify-center h-[50vh] text-center">
          {/* Illustration */}
          <div className="mb-6">
            <div className="relative flex items-center justify-center">
              <div className="bg-blue-50 rounded-lg w-28 h-20 flex flex-col items-center justify-center shadow-inner">
                <FileText className="h-8 w-8 text-blue-300 mb-1" />
                <FileText className="h-8 w-8 text-blue-200 absolute left-2 top-2 rotate-6" />
                <Search className="h-6 w-6 text-blue-200 absolute right-2 bottom-2" />
              </div>
            </div>
          </div>
          <h2 className="text-xl font-semibold text-gray-700 mb-2">Oops, we could not find what you were looking for</h2>
          <p className="text-gray-400 mb-4">Try searching for something else for broader results</p>
          <button className="px-6 py-2 rounded-md border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 font-medium">View all results</button>
        </div>
      </div>
    </div>
  );
};

export default Submissions;
