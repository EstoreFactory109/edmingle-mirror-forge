# How to Add Test Courses to Your Database

Since you're not seeing any courses, you need to add them to your Supabase database. Here's how:

## Method 1: Using Supabase Dashboard (Easiest)

1. **Login to Supabase**
   - Go to https://app.supabase.com
   - Login to your project

2. **Navigate to SQL Editor**
   - Click on "SQL Editor" in the left sidebar
   - Click "New query"

3. **Run Course Creation Script**
   ```sql
   -- Create test courses
   INSERT INTO courses (title, description, image_url, duration_hours, is_published, types, price)
   VALUES 
   (
       'Complete Web Development Bootcamp',
       'Learn HTML, CSS, JavaScript, React, Node.js and more.',
       'https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=800',
       40,
       true,
       'live',
       999
   ),
   (
       'Advanced React Course',
       'Master React, Redux, and modern frontend development.',
       'https://images.unsplash.com/photo-1633356122544-f134324a6cee?w=800',
       25,
       true,
       'live',
       599
   ),
   (
       'Free JavaScript Basics',
       'Get started with JavaScript programming.',
       'https://images.unsplash.com/photo-1579468118864-1b9ea3c0db4a?w=800',
       10,
       true,
       'video',
       0
   );
   ```

4. **Get Course IDs**
   ```sql
   SELECT id, title FROM courses;
   ```
   Copy the IDs from the results.

5. **Create Batches** (Replace `YOUR_COURSE_ID` with actual IDs)
   ```sql
   -- Create batches for each course
   INSERT INTO batches (course_id, title, start_date, end_date, max_students)
   VALUES 
   ('YOUR_COURSE_ID_1', 'Web Development Batch 1', CURRENT_DATE, CURRENT_DATE + INTERVAL '90 days', 50),
   ('YOUR_COURSE_ID_2', 'React Batch 1', CURRENT_DATE, CURRENT_DATE + INTERVAL '60 days', 30),
   ('YOUR_COURSE_ID_3', 'JavaScript Batch 1', CURRENT_DATE, CURRENT_DATE + INTERVAL '30 days', 100);
   ```

6. **Create Pricing Plans**
   ```sql
   -- Create pricing plans for all courses
   INSERT INTO pricing_plans (course_id, name, price, currency, is_active)
   SELECT 
       id as course_id,
       'Standard Plan' as name,
       price as price,
       'INR' as currency,
       true as is_active
   FROM courses
   WHERE is_published = true;
   ```

## Method 2: Quick All-in-One Script

Run this complete script in Supabase SQL Editor:

```sql
-- Step 1: Create courses and get their IDs
WITH inserted_courses AS (
    INSERT INTO courses (title, description, image_url, duration_hours, is_published, types, price)
    VALUES 
    (
        'Complete Web Development Bootcamp',
        'Learn HTML, CSS, JavaScript, React, Node.js and more. Build real projects!',
        'https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=800',
        40,
        true,
        'live',
        999
    ),
    (
        'Advanced React & Redux',
        'Master React, Redux, and modern frontend development techniques.',
        'https://images.unsplash.com/photo-1633356122544-f134324a6cee?w=800',
        25,
        true,
        'live',
        599
    ),
    (
        'Python for Beginners',
        'Learn Python programming from scratch. Perfect for beginners!',
        'https://images.unsplash.com/photo-1526379095098-d400fd0bf935?w=800',
        20,
        true,
        'video',
        399
    ),
    (
        'Free JavaScript Course',
        'Get started with JavaScript. Learn the basics for free!',
        'https://images.unsplash.com/photo-1579468118864-1b9ea3c0db4a?w=800',
        10,
        true,
        'video',
        0
    )
    RETURNING id, title, price
),
-- Step 2: Create batches for each course
inserted_batches AS (
    INSERT INTO batches (course_id, title, start_date, end_date, max_students)
    SELECT 
        id,
        title || ' - Batch 1',
        CURRENT_DATE,
        CURRENT_DATE + INTERVAL '90 days',
        50
    FROM inserted_courses
    RETURNING course_id
)
-- Step 3: Create pricing plans
INSERT INTO pricing_plans (course_id, name, price, currency, is_active)
SELECT 
    id,
    'Standard Plan',
    price,
    'INR',
    true
FROM inserted_courses;
```

## Verify Your Data

After running the scripts, verify:

1. **Check Courses**
   ```sql
   SELECT * FROM courses WHERE is_published = true;
   ```

2. **Check Batches**
   ```sql
   SELECT b.*, c.title as course_title 
   FROM batches b 
   JOIN courses c ON b.course_id = c.id;
   ```

3. **Check Pricing Plans**
   ```sql
   SELECT p.*, c.title as course_title 
   FROM pricing_plans p 
   JOIN courses c ON p.course_id = c.id 
   WHERE p.is_active = true;
   ```

## Now Test the Payment Flow

1. Go back to your application: http://localhost:5173
2. Navigate to Courses page
3. You should now see the courses with "Enroll Now" buttons
4. Click on a paid course to test the payment flow!

## Troubleshooting

- **Still no courses?** Make sure your Supabase connection is working
- **Enroll button not showing?** Check browser console for errors
- **Database errors?** Make sure all required tables exist (courses, batches, pricing_plans, enrollments)
