import * as React from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Grid, ChevronDown, ChevronRight, BookOpen, Users, Layers, Calendar, FileText, Folder, MessageCircle, PlayCircle, File, Send, User } from 'lucide-react';

const navItems = [
  { name: 'Dashboard', icon: <Grid className="h-5 w-5" />, path: '/admin/dashboard' },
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
      { name: 'Curriculum', path: '/admin/curriculum', isActive: true, isNew: true },
      { name: 'Question Bank', path: '/admin/question-bank' },
      { name: 'Live Class Recordings', path: '/admin/recordings' },
      { name: 'Categories', path: '/admin/categories' },
      { name: 'Submissions', path: '/admin/submissions' },
      { name: 'Feedback forms', path: '/admin/feedback' },
    ],
  },
  { name: 'Users', icon: <Users className="h-5 w-5" />, path: '#', hasDropdown: true },
];

const Curriculum: React.FC = () => {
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
            {navItems.map((item, idx) => (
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
                              className={`flex items-center px-2 py-2 rounded-md text-sm transition-all ${child.isActive ? 'bg-white text-[#121212] font-semibold shadow' : 'text-gray-400 hover:bg-gray-700 hover:text-white'}`}
                            >
                              <span>{child.name}</span>
                              {child.isNew && (
                                <span className="ml-2 bg-blue-100 text-blue-600 text-xs px-2 py-0.5 rounded-full font-bold">NEW</span>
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
          <div className="mb-6">
            <h1 className="text-3xl font-bold text-gray-900">Curriculum</h1>
            <p className="text-gray-500 mt-1">Manage all your course curriculum in one place.</p>
          </div>
          {/* Tabs and Actions */}
          <div className="flex items-center justify-between border-b pb-2 mb-6">
            <div className="flex space-x-6">
              <button className="text-blue-600 font-semibold border-b-2 border-blue-600 pb-2">All Curriculum</button>
            </div>
            <div className="flex items-center space-x-3 ml-auto">
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-gray-400"><Search className="h-4 w-4" /></span>
                <input
                  type="text"
                  placeholder="Search"
                  className="pl-9 pr-4 py-2 rounded-md border border-gray-200 bg-gray-50 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  style={{ minWidth: 200 }}
                />
              </div>
              <button className="flex items-center bg-blue-600 text-white px-4 py-2 rounded-md shadow hover:bg-blue-700 transition ml-2">
                <Plus className="h-4 w-4 mr-2" />
                Add Curriculum
              </button>
            </div>
          </div>
          {/* Table */}
          <div className="bg-white rounded-lg shadow p-0 overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-12">Sr.</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Curriculum Name</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/4">Content</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/4">Actions</th>
                </tr>
              </thead>
              <tbody>
                {/* Empty state */}
                <tr>
                  <td colSpan={4} className="py-16 text-center">
                    <Folder className="mx-auto h-12 w-12 text-gray-300 mb-4" strokeWidth={1.5} />
                    <div className="text-gray-400 text-lg font-medium">No data</div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Curriculum; 