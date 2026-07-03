import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * Category create — duplicate names are ALLOWED (ISOLATED integration test).
 *
 * Category names are intentionally not unique: creating two categories with the
 * same name must both succeed (200) and persist two documents. (Previously a
 * unique `name` index rejected the second with an uncaught E11000 -> 500.)
 * Missing description is still rejected (400).
 */

let mongo: MongoMemoryServer;
let app: Express;
let Profile: typeof import('@/models/Profile/profile.model').default;
let Category: typeof import('@/models/Courses/categories.model').default;
let AuthTokens: typeof import('@/utils/tokens').AuthTokens;

let adminToken: string;

beforeAll(async () => {
  process.env.JSON_WEB_TOKEN_SECRET = process.env.JSON_WEB_TOKEN_SECRET || 'test-jwt-secret';
  process.env.JSON_WEB_NEXTTOKEN_SECRET = process.env.JSON_WEB_NEXTTOKEN_SECRET || 'test-next-secret';

  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());

  const categoryRoutes = (await import('@/routes/category/category.routes')).default;
  Profile = (await import('@/models/Profile/profile.model')).default;
  Category = (await import('@/models/Courses/categories.model')).default;
  AuthTokens = (await import('@/utils/tokens')).AuthTokens;

  app = express();
  app.use(cookieParser());
  app.use(express.json());
  app.use('/category', categoryRoutes);

  // Ensure the unique index exists in the in-memory DB (matches production).
  await Category.init();

  const admin = await Profile.create({
    first_name: 'Adminx', last_name: 'Tester', email: 'admin@catcreate.test',
    phone: '9000003001', role: 'admin', password: 'Test@12345',
  });
  adminToken = new AuthTokens({ userId: String(admin._id), email: admin.email }).generateAccessToken() as string;
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

const createCategory = (body: any) =>
  request(app).post('/category/create-category').set({ Authorization: `Bearer ${adminToken}` }).send(body);

describe('POST /category/create-category — duplicate names allowed', () => {
  test('a single create succeeds (200)', async () => {
    const res = await createCategory({ name: 'Solo Cat', description: 'desc' });
    expect(res.status, res.text).toBe(200);
  });

  test('creating two categories with the SAME name both succeed and both persist', async () => {
    const first = await createCategory({ name: 'Same Name', description: 'first' });
    expect(first.status, first.text).toBe(200);

    const second = await createCategory({ name: 'Same Name', description: 'second' });
    expect(second.status, second.text).toBe(200); // NOT rejected — duplicates allowed

    expect(await Category.countDocuments({ name: 'Same Name' })).toBe(2);
  });

  test('missing description is still rejected (400)', async () => {
    const res = await createCategory({ name: 'No Desc Cat' });
    expect(res.status).toBe(400);
  });
});
