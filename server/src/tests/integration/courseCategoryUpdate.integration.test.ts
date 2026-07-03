import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * Editing a course's category — ISOLATED integration test.
 *
 * Exercises the new PUT /course/update-course/:id category path against a real
 * in-memory MongoDB through the actual route: it must update course.category AND
 * keep the Category.courses back-reference in sync (move the id from the old
 * category to the new one). Also verifies admin-only access and that omitting
 * category leaves it untouched.
 */

let mongo: MongoMemoryServer;
let app: Express;
let Course: typeof import('@/models/Courses/course.model').default;
let Category: typeof import('@/models/Courses/categories.model').default;
let Profile: typeof import('@/models/Profile/profile.model').default;
let AuthTokens: typeof import('@/utils/tokens').AuthTokens;

let adminToken: string;
let studentToken: string;
let catA: any;
let catB: any;
let courseId: string;

beforeAll(async () => {
  process.env.JSON_WEB_TOKEN_SECRET = process.env.JSON_WEB_TOKEN_SECRET || 'test-jwt-secret';

  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());

  const courseRoutes = (await import('@/routes/course/course.routes')).default;
  Course = (await import('@/models/Courses/course.model')).default;
  Category = (await import('@/models/Courses/categories.model')).default;
  Profile = (await import('@/models/Profile/profile.model')).default;
  AuthTokens = (await import('@/utils/tokens')).AuthTokens;

  app = express();
  app.use(cookieParser());
  app.use(express.json());
  app.use('/course', courseRoutes);

  const admin = await Profile.create({
    first_name: 'Adminx', last_name: 'Tester', email: 'admin@cat.test',
    phone: '9000002001', role: 'admin', password: 'Test@12345',
  });
  adminToken = new AuthTokens({ userId: String(admin._id), email: admin.email }).generateAccessToken() as string;

  const student = await Profile.create({
    first_name: 'Studx', last_name: 'Tester', email: 'stud@cat.test',
    phone: '9000002002', role: 'student', password: 'Test@12345', verified: true,
  });
  studentToken = new AuthTokens({ userId: String(student._id), email: student.email }).generateAccessToken() as string;

  catA = await Category.create({ name: 'Category A' });
  catB = await Category.create({ name: 'Category B' });

  const course = await Course.create({
    title: 'Cat Course', description: 'desc', duration_hours: 1, types: 'live',
    is_published: true, category: catA._id,
  });
  courseId = String(course._id);
  // Mirror create-time linkage: the course sits in Category A's courses[].
  await Category.findByIdAndUpdate(catA._id, { $addToSet: { courses: course._id } });
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

const update = (body: any, tok: string) =>
  request(app).put(`/course/update-course/${courseId}`).set({ Authorization: `Bearer ${tok}` }).send(body);

describe('Edit course category — PUT /course/update-course/:id', () => {
  test('non-admin cannot update the course', async () => {
    const res = await update({ category: String(catB._id) }, studentToken);
    expect(res.status).toBe(403);
  });

  test('admin changes category, and the Category.courses back-reference moves A -> B', async () => {
    const res = await update({ category: String(catB._id) }, adminToken);
    expect(res.status, res.text).toBe(200);

    const course = await Course.findById(courseId).select('category').lean();
    expect(String((course as any).category)).toBe(String(catB._id));

    const a = await Category.findById(catA._id).select('courses').lean();
    const b = await Category.findById(catB._id).select('courses').lean();
    expect((a as any).courses.map(String)).not.toContain(courseId); // pulled from old
    expect((b as any).courses.map(String)).toContain(courseId);     // added to new
  });

  test('updating other fields without category leaves the category untouched', async () => {
    const res = await update({ title: 'Renamed Cat Course' }, adminToken);
    expect(res.status, res.text).toBe(200);

    const course = await Course.findById(courseId).select('category title').lean();
    expect((course as any).title).toBe('Renamed Cat Course');
    expect(String((course as any).category)).toBe(String(catB._id)); // still B
  });

  test('empty-string category is ignored (does not wipe the category)', async () => {
    const res = await update({ category: '' }, adminToken);
    expect(res.status, res.text).toBe(200);

    const course = await Course.findById(courseId).select('category').lean();
    expect(String((course as any).category)).toBe(String(catB._id)); // unchanged
  });
});
