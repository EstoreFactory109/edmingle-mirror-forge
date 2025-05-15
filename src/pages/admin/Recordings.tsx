
import * as React from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Grid, ChevronDown, ChevronRight, BookOpen, Users, Layers, Calendar, FileText, Folder, MessageCircle, PlayCircle, File, Send, User, Megaphone, Info, Filter, MoreVertical, Frown } from 'lucide-react';

const navItems = [
  {
    name: 'Course delivery',
    icon: <BookOpen className="h-5 w-5" />,
    path: '#',
    hasDropdown: true,
    expanded: true,
    children: [
      { name: 'Courses', path: '/admin/courses' },
      { name: 'Batches', path: '/admin/batches' },
      { name: 'Sessions', path: '/admin/sessions' },
      { name: 'Curriculum', path: '/admin/curriculum', isBeta: true },
      { name: 'Question Bank', path: '/admin/question-bank' },
      { name: 'Live Class Recordings', path: '/admin/recordings', isActive: true },
      { name: 'Categories', path: '/admin/categories' },
      { name: 'Submissions', path: '/admin/submissions' },
      { name: 'Feedback forms', path: '/admin/feedback' },
    ],
  },
  { name: 'Users', icon: <Users className="h-5 w-5" />, path: '#', hasDropdown: true },
  { name: 'Marketing', icon: <Megaphone className="h-5 w-5" />, path: '#', hasDropdown: true },
];

const Recordings: React.FC = () => {
  return (
    <div className="min-h-screen flex bg-gray-100">
      {/* Sidebar */}
      <aside className="bg-[#121212] text-white w-64 flex-shrink-0 flex flex-col fixed h-full z-20">
        <div className="flex items-center px-6 py-6 border-b border-gray-800">
          <div className="w-10 h-10 rounded-full bg-purple-600 flex items-center justify-center text-lg font-bold mr-3">E</div>
          <span className="text-lg font-semibold">Ejm</span>
        </div>
        <nav className="flex-1 overflow-y-auto px-2 py-4">
          <ul className="space-y-2">
            {navItems.map((item) => (
              <li key={item.name}>
                {item.hasDropdown ? (
                  <>
                    <button className="flex items-center w-full px-3 py-2 rounded-md text-gray-300 hover:bg-gray-800 hover:text-white focus:outline-none">
                      <span className="mr-3">{item.icon}</span>
                      <span>{item.name}</span>
                      <ChevronDown className="ml-auto h-4 w-4" />
                    </button>
                    {item.expanded && item.children && (
                      <ul className="ml-8 mt-1 space-y-1">
                        {item.children.map(child => (
                          <li key={child.name}>
                            <Link
                              to={child.path}
                              className={`flex items-center px-2 py-2 rounded-md text-sm transition-all ${child.isActive ? 'bg-gray-800 text-white font-semibold shadow' : 'text-gray-400 hover:bg-gray-700 hover:text-white'}`}
                            >
                              <span>{child.name}</span>
                              {child.isBeta && (
                                <span className="ml-2 bg-blue-100 text-blue-600 text-xs px-2 py-0.5 rounded-full font-bold">BETA</span>
                              )}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                ) : (
                  <Link
                    to={item.path}
                    className="flex items-center px-3 py-2 rounded-md text-gray-300 hover:bg-gray-800 hover:text-white"
                  >
                    <span className="mr-3">{item.icon}</span>
                    <span>{item.name}</span>
                    {item.hasDropdown && <ChevronRight className="ml-auto h-4 w-4" />}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      {/* Main Content */}
      <main className="flex-1 ml-64 bg-white min-h-screen shadow-sm">
        <div className="max-w-7xl mx-auto px-6 py-8">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-6 gap-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Live Class Recordings</h1>
              <p className="text-gray-500 mt-1">View and manage the recordings of all your live classes</p>
            </div>
            <div className="flex items-center gap-2 mt-2 md:mt-0">
              <span className="text-sm text-gray-700 font-medium flex items-center bg-blue-50 px-3 py-1 rounded-full shadow-sm">
                Live Class Storage <Info className="ml-2 h-4 w-4 text-blue-500" />
              </span>
            </div>
          </div>
          {/* Filter/Search Bar */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-8 gap-4">
            <div className="flex items-center gap-2">
              <button className="flex items-center text-blue-600 font-medium px-3 py-2 rounded hover:bg-blue-50 transition">
                Active Batches <ChevronDown className="ml-2 h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-gray-400"><Search className="h-4 w-4" /></span>
                <input
                  type="text"
                  placeholder="Search recordings"
                  className="pl-9 pr-4 py-2 rounded-md border border-gray-200 bg-gray-50 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-100 min-w-[200px]"
                />
              </div>
              <button className="flex items-center px-3 py-2 rounded-md border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 ml-2">
                <Filter className="h-4 w-4 mr-2" /> Filters
              </button>
              <button className="flex items-center px-3 py-2 rounded-md border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 ml-2">
                Actions <ChevronDown className="h-4 w-4 ml-2" />
              </button>
            </div>
          </div>
          {/* Empty State */}
          <div className="flex flex-col items-center justify-center h-[60vh] text-center">
            <div className="flex flex-col items-center mb-6">
              {/* Sad computer/folder illustration */}
              <div className="relative">
                <div className="bg-blue-50 rounded-full w-28 h-28 flex items-center justify-center shadow-inner">
                  <Frown className="h-16 w-16 text-blue-200" />
                  <div className="absolute bottom-2 right-2 w-6 h-6 bg-green-100 rounded-full border-2 border-white flex items-center justify-center">
                    <span className="text-green-400 text-xl">🌱</span>
                  </div>
                </div>
              </div>
              <h2 className="mt-8 text-2xl font-semibold text-gray-700">No Recordings Found</h2>
              <p className="mt-2 text-gray-400 max-w-md">Once class recordings are completed, you can view them here</p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Recordings;
