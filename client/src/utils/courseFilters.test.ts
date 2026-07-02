import { describe, test, expect } from 'vitest';
import {
  isCourseHiddenForRole,
  filterCoursesByRole,
  filterCoursesForPublic,
  isCourseVisible,
  type Course,
} from './courseFilters';

const make = (over: Partial<Course>): Course =>
  ({ _id: 'x', title: 't', description: 'd', is_published: true, ...over } as Course);

describe('isCourseHiddenForRole — hidden/hidden_from truth table', () => {
  test('not hidden => visible to everyone', () => {
    const c = make({ hidden: false, hidden_from: 'all' });
    for (const role of ['admin', 'trainer', 'student', undefined]) {
      expect(isCourseHiddenForRole(c, role as any)).toBe(false);
    }
  });

  test("hidden_from 'all' => only admin sees it", () => {
    const c = make({ hidden: true, hidden_from: 'all' });
    expect(isCourseHiddenForRole(c, 'admin')).toBe(false);
    expect(isCourseHiddenForRole(c, 'trainer')).toBe(true);
    expect(isCourseHiddenForRole(c, 'student')).toBe(true);
    expect(isCourseHiddenForRole(c, undefined)).toBe(true); // anonymous/public
  });

  test("hidden_from 'students' => hidden from students, visible to trainers & admin", () => {
    const c = make({ hidden: true, hidden_from: 'students' });
    expect(isCourseHiddenForRole(c, 'admin')).toBe(false);
    expect(isCourseHiddenForRole(c, 'trainer')).toBe(false);
    expect(isCourseHiddenForRole(c, 'student')).toBe(true);
    expect(isCourseHiddenForRole(c, undefined)).toBe(true); // public = student audience
  });

  test("hidden_from 'trainers' => hidden from trainers, visible to students & admin", () => {
    const c = make({ hidden: true, hidden_from: 'trainers' });
    expect(isCourseHiddenForRole(c, 'admin')).toBe(false);
    expect(isCourseHiddenForRole(c, 'trainer')).toBe(true);
    expect(isCourseHiddenForRole(c, 'student')).toBe(false);
    expect(isCourseHiddenForRole(c, undefined)).toBe(false); // public sees student-facing course
  });

  test('BACKWARD COMPAT: hidden with no hidden_from behaves as "all"', () => {
    const c = make({ hidden: true }); // legacy doc, no hidden_from
    expect(isCourseHiddenForRole(c, 'admin')).toBe(false);
    expect(isCourseHiddenForRole(c, 'trainer')).toBe(true);
    expect(isCourseHiddenForRole(c, 'student')).toBe(true);
  });
});

describe('filterCoursesByRole', () => {
  const courses = [
    make({ _id: 'visible', hidden: false }),
    make({ _id: 'hidAll', hidden: true, hidden_from: 'all' }),
    make({ _id: 'hidStudents', hidden: true, hidden_from: 'students' }),
    make({ _id: 'hidTrainers', hidden: true, hidden_from: 'trainers' }),
    make({ _id: 'draft', hidden: false, is_published: false }),
  ];
  const ids = (cs: Course[]) => cs.map((c) => c._id).sort();

  test('admin sees everything (incl. drafts and hidden)', () => {
    expect(ids(filterCoursesByRole(courses, 'admin'))).toEqual(
      ['draft', 'hidAll', 'hidStudents', 'hidTrainers', 'visible'].sort(),
    );
  });

  test('student sees published, non-hidden-from-students', () => {
    // visible + hidTrainers (hidden from trainers only)
    expect(ids(filterCoursesByRole(courses, 'student'))).toEqual(['hidTrainers', 'visible'].sort());
  });

  test('trainer sees published, non-hidden-from-trainers', () => {
    // visible + hidStudents (hidden from students only)
    expect(ids(filterCoursesByRole(courses, 'trainer'))).toEqual(['hidStudents', 'visible'].sort());
  });

  test('public (no role) behaves like the student audience', () => {
    expect(ids(filterCoursesForPublic(courses))).toEqual(['hidTrainers', 'visible'].sort());
  });

  test('drafts are never shown to non-admins', () => {
    expect(filterCoursesByRole(courses, 'student').some((c) => c._id === 'draft')).toBe(false);
    expect(filterCoursesByRole(courses, 'trainer').some((c) => c._id === 'draft')).toBe(false);
  });
});

describe('isCourseVisible', () => {
  test('mirrors filter semantics per role', () => {
    const hidTrainers = make({ hidden: true, hidden_from: 'trainers' });
    expect(isCourseVisible(hidTrainers, 'student')).toBe(true);
    expect(isCourseVisible(hidTrainers, 'trainer')).toBe(false);
    expect(isCourseVisible(hidTrainers, 'admin')).toBe(true);
  });
});
