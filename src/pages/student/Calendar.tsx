
import { Button } from "@/components/ui/button";
import React from 'react';

const Calendar = () => {
  const currentMonth = "May";
  const currentYear = 2025;
  
  // Generate dates for the month
  const daysOfWeek = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  
  // Mock calendar data - actual implementation would calculate real calendar dates
  const weeks = [
    [null, null, 1, 2, 3, 4, 5],
    [6, 7, 8, 9, 10, 11, 12],
    [13, 14, 15, 16, 17, 18, null],
    [19, 20, 21, 22, 23, 24, 25],
    [26, 27, 28, 29, 30, 31, null],
  ];
  
  return (
    <div className="container p-6 max-w-6xl">
      <h1 className="text-2xl font-bold mb-6">Calendar</h1>
      
      <div className="bg-white rounded-md shadow-sm border border-gray-100 mb-6">
        <div className="p-4 flex items-center">
          <div className="flex space-x-2">
            <Button variant="ghost" className="text-lg font-medium">{currentMonth} <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="ml-1"><path d="m6 9 6 6 6-6"/></svg></Button>
            <Button variant="ghost" className="text-lg font-medium">{currentYear} <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="ml-1"><path d="m6 9 6 6 6-6"/></svg></Button>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <div className="grid grid-cols-7 min-w-[700px]">
            {/* Days of week header */}
            {daysOfWeek.map((day, i) => (
              <div key={i} className="p-2 text-center text-sm font-medium">
                {day}
              </div>
            ))}
            
            {/* Calendar days */}
            {weeks.map((week, weekIndex) => (
              React.Children.toArray(
                week.map((day, dayIndex) => (
                  <div className={`h-12 border-t p-1 ${day ? 'hover:bg-gray-50' : ''}`}>
                    {day && (
                      <span className="h-8 w-8 flex items-center justify-center text-sm rounded-full hover:bg-gray-100">
                        {day}
                      </span>
                    )}
                  </div>
                ))
              )
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-md shadow-sm border border-gray-100 p-8 flex flex-col items-center justify-center">
        <div className="w-64 h-64">
          <img src="/lovable-uploads/53f8a9f6-9c22-4215-9f4d-ad6105a9e614.png" alt="Empty mailbox" className="w-full h-full object-contain" />
        </div>
        <p className="text-gray-500 mt-4">No data found in this section</p>
      </div>
    </div>
  );
};

export default Calendar;
