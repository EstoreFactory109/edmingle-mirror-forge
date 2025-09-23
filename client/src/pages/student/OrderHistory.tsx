
import React from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

const OrderHistory = () => {
  // Mock order data
  const orders = [
    {
      id: '#106',
      name: 'New Course Test course for payment',
      date: 'April 22, 2025, 5:36 pm',
      price: '₹10.00',
      status: 'completed',
      paymentMethod: 'Razorpay'
    },
    {
      id: '#105',
      name: 'New Course Test course for payment',
      date: 'April 22, 2025, 5:35 pm',
      price: '₹10.00',
      status: 'incomplete',
      paymentMethod: 'Razorpay'
    },
    {
      id: '#103',
      name: 'Private: P101 Complete Care Prenatal yoga Classes (Guided)(7:30am to 8:30 am)',
      date: 'April 22, 2025, 2:46 pm',
      price: '₹2,500.00',
      status: 'completed',
      paymentMethod: 'Razorpay'
    }
  ];

  return (
    <div className="container p-6 max-w-6xl">
      <h1 className="text-2xl font-bold mb-4">Order History</h1>

      <div className="flex mb-6 space-x-4">
        <Button variant="outline" className="border-red-500 text-red-500 hover:bg-red-50">Today</Button>
        <Button variant="outline" className="border-gray-200 hover:bg-gray-50">Monthly</Button>
        <Button variant="outline" className="border-gray-200 hover:bg-gray-50">Yearly</Button>
        <div className="ml-auto">
          <div className="relative">
            <input 
              type="text" 
              className="border border-gray-200 rounded-md px-4 py-2 pr-10" 
              placeholder="Y-M-d -- Y-M-d"
            />
            <div className="absolute right-3 top-2">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-gray-500"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
            </div>
          </div>
        </div>
      </div>

      <Card className="shadow-sm border-gray-100">
        <CardContent className="p-0">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr className="text-left">
                <th className="p-4">Order ID</th>
                <th className="p-4">Name</th>
                <th className="p-4">Date</th>
                <th className="p-4">Price</th>
                <th className="p-4">Status</th>
                <th className="p-4">Payment Method</th>
                <th className="p-4"></th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id} className="border-t border-gray-100">
                  <td className="p-4">{order.id}</td>
                  <td className="p-4">
                    <div className="flex items-start">
                      <span className="mr-2">•</span>
                      <span>{order.name}</span>
                    </div>
                  </td>
                  <td className="p-4">{order.date}</td>
                  <td className="p-4">{order.price}</td>
                  <td className="p-4">
                    <span 
                      className={`px-3 py-1 rounded-full text-xs ${
                        order.status === 'completed' 
                          ? 'bg-green-100 text-green-800' 
                          : 'bg-gray-100 text-gray-800'
                      }`}
                    >
                      {order.status === 'completed' ? 'Completed' : 'Incomplete'}
                    </span>
                  </td>
                  <td className="p-4">{order.paymentMethod}</td>
                  <td className="p-4">
                    {order.status === 'completed' && (
                      <Button variant="outline" className="border-red-500 text-red-500 hover:bg-red-50">
                        Invoice
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
};

export default OrderHistory;
