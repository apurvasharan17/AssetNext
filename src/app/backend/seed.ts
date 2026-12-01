// Seeds the database with the same demo data the frontend mock uses.
// Usage: npm run seed   (reads .env.local; WIPES existing data first — dev only)
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { config } from './config';
import {
  User, Department, Category, Asset, Allocation, Booking, Maintenance, Notification, ActivityLog, Transfer, Counter, Audit,
} from './models';

const daysFromNow = (n: number) => new Date(Date.now() + n * 86400000);
const at = (d: Date, h: number, m = 0) => { const x = new Date(d); x.setHours(h, m, 0, 0); return x; };

async function seed() {
  await mongoose.connect(config.mongoUri);
  console.log('Connected. Wiping existing data…');
  await Promise.all([
    User.deleteMany({}), Department.deleteMany({}), Category.deleteMany({}), Asset.deleteMany({}),
    Allocation.deleteMany({}), Booking.deleteMany({}), Maintenance.deleteMany({}),
    Notification.deleteMany({}), ActivityLog.deleteMany({}), Transfer.deleteMany({}), Audit.deleteMany({}),
  ]);

  const hash = await bcrypt.hash('demo123', 10);
  const [admin, manager, head, raj, sara, dev] = await User.create([
    { name: 'Anita Rao', email: 'admin@assetflow.io', password: hash, role: 'Admin' },
    { name: 'Vikram Shah', email: 'manager@assetflow.io', password: hash, role: 'Asset Manager' },
    { name: 'Priya Nair', email: 'head@assetflow.io', password: hash, role: 'Department Head' },
    { name: 'Raj Malhotra', email: 'raj@assetflow.io', password: hash, role: 'Employee' },
    { name: 'Sara Thomas', email: 'sara@assetflow.io', password: hash, role: 'Employee' },
    { name: 'Dev Kulkarni', email: 'dev@assetflow.io', password: hash, role: 'Employee', status: 'Inactive' },
  ]);

  const [adminDept, eng, ops] = await Department.create([
    { name: 'Administration', headId: admin.id },
    { name: 'Engineering', headId: head.id },
    { name: 'Operations' },
  ]);
  const facilities = await Department.create({ name: 'Facilities', parentId: ops.id });

  await User.updateOne({ _id: admin.id }, { departmentId: adminDept.id });
  await User.updateMany({ _id: { $in: [manager.id, head.id, raj.id] } }, { departmentId: eng.id });
  await User.updateOne({ _id: sara.id }, { departmentId: ops.id });
  await User.updateOne({ _id: dev.id }, { departmentId: facilities.id });

  const [electronics, furniture, vehicles] = await Category.create([
    { name: 'Electronics', description: 'Laptops, monitors, peripherals', customFields: [{ key: 'warrantyMonths', label: 'Warranty (months)' }] },
    { name: 'Furniture', description: 'Desks, chairs, storage' },
    { name: 'Vehicles', description: 'Company cars and vans', customFields: [{ key: 'regNumber', label: 'Registration No.' }] },
  ]);

  const [latitude, macbook, roomB2, innova, projector, aeron] = await Asset.create([
    { tag: 'AF-0114', name: 'Dell Latitude 7440', categoryId: electronics.id, serial: 'DL7440-8823', acquisitionDate: '2024-11-02', cost: 92000, condition: 'Good', location: 'HQ — Floor 2', status: 'Allocated', customValues: { warrantyMonths: '36' } },
    { tag: 'AF-0101', name: 'MacBook Air M3', categoryId: electronics.id, serial: 'MBA-M3-4411', acquisitionDate: '2025-01-15', cost: 114000, condition: 'Excellent', location: 'HQ — Floor 2', status: 'Available', customValues: { warrantyMonths: '12' } },
    { tag: 'AF-0102', name: 'Conference Room B2', categoryId: furniture.id, acquisitionDate: '2023-06-01', condition: 'Good', location: 'HQ — Floor 1', status: 'Available', shared: true },
    { tag: 'AF-0103', name: 'Toyota Innova (Pool)', categoryId: vehicles.id, serial: 'TY-IN-2211', acquisitionDate: '2024-03-20', cost: 2100000, condition: 'Good', location: 'HQ — Basement', status: 'Available', shared: true, customValues: { regNumber: 'KA-01-MX-4432' } },
    { tag: 'AF-0104', name: 'Epson Projector EB-X51', categoryId: electronics.id, serial: 'EP-X51-9020', acquisitionDate: '2024-08-11', cost: 38000, condition: 'Fair', location: 'HQ — Floor 1', status: 'Under Maintenance', shared: true, customValues: { warrantyMonths: '24' } },
    { tag: 'AF-0105', name: 'Herman Miller Aeron', categoryId: furniture.id, serial: 'HM-AE-7781', acquisitionDate: '2024-05-09', cost: 78000, condition: 'Excellent', location: 'HQ — Floor 2', status: 'Allocated' },
  ]);
  await Asset.create([
    { tag: 'AF-0106', name: 'Canon EOS R50 Kit', categoryId: electronics.id, serial: 'CN-R50-3310', acquisitionDate: '2025-02-27', cost: 64000, condition: 'Good', location: 'Media Room', status: 'Reserved', shared: true, customValues: { warrantyMonths: '12' } },
    { tag: 'AF-0107', name: 'Lenovo ThinkPad E14', categoryId: electronics.id, serial: 'LN-E14-1189', acquisitionDate: '2022-04-18', cost: 58000, condition: 'Poor', location: 'Storage', status: 'Retired', customValues: { warrantyMonths: '12' } },
  ]);

  await Allocation.create([
    // Priya holds AF-0114, three days overdue — feeds the dashboard's red table.
    { assetId: latitude.id, holderId: head.id, allocatedById: manager.id, allocatedAt: daysFromNow(-60), expectedReturn: daysFromNow(-3) },
    { assetId: aeron.id, holderId: raj.id, allocatedById: manager.id, allocatedAt: daysFromNow(-40), expectedReturn: daysFromNow(12) },
  ]);

  await Booking.create([
    { assetId: roomB2.id, userId: raj.id, start: at(new Date(), 9), end: at(new Date(), 10), purpose: 'Sprint planning' },
    { assetId: roomB2.id, userId: sara.id, start: at(daysFromNow(1), 14), end: at(daysFromNow(1), 15, 30), purpose: 'Client demo' },
    { assetId: innova.id, userId: sara.id, start: at(daysFromNow(2), 8), end: at(daysFromNow(2), 18), purpose: 'Vendor site visit' },
  ]);

  await Maintenance.create([
    { assetId: projector.id, raisedById: raj.id, issue: 'Lamp flickers after 10 minutes of use', priority: 'High', status: 'In Progress', technician: 'CityTech Services', decidedAt: daysFromNow(-3) },
    { assetId: macbook.id, raisedById: sara.id, issue: 'Two keys sticking on keyboard', priority: 'Low', status: 'Pending' },
  ]);

  await Notification.create([
    { userId: head.id, type: 'Overdue Return', message: 'Dell Latitude 7440 (AF-0114) is past its expected return date.' },
    { userId: manager.id, type: 'Maintenance Request', message: 'New maintenance request pending approval: MacBook Air M3.' },
    { userId: raj.id, type: 'Booking Confirmed', message: 'Conference Room B2 booked today 9:00–10:00.', read: true },
  ]);

  await ActivityLog.create([
    { actorId: manager.id, action: 'Registered asset AF-0114 (Dell Latitude 7440)', at: daysFromNow(-280) },
    { actorId: manager.id, action: 'Allocated AF-0114 to Priya Nair', at: daysFromNow(-60) },
    { actorId: raj.id, action: 'Booked Conference Room B2 (9:00–10:00)', at: daysFromNow(-1) },
    { actorId: manager.id, action: 'Approved maintenance for Epson Projector EB-X51', at: daysFromNow(-3) },
  ]);

  // Seed tags run up to AF-0114, so the next registered asset gets AF-0115.
  await Counter.findOneAndUpdate({ _id: 'assetTag' }, { $set: { seq: 114 } }, { upsert: true });

  console.log('✔ Seeded. Demo accounts use password: demo123');
  await mongoose.disconnect();
}

seed().catch((e) => { console.error(e); process.exit(1); });
