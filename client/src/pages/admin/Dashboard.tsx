
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Users, BookOpen, GraduationCap, DollarSign, Video, ExternalLink } from 'lucide-react';
import QuickBatchActions from '@/components/admin/QuickBatchActions';
import UpcomingClassCard from '@/components/admin/UpcomingClassCard';
import ErrorBoundary from '@/components/ErrorBoundary';
import { useDashboardStats, useRecentActivity, useDemoClassMeeting } from '@/hooks/useDashboardData';

const Dashboard = () => {
  console.log("Dashboard component rendering");

  // Fetch dashboard data
  const { data: statsData, isLoading: statsLoading, error: statsError } = useDashboardStats();
  const { data: activityData, isLoading: activityLoading, error: activityError } = useRecentActivity(5);
  const { data: demoClassData } = useDemoClassMeeting();

  // Format currency
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  // Format timestamp
  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffInHours = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60));
    
    if (diffInHours < 1) return 'Just now';
    if (diffInHours < 24) return `${diffInHours} hour${diffInHours > 1 ? 's' : ''} ago`;
    
    const diffInDays = Math.floor(diffInHours / 24);
    if (diffInDays < 7) return `${diffInDays} day${diffInDays > 1 ? 's' : ''} ago`;
    
    return date.toLocaleDateString();
  };

  const isThursday = new Date().getDay() === 4;

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold">Admin Dashboard</h1>
      </div>

      {/* Stats Cards */}
      <ErrorBoundary fallback={<div className="text-red-500">Error loading stats</div>}>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Students</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              {statsLoading ? (
                <div className="animate-pulse">
                  <div className="h-8 bg-gray-200 rounded mb-2"></div>
                  <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                </div>
              ) : statsError ? (
                <div className="text-red-500">Error loading data</div>
              ) : (
                <>
                  <div className="text-2xl font-bold">{statsData?.totalStudents?.toLocaleString() || '0'}</div>
                  <p className="text-xs text-muted-foreground">{statsData?.changes?.students || 'No change'}</p>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Active Courses</CardTitle>
              <BookOpen className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              {statsLoading ? (
                <div className="animate-pulse">
                  <div className="h-8 bg-gray-200 rounded mb-2"></div>
                  <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                </div>
              ) : statsError ? (
                <div className="text-red-500">Error loading data</div>
              ) : (
                <>
                  <div className="text-2xl font-bold">{statsData?.activeCourses || '0'}</div>
                  <p className="text-xs text-muted-foreground">{statsData?.changes?.courses || 'No change'}</p>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Enrollments</CardTitle>
              <GraduationCap className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              {statsLoading ? (
                <div className="animate-pulse">
                  <div className="h-8 bg-gray-200 rounded mb-2"></div>
                  <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                </div>
              ) : statsError ? (
                <div className="text-red-500">Error loading data</div>
              ) : (
                <>
                  <div className="text-2xl font-bold">{statsData?.totalEnrollments?.toLocaleString() || '0'}</div>
                  <p className="text-xs text-muted-foreground">{statsData?.changes?.enrollments || 'No change'}</p>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Revenue</CardTitle>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              {statsLoading ? (
                <div className="animate-pulse">
                  <div className="h-8 bg-gray-200 rounded mb-2"></div>
                  <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                </div>
              ) : statsError ? (
                <div className="text-red-500">Error loading data</div>
              ) : (
                <>
                  <div className="text-2xl font-bold">{formatCurrency(statsData?.totalRevenue || 0)}</div>
                  <p className="text-xs text-muted-foreground">{statsData?.changes?.revenue || 'No change'}</p>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </ErrorBoundary>

      {/* Next Upcoming Class */}
      <ErrorBoundary fallback={
        <Card>
          <CardHeader>
            <CardTitle>Next Upcoming Class</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-red-500">Error loading upcoming class. Please refresh the page.</p>
          </CardContent>
        </Card>
      }>
        <UpcomingClassCard />
      </ErrorBoundary>

      {/* Start Thursday Demo Class */}
      {demoClassData && (
        <Card className={`border ${isThursday ? 'border-blue-300 bg-blue-50/50' : 'border-gray-200'}`}>
          <CardContent className="flex items-center justify-between py-4">
            <div className="flex items-center gap-3">
              <Video className={`h-5 w-5 ${isThursday ? 'text-blue-600' : 'text-gray-400'}`} />
              <div>
                <p className="font-medium text-sm">{demoClassData.topic}</p>
                <p className="text-xs text-muted-foreground">Every Thursday at 7:00 PM</p>
              </div>
              <Badge variant={isThursday ? 'default' : 'secondary'} className={isThursday ? 'bg-green-500' : ''}>
                {isThursday ? 'Today' : 'Thursday Only'}
              </Badge>
            </div>
            <Button
              disabled={!isThursday}
              className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
              onClick={() => {
                if (demoClassData.start_url) {
                  window.open(demoClassData.start_url, '_blank');
                }
              }}
            >
              <Video className="h-4 w-4 mr-2" />
              Start Demo Class
              <ExternalLink className="h-4 w-4 ml-2" />
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Quick Actions for Batches Missing Meetings */}
      <ErrorBoundary fallback={
        <Card>
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-red-500">Error loading batch actions. Please refresh the page.</p>
          </CardContent>
        </Card>
      }>
        <QuickBatchActions />
      </ErrorBoundary>

      {/* Recent Activity */}
      <ErrorBoundary fallback={<div className="text-red-500">Error loading recent activity</div>}>
        <Card>
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
          </CardHeader>
          <CardContent>
            {activityLoading ? (
              <div className="space-y-4">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="flex items-center space-x-4">
                    <div className="w-2 h-2 bg-gray-200 rounded-full animate-pulse"></div>
                    <div className="flex-1">
                      <div className="h-4 bg-gray-200 rounded mb-2 animate-pulse"></div>
                      <div className="h-3 bg-gray-200 rounded w-3/4 animate-pulse"></div>
                    </div>
                    <div className="h-3 bg-gray-200 rounded w-16 animate-pulse"></div>
                  </div>
                ))}
              </div>
            ) : activityError ? (
              <div className="text-red-500">Error loading recent activity</div>
            ) : !activityData || activityData.length === 0 ? (
              <div className="text-gray-500 text-center py-4">No recent activity</div>
            ) : (
              <div className="space-y-4">
                {activityData.map((activity: any, index: number) => (
                  <div key={index} className="flex items-center space-x-4">
                    <div className={`w-2 h-2 rounded-full ${
                      activity.color === 'blue' ? 'bg-blue-500' :
                      activity.color === 'green' ? 'bg-green-500' :
                      activity.color === 'orange' ? 'bg-orange-500' :
                      'bg-gray-500'
                    }`}></div>
                    <div className="flex-1">
                      <p className="text-sm font-medium">{activity.title}</p>
                      <p className="text-xs text-muted-foreground">{activity.description}</p>
                    </div>
                    <div className="text-xs text-muted-foreground">{formatTimestamp(activity.timestamp)}</div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </ErrorBoundary>
    </div>
  );
};

export default Dashboard;
