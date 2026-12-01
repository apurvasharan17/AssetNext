import { Department, Category, User, ROLES, type UserDoc, type Role } from '../models';
import { HttpError } from '../lib/http';
import { log, notify } from '../lib/activity';

// ---------- Departments ----------
export const listDepartments = () => Department.find();

export async function createDepartment(actor: UserDoc, input: { name?: string; headId?: string; parentId?: string }) {
  const { name, headId, parentId } = input;
  if (!name?.trim()) throw new HttpError(400, 'Department name is required');
  const dept = await Department.create({ name: name.trim(), headId: headId || null, parentId: parentId || null });
  await log(actor.id, `Created department "${dept.name}"`);
  return dept;
}

export async function updateDepartment(
  actor: UserDoc,
  id: string,
  input: { name?: string; headId?: string | null; parentId?: string | null; status?: 'Active' | 'Inactive' },
) {
  const dept = await Department.findById(id);
  if (!dept) throw new HttpError(404, 'Department not found');
  const { name, headId, parentId, status } = input;
  if (parentId && parentId === id) throw new HttpError(400, 'A department cannot be its own parent');
  if (name !== undefined) dept.name = name;
  if (headId !== undefined) dept.headId = headId || null;
  if (parentId !== undefined) dept.parentId = parentId || null;
  if (status !== undefined) dept.status = status;
  await dept.save();
  await log(actor.id, `Updated department "${dept.name}"`);
  return dept;
}

// ---------- Categories ----------
type CustomField = { key: string; label: string };

export const listCategories = () => Category.find();

export async function createCategory(actor: UserDoc, input: { name?: string; description?: string; customFields?: CustomField[] }) {
  const { name, description, customFields } = input;
  if (!name?.trim()) throw new HttpError(400, 'Category name is required');
  const cat = await Category.create({
    name: name.trim(),
    description: description || '',
    customFields: Array.isArray(customFields) ? customFields : [],
  });
  await log(actor.id, `Created category "${cat.name}"`);
  return cat;
}

export async function updateCategory(actor: UserDoc, id: string, input: { name?: string; description?: string; customFields?: CustomField[] }) {
  const cat = await Category.findById(id);
  if (!cat) throw new HttpError(404, 'Category not found');
  const { name, description, customFields } = input;
  if (name !== undefined) cat.name = name;
  if (description !== undefined) cat.description = description;
  if (customFields !== undefined) cat.set('customFields', customFields);
  await cat.save();
  await log(actor.id, `Updated category "${cat.name}"`);
  return cat;
}

// ---------- Employees ----------
export const listEmployees = () => User.find();

export async function updateEmployee(
  actor: UserDoc,
  id: string,
  input: { name?: string; role?: Role; departmentId?: string | null; status?: 'Active' | 'Inactive' },
) {
  const user = await User.findById(id);
  if (!user) throw new HttpError(404, 'Employee not found');
  const { name, role, departmentId, status } = input;
  if (role && !ROLES.includes(role)) throw new HttpError(400, 'Unknown role');
  if (String(user.id) === String(actor.id) && role && role !== 'Admin') {
    throw new HttpError(400, 'You cannot demote your own Admin account');
  }
  const before = user.role;
  if (name !== undefined) user.name = name;
  if (departmentId !== undefined) user.departmentId = departmentId || null;
  if (role !== undefined) user.role = role;
  if (status !== undefined) user.status = status;
  await user.save();
  if (role && role !== before) {
    await log(actor.id, `Changed role of ${user.name}: ${before} → ${user.role}`);
    await notify(user.id, 'Role Updated', `Your role is now ${user.role}.`);
  } else {
    await log(actor.id, `Updated employee ${user.name}`);
  }
  return user;
}
