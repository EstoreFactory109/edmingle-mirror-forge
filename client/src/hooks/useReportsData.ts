
import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, addDays, addWeeks, addMonths, format, isValid, parseISO } from 'date-fns';

type ViewMode = 'Day' | 'Week' | 'Month' | 'Year';

type DateRange = {
  startDate: Date;
  endDate: Date;
};

// Get date range based on view mode and reference date
export const getDateRange = (viewMode: ViewMode, date: Date): DateRange => {
  switch (viewMode) {
    case 'Day':
      return {
        startDate: startOfDay(date),
        endDate: endOfDay(date)
      };
    case 'Week':
      return {
        startDate: startOfWeek(date, { weekStartsOn: 1 }),
        endDate: endOfWeek(date, { weekStartsOn: 1 })
      };
    case 'Month':
      return {
        startDate: startOfMonth(date),
        endDate: endOfMonth(date)
      };
    case 'Year':
      return {
        startDate: new Date(date.getFullYear(), 0, 1),
        endDate: new Date(date.getFullYear(), 11, 31, 23, 59, 59, 999)
      };
    default:
      return {
        startDate: startOfDay(date),
        endDate: endOfDay(date)
      };
  }
};

// Get next date range based on current view mode and date range
export const getNextDateRange = (viewMode: ViewMode, currentRange: DateRange): DateRange => {
  switch (viewMode) {
    case 'Day':
      return {
        startDate: addDays(currentRange.startDate, 1),
        endDate: addDays(currentRange.endDate, 1)
      };
    case 'Week':
      return {
        startDate: addWeeks(currentRange.startDate, 1),
        endDate: addWeeks(currentRange.endDate, 1)
      };
    case 'Month':
      return {
        startDate: addMonths(currentRange.startDate, 1),
        endDate: addMonths(currentRange.endDate, 1)
      };
    case 'Year':
      return {
        startDate: new Date(currentRange.startDate.getFullYear() + 1, 0, 1),
        endDate: new Date(currentRange.startDate.getFullYear() + 1, 11, 31, 23, 59, 59, 999)
      };
    default:
      return currentRange;
  }
};

// Get previous date range based on current view mode and date range
export const getPreviousDateRange = (viewMode: ViewMode, currentRange: DateRange): DateRange => {
  switch (viewMode) {
    case 'Day':
      return {
        startDate: addDays(currentRange.startDate, -1),
        endDate: addDays(currentRange.endDate, -1)
      };
    case 'Week':
      return {
        startDate: addWeeks(currentRange.startDate, -1),
        endDate: addWeeks(currentRange.endDate, -1)
      };
    case 'Month':
      return {
        startDate: addMonths(currentRange.startDate, -1),
        endDate: addMonths(currentRange.endDate, -1)
      };
    case 'Year':
      return {
        startDate: new Date(currentRange.startDate.getFullYear() - 1, 0, 1),
        endDate: new Date(currentRange.startDate.getFullYear() - 1, 11, 31, 23, 59, 59, 999)
      };
    default:
      return currentRange;
  }
};

// Format date range for display
export const formatDateRange = (dateRange: DateRange): string => {
  return `${format(dateRange.startDate, 'dd MMM, yyyy')} to ${format(dateRange.endDate, 'dd MMM, yyyy')}`;
};

// Hook for fetching sales data
export const useSalesData = (startDate: Date, endDate: Date) => {
  return useQuery({
    queryKey: ['sales', format(startDate, 'yyyy-MM-dd'), format(endDate, 'yyyy-MM-dd')],
    queryFn: async () => {
      // Fetch payment transactions in the given date range
      const { data: transactionsData, error: transactionsError } = await supabase
        .from('payment_transactions')
        .select(`
          id, 
          transaction_id, 
          payment_date, 
          amount, 
          payment_method, 
          status, 
          currency, 
          user_id,
          created_at
        `)
        .gte('payment_date', startDate.toISOString())
        .lte('payment_date', endDate.toISOString());

      if (transactionsError) {
        console.error('Error fetching transactions:', transactionsError);
        throw new Error('Failed to fetch transactions data');
      }

      // Get user details for each transaction
      let transactions = [];
      
      if (transactionsData.length > 0) {
        const userIds = transactionsData.map(transaction => transaction.user_id);
        
        const { data: usersData, error: usersError } = await supabase
          .from('profiles')
          .select('id, first_name, last_name, email, contact_number')
          .in('id', userIds);

        if (usersError) {
          console.error('Error fetching user profiles:', usersError);
        }

        const usersMap = new Map();
        if (usersData) {
          usersData.forEach(user => {
            usersMap.set(user.id, user);
          });
        }

        transactions = transactionsData.map(transaction => {
          const user = usersMap.get(transaction.user_id) || { 
            first_name: 'Unknown', 
            last_name: 'User', 
            email: 'unknown@example.com',
            contact_number: 'N/A'
          };

          return {
            ...transaction,
            userName: `${user.first_name} ${user.last_name}`,
            email: user.email,
            mobile: user.contact_number
          };
        });
      }

      // Calculate summary metrics
      const totalSales = transactions.reduce((sum, t) => sum + parseFloat(t.amount), 0);
      const totalPaid = transactions.filter(t => t.status === 'completed').reduce((sum, t) => sum + parseFloat(t.amount), 0);
      const totalOutstanding = transactions.filter(t => t.status === 'pending').reduce((sum, t) => sum + parseFloat(t.amount), 0);
      const totalOverdue = transactions.filter(t => t.status === 'failed').reduce((sum, t) => sum + parseFloat(t.amount), 0);
      
      // Group by date for the chart (according to viewMode)
      const chartData = transactions.reduce((acc, transaction) => {
        const date = new Date(transaction.payment_date);
        if (!isValid(date)) return acc;
        
        const dateKey = format(date, 'yyyy-MM-dd');
        
        if (!acc[dateKey]) {
          acc[dateKey] = {
            date: dateKey,
            value: 0
          };
        }
        
        acc[dateKey].value += parseFloat(transaction.amount);
        return acc;
      }, {});

      // Convert to array and sort by date
      const chartDataArray = Object.values(chartData).sort((a: any, b: any) => {
        return new Date(a.date).getTime() - new Date(b.date).getTime();
      });

      return {
        transactions,
        summary: {
          totalSales: totalSales.toFixed(2),
          totalPaid: totalPaid.toFixed(2),
          totalOutstanding: totalOutstanding.toFixed(2),
          totalOverdue: totalOverdue.toFixed(2)
        },
        chartData: chartDataArray
      };
    }
  });
};

// Hook for fetching enrollments data
export const useEnrollmentsData = (startDate: Date, endDate: Date) => {
  return useQuery({
    queryKey: ['enrollments', format(startDate, 'yyyy-MM-dd'), format(endDate, 'yyyy-MM-dd')],
    queryFn: async () => {
      try {
        // Check if Supabase is available
        const useSupabase = import.meta.env.VITE_USE_SUPABASE_STORAGE === 'true';
        if (!useSupabase) {
          console.log('Supabase disabled, returning empty enrollments data');
          return {
            enrollments: [],
            totalEnrollments: 0,
            chartData: []
          };
        }

        // Fetch enrollments in the given date range
        const { data: enrollmentsData, error: enrollmentsError } = await supabase
          .from('enrollments')
          .select(`
            id, 
            student_id, 
            batch_id, 
            pricing_plan_id, 
            created_at, 
            status,
            payment_status
          `)
          .gte('created_at', startDate.toISOString())
          .lte('created_at', endDate.toISOString());

        if (enrollmentsError) {
          console.error('Error fetching enrollments:', enrollmentsError);
          throw new Error('Failed to fetch enrollment data');
        }
      } catch (error) {
        console.error('Supabase connection error:', error);
        // Return empty data instead of throwing error
        return {
          enrollments: [],
          totalEnrollments: 0,
          chartData: []
        };
      }

      // Get detailed information for each enrollment
      let enrichedEnrollments = [];
      
      if (enrollmentsData.length > 0) {
        // Get all student IDs, batch IDs, and pricing plan IDs
        const studentIds = enrollmentsData.map(e => e.student_id);
        const batchIds = enrollmentsData.map(e => e.batch_id).filter(Boolean);
        const planIds = enrollmentsData.map(e => e.pricing_plan_id).filter(Boolean);
        
        // Fetch student profiles
        const { data: studentsData } = await supabase
          .from('profiles')
          .select('id, first_name, last_name, email, contact_number')
          .in('id', studentIds);
        
        // Fetch batches and related courses
        const { data: batchesData } = await supabase
          .from('batches')
          .select('id, title, course_id')
          .in('id', batchIds);
        
        // Fetch courses for those batches
        const courseIds = batchesData?.map(batch => batch.course_id).filter(Boolean) || [];
        const { data: coursesData } = await supabase
          .from('courses')
          .select('id, title')
          .in('id', courseIds);

        // Create maps for quick lookups
        const studentsMap = new Map();
        studentsData?.forEach(student => {
          studentsMap.set(student.id, student);
        });
        
        const batchesMap = new Map();
        batchesData?.forEach(batch => {
          batchesMap.set(batch.id, batch);
        });
        
        const coursesMap = new Map();
        coursesData?.forEach(course => {
          coursesMap.set(course.id, course);
        });

        // Enrich enrollment data
        enrichedEnrollments = enrollmentsData.map(enrollment => {
          const student = studentsMap.get(enrollment.student_id) || {
            first_name: 'Unknown',
            last_name: 'Student',
            email: 'unknown@example.com',
            contact_number: 'N/A'
          };
          
          const batch = batchesMap.get(enrollment.batch_id) || {
            title: 'Unknown Batch',
            course_id: null
          };
          
          const course = batch.course_id ? coursesMap.get(batch.course_id) || { title: 'Unknown Course' } : { title: 'Unknown Course' };
          
          return {
            ...enrollment,
            learnerName: `${student.first_name} ${student.last_name}`,
            email: student.email,
            mobile: student.contact_number,
            courseName: course.title,
            batchName: batch.title,
            enrollmentMode: enrollment.payment_status === 'paid' ? 'Paid' : 'Free',
            learnerType: 'Regular', // Default type
          };
        });
      }
      
      // Calculate summary metrics
      const totalEnrollments = enrichedEnrollments.length;
      
      // Count unique learners and their enrollment counts
      const learnerCounts = enrichedEnrollments.reduce((acc, enrollment) => {
        const studentId = enrollment.student_id;
        if (!acc[studentId]) {
          acc[studentId] = 0;
        }
        acc[studentId]++;
        return acc;
      }, {});
      
      const uniqueLearners = Object.keys(learnerCounts);
      const learnersWithSingleEnrollment = uniqueLearners.filter(id => learnerCounts[id] === 1).length;
      const learnersWithMultipleEnrollments = uniqueLearners.filter(id => learnerCounts[id] > 1).length;
      
      const averageEnrollmentsPerLearner = uniqueLearners.length > 0 
        ? totalEnrollments / uniqueLearners.length 
        : 0;
      
      // Group by date for the chart
      const chartData = enrichedEnrollments.reduce((acc, enrollment) => {
        const enrollmentDate = parseISO(enrollment.created_at);
        if (!isValid(enrollmentDate)) return acc;
        
        const dateKey = format(enrollmentDate, 'yyyy-MM-dd');
        
        if (!acc[dateKey]) {
          acc[dateKey] = {
            date: dateKey,
            value: 0
          };
        }
        
        acc[dateKey].value++;
        return acc;
      }, {});
      
      // Convert to array and sort by date
      const chartDataArray = Object.values(chartData).sort((a: any, b: any) => {
        return new Date(a.date).getTime() - new Date(b.date).getTime();
      });

      return {
        enrollments: enrichedEnrollments,
        summary: {
          totalEnrollments,
          learnersWithSingleEnrollment,
          learnersWithMultipleEnrollments,
          averageEnrollmentsPerLearner: averageEnrollmentsPerLearner.toFixed(2)
        },
        chartData: chartDataArray
      };
    }
  });
};

// Hook for fetching course-wise enrollments data
export const useCourseWiseEnrollmentsData = (startDate: Date, endDate: Date, counsellorId?: string) => {
  return useQuery({
    queryKey: ['courseWiseEnrollments', format(startDate, 'yyyy-MM-dd'), format(endDate, 'yyyy-MM-dd'), counsellorId],
    queryFn: async () => {
      // Fetch enrollments in the given date range
      let query = supabase
        .from('enrollments')
        .select(`
          id, 
          student_id, 
          batch_id, 
          created_at, 
          status
        `)
        .gte('created_at', startDate.toISOString())
        .lte('created_at', endDate.toISOString());
        
      const { data: enrollmentsData, error: enrollmentsError } = await query;

      if (enrollmentsError) {
        console.error('Error fetching enrollments:', enrollmentsError);
        throw new Error('Failed to fetch enrollment data');
      }

      // Get batch and course details
      let courseEnrollments = {};
      
      if (enrollmentsData.length > 0) {
        const batchIds = enrollmentsData.map(e => e.batch_id).filter(Boolean);
        
        // Fetch batches with course information
        const { data: batchesData, error: batchesError } = await supabase
          .from('batches')
          .select('id, title, course_id')
          .in('id', batchIds);
          
        if (batchesError) {
          console.error('Error fetching batches:', batchesError);
        }
        
        // Get all relevant course IDs
        const courseIds = batchesData?.map(batch => batch.course_id).filter(Boolean) || [];
        
        // Fetch course details
        const { data: coursesData, error: coursesError } = await supabase
          .from('courses')
          .select('id, title, description, image_url')
          .in('id', courseIds);
          
        if (coursesError) {
          console.error('Error fetching courses:', coursesError);
        }
        
        // Create maps for quick lookups
        const batchesMap = new Map();
        batchesData?.forEach(batch => {
          batchesMap.set(batch.id, batch);
        });
        
        const coursesMap = new Map();
        coursesData?.forEach(course => {
          coursesMap.set(course.id, course);
        });
        
        // Group enrollments by course
        enrollmentsData.forEach(enrollment => {
          const batch = batchesMap.get(enrollment.batch_id);
          if (batch && batch.course_id) {
            const courseId = batch.course_id;
            const course = coursesMap.get(courseId);
            
            if (course) {
              if (!courseEnrollments[courseId]) {
                courseEnrollments[courseId] = {
                  courseId,
                  courseName: course.title,
                  description: course.description,
                  imageUrl: course.image_url,
                  enrollmentsCount: 0,
                  batches: {}
                };
              }
              
              courseEnrollments[courseId].enrollmentsCount++;
              
              // Also track batch-wise enrollments
              if (!courseEnrollments[courseId].batches[batch.id]) {
                courseEnrollments[courseId].batches[batch.id] = {
                  batchId: batch.id,
                  batchName: batch.title,
                  enrollmentsCount: 0
                };
              }
              
              courseEnrollments[courseId].batches[batch.id].enrollmentsCount++;
            }
          }
        });
      }
      
      // Convert to array for easier consumption in components
      const courseEnrollmentsArray = Object.values(courseEnrollments);
      
      // For each course, convert batches object to array
      courseEnrollmentsArray.forEach((course: any) => {
        course.batchesData = Object.values(course.batches);
        delete course.batches;
      });

      return {
        courseEnrollments: courseEnrollmentsArray,
        totalCourses: courseEnrollmentsArray.length,
        totalEnrollments: courseEnrollmentsArray.reduce((sum, course: any) => sum + course.enrollmentsCount, 0)
      };
    }
  });
};

// Interface for counsellor data
export interface Counsellor {
  id: string;
  name: string;
}

// Hook to fetch counsellors (admin/trainer users)
export const useCounsellors = () => {
  return useQuery({
    queryKey: ['counsellors'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, first_name, last_name')
        .in('role', ['admin', 'trainer']);
        
      if (error) {
        console.error('Error fetching counsellors:', error);
        throw new Error('Failed to fetch counsellors');
      }
      
      const counsellors: Counsellor[] = data.map(user => ({
        id: user.id,
        name: `${user.first_name} ${user.last_name}`
      }));
      
      return [{ id: '', name: 'All Counsellors' }, ...counsellors];
    }
  });
};

// Utility for exporting data as CSV
export const exportToCSV = (data: any[], fileName: string) => {
  if (!data.length) return;
  
  // Get headers from the first object
  const headers = Object.keys(data[0]);
  
  // Convert data to CSV format
  const csvRows = [];
  
  // Add headers
  csvRows.push(headers.join(','));
  
  // Add rows
  for (const row of data) {
    const values = headers.map(header => {
      const value = row[header];
      const escaped = ('' + (value ?? '')).replace(/"/g, '""');
      return `"${escaped}"`;
    });
    csvRows.push(values.join(','));
  }
  
  // Combine into a single string
  const csvString = csvRows.join('\n');
  
  // Create a download link
  const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${fileName}_${format(new Date(), 'yyyy-MM-dd')}.csv`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};
