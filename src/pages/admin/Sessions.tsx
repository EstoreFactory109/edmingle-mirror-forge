
import * as React from 'react';

const Sessions: React.FC = () => {
  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <div className="w-80 bg-[#18181b] text-white flex flex-col p-6">
        <div className="flex items-center mb-8">
          <div className="w-10 h-10 rounded-full bg-purple-600 flex items-center justify-center text-lg font-bold mr-3">E</div>
          <span className="text-lg font-semibold">Ejm</span>
        </div>
        <button className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 rounded mb-6">+ Schedule session</button>
        <button className="bg-gray-700 hover:bg-gray-600 text-white font-medium py-2 rounded mb-8">Back to home</button>
        <div className="mb-6">
          <div className="text-sm mb-2">May 2025</div>
          {/* Simple calendar grid */}
          <div className="grid grid-cols-7 gap-1 text-xs">
            {[...Array(35)].map((_, i) => (
              <div key={i} className={`w-7 h-7 flex items-center justify-center rounded-full ${i === 11 ? 'bg-blue-600 text-white' : 'text-gray-300'}`}>{i < 4 ? '' : i - 3}</div>
            ))}
          </div>
        </div>
        <select className="bg-gray-800 text-gray-300 rounded p-2 mt-auto">
          <option>Select Trainers</option>
        </select>
      </div>
      {/* Main Content */}
      <div className="flex-1 flex flex-col">
        <div className="flex items-center justify-between p-6 border-b bg-white">
          <div className="text-xl font-semibold">May 4 – 10, 2025</div>
          <div className="flex gap-2">
            <button className="px-3 py-1 rounded bg-gray-200 text-gray-700">Today</button>
            <button className="px-3 py-1 rounded bg-gray-200 text-gray-700">List</button>
            <button className="px-3 py-1 rounded bg-gray-200 text-gray-700 font-bold">Week</button>
            <button className="px-3 py-1 rounded bg-gray-200 text-gray-700">Month</button>
          </div>
        </div>
        {/* Calendar grid */}
        <div className="flex-1 overflow-auto">
          <div className="grid grid-cols-7 border-t h-full" style={{ minHeight: '700px' }}>
            {[...Array(7)].map((_, dayIdx) => (
              <div key={dayIdx} className={`border-r last:border-r-0 bg-${dayIdx === 3 ? '[#fffbea]' : 'white'}`}> {/* Highlight Thursday */}
                <div className="h-12 border-b flex items-center justify-center text-sm font-medium text-gray-500">
                  {['Sun 5/4', 'Mon 5/5', 'Tue 5/6', 'Wed 5/7', 'Thu 5/8', 'Fri 5/9', 'Sat 5/10'][dayIdx]}
                </div>
                {/* Time slots */}
                {[...Array(9)].map((_, slotIdx) => (
                  <div key={slotIdx} className={`h-16 border-b ${dayIdx === 4 ? 'bg-yellow-50' : ''}`}></div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Sessions;
