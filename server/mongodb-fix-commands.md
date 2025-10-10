# MongoDB Commands to Fix Enrollment Index

Run these commands in your MongoDB shell or MongoDB client to fix the enrollment collection index:

## Option 1: Using MongoDB Shell

```bash
# Connect to your MongoDB instance
mongosh

# Switch to your database
use pregnancy101

# Drop the old problematic index
db.enrollments.dropIndex("student_id_1_batch_id_1")

# Create the correct index
db.enrollments.createIndex(
  { "student_id": 1, "course_id": 1 }, 
  { "unique": true, "name": "student_id_1_course_id_1" }
)

# Verify the indexes
db.enrollments.getIndexes()
```

## Option 2: Using MongoDB Compass or Studio 3T

1. Connect to your MongoDB database
2. Navigate to the `pregnancy101` database
3. Go to the `enrollments` collection
4. Click on the "Indexes" tab
5. Find and delete the index named `student_id_1_batch_id_1`
6. Create a new index with:
   - Fields: `student_id` (1), `course_id` (1)
   - Options: `unique: true`, `name: "student_id_1_course_id_1"`

## Option 3: Using Node.js (if you have access to run scripts)

```javascript
import mongoose from 'mongoose';

async function fixIndex() {
  await mongoose.connect('your-mongodb-connection-string');
  const db = mongoose.connection.db;
  
  try {
    await db.collection('enrollments').dropIndex('student_id_1_batch_id_1');
    console.log('Dropped old index');
  } catch (e) {
    console.log('Index already dropped or does not exist');
  }
  
  await db.collection('enrollments').createIndex(
    { student_id: 1, course_id: 1 }, 
    { unique: true, name: 'student_id_1_course_id_1' }
  );
  console.log('Created new index');
  
  await mongoose.disconnect();
}

fixIndex();
```

## What This Fixes

- Removes the old `student_id_1_batch_id_1` index that was causing duplicate key errors
- Creates the correct `student_id_1_course_id_1` index for course-based enrollments
- Prevents duplicate enrollments per student per course
- Allows the enrollment creation to work properly during payment processing
