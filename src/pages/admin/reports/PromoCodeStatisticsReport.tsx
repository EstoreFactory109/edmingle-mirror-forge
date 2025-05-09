
import React, { useState } from 'react';
import AdminLayout from '@/components/admin/AdminLayout';
import { format } from 'date-fns';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const PromoCodeStatisticsReport = () => {
  const [selectedDate, setSelectedDate] = useState(new Date());
  
  // Table columns
  const columns = [
    { header: '#', key: 'id' },
    { header: 'Code', key: 'code' },
    { header: 'Discount(%)', key: 'discountPercent' },
    { header: 'Max Discount', key: 'maxDiscount' },
    { header: 'Start Date', key: 'startDate' },
    { header: 'Expiry Date', key: 'expiryDate' },
    { header: 'Status', key: 'status' },
    { header: 'Total Registered', key: 'totalRegistered' },
    { header: 'Total Admitted', key: 'totalAdmitted' },
  ];

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">PromoCode Summary</h1>
          
          <div className="relative">
            <input 
              type="date" 
              className="border rounded-md px-3 py-1 text-sm"
              value={format(selectedDate, 'yyyy-MM-dd')}
              onChange={(e) => setSelectedDate(new Date(e.target.value))}
            />
          </div>
        </div>
        
        {/* Table */}
        <div className="bg-white rounded-lg border">
          <div className="p-4 border-b">
            <h3 className="text-sm font-medium">All PromoCode Summaries</h3>
          </div>
          <div className="p-4">
            <div className="border rounded-md overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    {columns.map((column) => (
                      <TableHead key={column.key}>{column.header}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {/* No data state */}
                  <TableRow>
                    <TableCell colSpan={columns.length} className="h-40 text-center">
                      <div className="flex flex-col items-center justify-center py-8">
                        <div className="w-16 h-16 mb-2">
                          <svg width="64" height="64" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M32 56C45.2548 56 56 45.2548 56 32C56 18.7452 45.2548 8 32 8C18.7452 8 8 18.7452 8 32C8 45.2548 18.7452 56 32 56Z" stroke="#E5E7EB" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
                            <path d="M32 36C34.2091 36 36 34.2091 36 32C36 29.7909 34.2091 28 32 28C29.7909 28 28 29.7909 28 32C28 34.2091 29.7909 36 32 36Z" stroke="#E5E7EB" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
                            <path d="M36 32H46" stroke="#E5E7EB" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
                            <path d="M18 32H28" stroke="#E5E7EB" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
                          </svg>
                        </div>
                        <p className="text-gray-500">No data</p>
                      </div>
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
};

export default PromoCodeStatisticsReport;
