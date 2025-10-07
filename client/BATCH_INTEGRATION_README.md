# Batch Routes Integration

This document describes the integration of batch routes and batch schedule routes with the frontend client.

## Overview

The integration provides a complete CRUD interface for managing batches and batch schedules through the backend API, replacing direct Supabase calls with proper API service calls.

## New Files Created

### 1. BatchService (`src/services/BatchService.ts`)
- Complete API service for batch and batch schedule operations
- TypeScript interfaces for all data structures
- Error handling and response formatting
- Utility methods for time formatting and status calculation

### 2. useBatchOperations Hook (`src/hooks/useBatchOperations.ts`)
- React hook that wraps BatchService operations
- Provides loading states and error handling
- Toast notifications for user feedback
- Simplified API for components

### 3. BatchScheduleManager Component (`src/components/admin/BatchScheduleManager.tsx`)
- Dedicated component for managing batch schedules
- Full CRUD operations for schedules
- Form validation and time formatting
- Responsive table layout

## Updated Files

### 1. API Configuration (`src/lib/api-config.ts`)
- Added batch and batchSchedule endpoint configurations
- Organized endpoints by feature

### 2. BatchesTab Component (`src/components/admin/courses/tabs/BatchesTab.tsx`)
- Updated to use new BatchService API
- Replaced Supabase calls with API service calls
- Maintained existing UI and functionality

### 3. Main Batches Page (`src/pages/admin/Batches.tsx`)
- Updated to use new BatchService API
- Replaced Supabase calls with API service calls
- Maintained existing UI and functionality

### 4. useBatchesData Hook (`src/hooks/useBatchesData.ts`)
- Added optional API integration
- Backward compatible with existing Supabase usage
- Can switch between API and direct Supabase calls

## API Endpoints

### Batch Operations
- `POST /batch/create-batch` - Create a new batch
- `GET /batch/batch-by-id/:id` - Get batch by ID
- `PUT /batch/update-batch/:id` - Update batch
- `DELETE /batch/delete-batch/:id` - Delete batch
- `GET /batch/all-batches` - Get all batches
- `GET /batch/batches-by-courseid/:courseId` - Get batches by course

### Batch Schedule Operations
- `POST /batch/create-batchschedule` - Create batch schedule
- `GET /batch/batchscheduled-by-id/:id` - Get schedule by ID
- `PUT /batch/update-batchschedule/:id` - Update schedule
- `DELETE /batch/delete-batchschedule/:id` - Delete schedule
- `GET /batch/all-batchschedules` - Get all schedules
- `GET /batch/all-batchschedule-by-batchid/:batchId` - Get schedules by batch

## Usage Examples

### Using the BatchService directly:
```typescript
import BatchService from '@/services/BatchService';

// Create a batch
const batch = await BatchService.createBatch({
  title: "Web Development Batch 1",
  course_id: "course-id",
  start_date: "2024-01-01",
  end_date: "2024-04-01",
  max_students: 30,
  trainer_id: "trainer-id"
});

// Get batches by course
const batches = await BatchService.getBatchesByCourseId("course-id");
```

### Using the useBatchOperations hook:
```typescript
import { useBatchOperations } from '@/hooks/useBatchOperations';

const MyComponent = () => {
  const { createBatch, updateBatch, deleteBatch, loading } = useBatchOperations();
  
  const handleCreate = async () => {
    const result = await createBatch(batchData);
    if (result) {
      // Handle success
    }
  };
};
```

### Using the BatchScheduleManager component:
```typescript
import { BatchScheduleManager } from '@/components/admin/BatchScheduleManager';

<BatchScheduleManager 
  batchId="batch-id"
  batchTitle="Batch Title"
  onClose={() => setShowManager(false)}
/>
```

## Data Types

### Batch Interface
```typescript
interface Batch {
  id?: string;
  title: string;
  course_id: string;
  start_date: string;
  end_date: string;
  max_students: number;
  trainer_id?: string;
  description?: string;
  status?: 'upcoming' | 'ongoing' | 'completed';
  created_at?: string;
  updated_at?: string;
}
```

### BatchSchedule Interface
```typescript
interface BatchSchedule {
  id?: string;
  batch_id: string;
  day_of_week: number; // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  start_time: string; // HH:MM format
  end_time: string; // HH:MM format
  created_at?: string;
  updated_at?: string;
}
```

## Migration Notes

1. **Backward Compatibility**: The existing components continue to work with the new API integration
2. **Gradual Migration**: Components can be updated one by one to use the new API
3. **Error Handling**: All API calls include proper error handling and user feedback
4. **Type Safety**: Full TypeScript support with proper interfaces
5. **Loading States**: All operations provide loading states for better UX

## Future Enhancements

1. **Batch Schedule Integration**: Integrate batch schedules into the main batch management flow
2. **Real-time Updates**: Add WebSocket support for real-time batch updates
3. **Bulk Operations**: Add support for bulk batch operations
4. **Advanced Filtering**: Add advanced filtering and search capabilities
5. **Export/Import**: Add batch data export/import functionality

## Testing

The integration includes:
- Type safety with TypeScript
- Error handling for all operations
- Loading states for better UX
- Toast notifications for user feedback
- Form validation for data integrity

## Dependencies

- React Hook Form for form management
- Zod for form validation
- Sonner for toast notifications
- Lucide React for icons
- Shadcn/ui components for UI elements
