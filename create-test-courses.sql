-- Script to create test courses in Supabase
-- Run this in your Supabase SQL Editor

-- First, create some test courses
INSERT INTO courses (title, description, image_url, duration_hours, is_published, types, price, created_at, updated_at)
VALUES 
(
    'Complete Web Development Bootcamp',
    'Learn HTML, CSS, JavaScript, React, Node.js and more. Build real projects and become a full-stack developer.',
    'https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=800',
    40,
    true,
    'live',
    999,
    NOW(),
    NOW()
),
(
    'Advanced React & Redux Course',
    'Master React, Redux, React Router, and modern frontend development. Build production-ready applications.',
    'https://images.unsplash.com/photo-1633356122544-f134324a6cee?w=800',
    25,
    true,
    'live',
    599,
    NOW(),
    NOW()
),
(
    'Python for Data Science',
    'Learn Python programming, data analysis with Pandas, visualization with Matplotlib, and machine learning basics.',
    'https://images.unsplash.com/photo-1526379095098-d400fd0bf935?w=800',
    35,
    true,
    'video',
    799,
    NOW(),
    NOW()
),
(
    'UI/UX Design Fundamentals',
    'Master the principles of user interface and user experience design. Learn Figma, prototyping, and design systems.',
    'https://images.unsplash.com/photo-1561070791-2526d30994b5?w=800',
    20,
    true,
    'live',
    499,
    NOW(),
    NOW()
),
(
    'Free JavaScript Basics',
    'Get started with JavaScript programming. Learn variables, functions, loops, and basic web development.',
    'https://images.unsplash.com/photo-1579468118864-1b9ea3c0db4a?w=800',
    10,
    true,
    'video',
    0,
    NOW(),
    NOW()
);

-- Get the course IDs (you'll need to run this query separately to get the IDs)
-- SELECT id, title FROM courses;

-- Then create batches for each course (replace course_id with actual IDs from above)
-- You'll need to run these after getting the course IDs:

/*
-- Example batch creation (run after getting course IDs):
INSERT INTO batches (course_id, title, start_date, end_date, max_students)
SELECT 
    id as course_id,
    title || ' - Batch 1' as title,
    CURRENT_DATE + INTERVAL '7 days' as start_date,
    CURRENT_DATE + INTERVAL '90 days' as end_date,
    50 as max_students
FROM courses
WHERE is_published = true;

-- Create pricing plans for each course
INSERT INTO pricing_plans (course_id, name, price, currency, is_active)
SELECT 
    id as course_id,
    'Standard Plan' as name,
    price as price,
    'INR' as currency,
    true as is_active
FROM courses
WHERE is_published = true;
*/
