import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { ServiceCategory } from '../models/ServiceCategory.js';
import { Provider } from '../models/Provider.js';
import { Service } from '../models/Service.js';
import { Availability } from '../models/Availability.js';
import { Booking } from '../models/Booking.js';
import { BookingStatusHistory } from '../models/BookingStatusHistory.js';
import { Wallet } from '../models/Wallet.js';
import { WalletTransaction } from '../models/WalletTransaction.js';
import { Notification } from '../models/Notification.js';
import { Review } from '../models/Review.js';
import { Counter } from '../models/Counter.js';
import { PolicyFaq } from '../models/PolicyFaq.js';

export const seedCatalogOnlyIfEmpty = async () => {
  const existingCategories = await ServiceCategory.countDocuments();
  if (existingCategories === 0) {
    await ServiceCategory.insertMany([
      {
        name: 'AC & Electrical',
        slug: 'ac-electrical',
        description: 'Split AC servicing, gas refilling, UPS installation, and home wiring repair.',
        icon: 'Zap',
        group: 'Home Services',
        basePriceMin: 1200,
        basePriceMax: 6500,
      },
      {
        name: 'Home Health & Nursing',
        slug: 'home-health-nursing',
        description: 'PMDC-verified doctor home visits, IV/drip nursing, vitals check, and physiotherapy.',
        icon: 'HeartPulse',
        group: 'Health & Care',
        basePriceMin: 2000,
        basePriceMax: 8000,
      },
      {
        name: 'Plumbing & Water',
        slug: 'plumbing-water',
        description: 'Motor pump repair, underground tank cleaning, geyser installation, and leak fixes.',
        icon: 'Droplets',
        group: 'Home Services',
        basePriceMin: 900,
        basePriceMax: 4500,
      },
      {
        name: 'Deep Cleaning',
        slug: 'deep-cleaning',
        description: 'Sofa & carpet steam sanitization, kitchen degreasing, and full apartment deep clean.',
        icon: 'Sparkles',
        group: 'Home Services',
        basePriceMin: 2500,
        basePriceMax: 12000,
      },
      {
        name: 'Home Tutoring',
        slug: 'home-tutoring',
        description: 'O/A Levels, Matric, and FSc math, science, and Urdu/English certified tutors.',
        icon: 'BookOpen',
        group: 'Tutoring & Bills',
        basePriceMin: 1500,
        basePriceMax: 4000,
      },
    ]);
  }

  const existingFaqs = await PolicyFaq.countDocuments();
  if (existingFaqs === 0) {
    await PolicyFaq.insertMany([
      {
        title: 'Verified Provider Guarantee',
        category: 'Verification',
        question: 'How does Sahulat verify home service & health providers?',
        answer: 'Every provider submits CNIC and professional licenses/certificates via secure document upload. Only providers approved by Sahulat Admin receive the Verified badge and can accept customer bookings.',
        audience: 'all',
        order: 1,
      },
      {
        title: 'Booking Cancellation Policy',
        category: 'Booking',
        question: 'When can I cancel a booking without penalties?',
        answer: 'Customers can cancel any booking in Requested or Accepted status before work begins (In Progress). Prepaid wallet amounts are automatically refunded to your Sahulat Wallet.',
        audience: 'customer',
        order: 2,
      },
      {
        title: 'Idempotent Wallet Payments',
        category: 'Payments',
        question: 'What happens if my network drops while paying from Sahulat Wallet?',
        answer: 'All Sahulat Wallet payments use unique idempotency keys on the backend. Retrying a payment request will never double-charge your balance and returns your original receipt.',
        audience: 'customer',
        order: 3,
      },
      {
        title: 'Immutable Status Audit Trail',
        category: 'Safety',
        question: 'Can booking status history be modified after a visit?',
        answer: 'No. Every status transition (Requested -> Accepted -> On the way -> In Progress -> Completed) is recorded with a server timestamp and actor role in an immutable MongoDB history collection.',
        audience: 'all',
        order: 4,
      },
    ]);
  }
};

export const seedDatabaseIfEmpty = async ({ force = false } = {}) => {
  const existingUsers = await User.countDocuments();
  if (existingUsers > 0 && !force) {
    return { seeded: false, reason: 'Database already populated' };
  }

  if (force) {
    await Promise.all([
      User.deleteMany({}),
      ServiceCategory.deleteMany({}),
      Provider.deleteMany({}),
      Service.deleteMany({}),
      Availability.deleteMany({}),
      Booking.deleteMany({}),
      BookingStatusHistory.collection.deleteMany({}),
      Wallet.deleteMany({}),
      WalletTransaction.deleteMany({}),
      Notification.deleteMany({}),
      Review.deleteMany({}),
      Counter.deleteMany({}),
      PolicyFaq.deleteMany({}),
    ]);
  }

  const demoPassword = process.env.SEED_DEMO_PASSWORD || 'Sahulat@2026';
  const passwordHash = await bcrypt.hash(demoPassword, 10);

  // 1. Seed Users (Customers, Providers, Admin)
  const users = await User.insertMany([
    {
      name: 'Ayesha Siddiqui',
      email: 'customer@sahulat.pk',
      passwordHash,
      phone: '+92 300 2418890',
      role: 'customer',
      area: 'DHA Phase 5',
      city: 'Karachi',
      address: 'House 42-B, Street 9, DHA Phase 5, Karachi',
      preferredLanguage: 'en',
    },
    {
      name: 'Bilal Mahmood',
      email: 'bilal.customer@sahulat.pk',
      passwordHash,
      phone: '+92 321 8841205',
      role: 'customer',
      area: 'Clifton Block 4',
      city: 'Karachi',
      address: 'Apt 504, Marine View Residency, Clifton Block 4',
      preferredLanguage: 'ur',
    },
    {
      name: 'Tariq Electric & AC Works',
      email: 'provider@sahulat.pk',
      passwordHash,
      phone: '+92 333 3910442',
      role: 'provider',
      area: 'DHA Phase 5',
      city: 'Karachi',
      address: 'Shop 7, Zamzama Commercial Lane 3, DHA Phase 5',
      preferredLanguage: 'en',
    },
    {
      name: 'Dr. Sana Farooq (Home Care)',
      email: 'sana.health@sahulat.pk',
      passwordHash,
      phone: '+92 345 7721908',
      role: 'provider',
      area: 'Gulshan-e-Iqbal',
      city: 'Karachi',
      address: 'Clinic Suite 12, Block 13-D, Gulshan-e-Iqbal',
      preferredLanguage: 'en',
    },
    {
      name: 'Hamza Plumbing & Solar',
      email: 'hamza.plumbing@sahulat.pk',
      passwordHash,
      phone: '+92 312 9084412',
      role: 'provider',
      area: 'PECHS Block 6',
      city: 'Karachi',
      address: 'Office 3, Shahrah-e-Faisal Service Road, PECHS',
      preferredLanguage: 'ur',
    },
    {
      name: 'Zainab Home Tutoring',
      email: 'zainab.tutor@sahulat.pk',
      passwordHash,
      phone: '+92 301 5532190',
      role: 'provider',
      area: 'Model Town',
      city: 'Lahore',
      address: 'C-Block Market, Model Town, Lahore',
      preferredLanguage: 'en',
    },
    {
      name: 'Zainab Raza (Admin)',
      email: 'admin@sahulat.pk',
      passwordHash,
      phone: '+92 300 1100223',
      role: 'admin',
      area: 'Clifton Block 2',
      city: 'Karachi',
      address: 'Sahulat Operations Hub, Clifton Block 2, Karachi',
      preferredLanguage: 'en',
    },
  ]);

  const [ayesha, bilal, tariqUser, sanaUser, hamzaUser, zainabTutorUser, adminUser] = users;

  // 2. Seed Wallets
  const wallets = await Wallet.insertMany([
    { userId: ayesha._id, balance: 18500, currency: 'PKR' },
    { userId: bilal._id, balance: 12000, currency: 'PKR' },
    { userId: tariqUser._id, balance: 14200, currency: 'PKR' },
    { userId: sanaUser._id, balance: 9500, currency: 'PKR' },
    { userId: hamzaUser._id, balance: 2500, currency: 'PKR' },
    { userId: zainabTutorUser._id, balance: 0, currency: 'PKR' },
    { userId: adminUser._id, balance: 0, currency: 'PKR' },
  ]);

  // 3. Seed Service Categories
  const categories = await ServiceCategory.insertMany([
    {
      name: 'AC & Electrical',
      slug: 'ac-electrical',
      description: 'Split AC servicing, gas refilling, UPS installation, and home wiring repair.',
      icon: 'Zap',
      group: 'Home Services',
      basePriceMin: 1200,
      basePriceMax: 6500,
    },
    {
      name: 'Home Health & Nursing',
      slug: 'home-health-nursing',
      description: 'PMDC-verified doctor home visits, IV/drip nursing, vitals check, and physiotherapy.',
      icon: 'HeartPulse',
      group: 'Health & Care',
      basePriceMin: 2000,
      basePriceMax: 8000,
    },
    {
      name: 'Plumbing & Water',
      slug: 'plumbing-water',
      description: 'Motor pump repair, underground tank cleaning, geyser installation, and leak fixes.',
      icon: 'Droplets',
      group: 'Home Services',
      basePriceMin: 900,
      basePriceMax: 4500,
    },
    {
      name: 'Deep Cleaning',
      slug: 'deep-cleaning',
      description: 'Sofa & carpet steam sanitization, kitchen degreasing, and full apartment deep clean.',
      icon: 'Sparkles',
      group: 'Home Services',
      basePriceMin: 2500,
      basePriceMax: 12000,
    },
    {
      name: 'Home Tutoring',
      slug: 'home-tutoring',
      description: 'O/A Levels, Matric, and FSc math, science, and Urdu/English certified tutors.',
      icon: 'BookOpen',
      group: 'Tutoring & Bills',
      basePriceMin: 1500,
      basePriceMax: 4000,
    },
  ]);

  const [catAc, catHealth, catPlumbing, catClean, catTutor] = categories;

  // 4. Seed Providers (2 Verified, 1 Pending verification for Admin review, 1 Rejected/Resubmitting)
  const providers = await Provider.insertMany([
    {
      userId: tariqUser._id,
      businessName: 'Tariq Electric & AC Masters',
      bio: '10+ years serving Karachi households with certified split/inverter AC maintenance, UPS backup diagnostics, and safe breaker upgrades.',
      categories: [catAc._id, catClean._id],
      areas: ['DHA Phase 5', 'DHA Phase 6', 'Clifton Block 4', 'PECHS Block 6'],
      city: 'Karachi',
      cnicNumber: '42301-8842109-3',
      experienceYears: 11,
      verificationStatus: 'verified',
      verificationNotes: 'CNIC and technical diploma verified by Sahulat Trust & Safety.',
      verifiedAt: new Date('2026-10-12T10:00:00Z'),
      verifiedBy: adminUser._id,
      documents: [
        {
          docType: 'cnic_front',
          url: 'https://res.cloudinary.com/demo/image/upload/v1312461204/sample.jpg',
          publicId: 'sahulat_seed_cnic_tariq',
          originalName: 'tariq-cnic-verified.jpg',
          mimeType: 'image/jpeg',
          size: 142000,
          storageMode: 'cloudinary',
        },
        {
          docType: 'certificate',
          url: 'https://res.cloudinary.com/demo/image/upload/v1312461204/sample.jpg',
          publicId: 'sahulat_seed_cert_tariq',
          originalName: 'hvac-diploma.jpg',
          mimeType: 'image/jpeg',
          size: 198000,
          storageMode: 'cloudinary',
        },
      ],
      isAvailable: true,
      ratingAverage: 4.8,
      ratingCount: 2,
      totalCompletedJobs: 18,
      earningsTotal: 42500,
    },
    {
      userId: sanaUser._id,
      businessName: 'Dr. Sana Home Health Care',
      bio: 'PMDC registered general physician and senior home nursing team offering compassionate elderly care, post-op dressing, and blood sampling at home.',
      categories: [catHealth._id],
      areas: ['Gulshan-e-Iqbal', 'PECHS Block 6', 'DHA Phase 5', 'Clifton Block 4'],
      city: 'Karachi',
      cnicNumber: '42101-5521904-2',
      experienceYears: 8,
      verificationStatus: 'verified',
      verificationNotes: 'PMDC registration and CNIC verified.',
      verifiedAt: new Date('2026-10-20T09:30:00Z'),
      verifiedBy: adminUser._id,
      documents: [
        {
          docType: 'license',
          url: 'https://res.cloudinary.com/demo/image/upload/v1312461204/sample.jpg',
          publicId: 'sahulat_seed_pmdc_sana',
          originalName: 'pmdc-license.jpg',
          mimeType: 'image/jpeg',
          size: 165000,
          storageMode: 'cloudinary',
        },
      ],
      isAvailable: true,
      ratingAverage: 5.0,
      ratingCount: 1,
      totalCompletedJobs: 11,
      earningsTotal: 38000,
    },
    {
      userId: hamzaUser._id,
      businessName: 'Hamza Plumbing & Geyser Solutions',
      bio: 'Fast emergency leak detection, water pump installation, and winter geyser servicing across PECHS and Gulshan.',
      categories: [catPlumbing._id],
      areas: ['PECHS Block 6', 'Gulshan-e-Iqbal', 'Bahria Town'],
      city: 'Karachi',
      cnicNumber: '42201-7710394-5',
      experienceYears: 6,
      verificationStatus: 'pending',
      verificationNotes: 'Documents submitted, awaiting admin verification.',
      documents: [
        {
          docType: 'cnic_front',
          url: 'https://res.cloudinary.com/demo/image/upload/v1312461204/sample.jpg',
          publicId: 'sahulat_seed_cnic_hamza',
          originalName: 'hamza-cnic-front.jpg',
          mimeType: 'image/jpeg',
          size: 128000,
          storageMode: 'cloudinary',
        },
      ],
      isAvailable: true,
      ratingAverage: 0,
      ratingCount: 0,
      totalCompletedJobs: 0,
      earningsTotal: 0,
    },
    {
      userId: zainabTutorUser._id,
      businessName: 'Zainab O/A-Level Academy',
      bio: 'M.Phil Mathematics & Physics specialist offering structured 1-on-1 home tutoring sessions in Model Town & DHA Lahore.',
      categories: [catTutor._id],
      areas: ['Model Town', 'Bahria Town', 'F-7 Markaz'],
      city: 'Lahore',
      cnicNumber: '35202-4418902-6',
      experienceYears: 5,
      verificationStatus: 'rejected',
      verificationNotes: 'Uploaded degree scan was blurry. Please re-upload a clearer PDF or photo.',
      documents: [],
      isAvailable: false,
      ratingAverage: 0,
      ratingCount: 0,
      totalCompletedJobs: 0,
      earningsTotal: 0,
    },
  ]);

  const [tariqProv, sanaProv] = providers;

  // 5. Seed Services
  const services = await Service.insertMany([
    {
      providerId: tariqProv._id,
      categoryId: catAc._id,
      title: 'Split AC Master Service & Pressure Wash',
      description: 'Complete indoor/outdoor coil jet wash, drain line flush, amp check, and cooling audit.',
      price: 2500,
      durationMinutes: 90,
      areaTags: ['DHA Phase 5', 'DHA Phase 6', 'Clifton Block 4', 'PECHS Block 6'],
    },
    {
      providerId: tariqProv._id,
      categoryId: catAc._id,
      title: 'UPS & Inverter Wiring Diagnostics',
      description: 'Load balancing, battery terminal inspection, and circuit breaker replacement.',
      price: 1800,
      durationMinutes: 60,
      areaTags: ['DHA Phase 5', 'Clifton Block 4', 'PECHS Block 6'],
    },
    {
      providerId: tariqProv._id,
      categoryId: catClean._id,
      title: '3-Seater Sofa & Carpet Steam Sanitization',
      description: 'Deep extraction vacuuming and anti-bacterial fabric wash.',
      price: 3500,
      durationMinutes: 120,
      areaTags: ['DHA Phase 5', 'Clifton Block 4'],
    },
    {
      providerId: sanaProv._id,
      categoryId: catHealth._id,
      title: 'Home Doctor Consultation & Vitals Check',
      description: '45-minute physician home visit including BP, glucose, ECG screening, and prescription.',
      price: 3500,
      durationMinutes: 45,
      areaTags: ['Gulshan-e-Iqbal', 'PECHS Block 6', 'DHA Phase 5', 'Clifton Block 4'],
    },
    {
      providerId: sanaProv._id,
      categoryId: catHealth._id,
      title: 'Certified Home Nursing & Post-Op Care',
      description: 'IV drip administration, wound dressing, and elderly medication management.',
      price: 2200,
      durationMinutes: 60,
      areaTags: ['Gulshan-e-Iqbal', 'PECHS Block 6', 'DHA Phase 5'],
    },
  ]);

  const [svcAc, svcUps, , svcDoc, svcNurse] = services;

  // 6. Seed Availability slots for next 3 days
  const today = new Date();
  const formatDate = (offset) => {
    const d = new Date(today);
    d.setDate(d.getDate() + offset);
    return d.toISOString().slice(0, 10);
  };

  await Availability.insertMany([
    {
      providerId: tariqProv._id,
      date: formatDate(1),
      timeSlots: [
        { startTime: '10:00', endTime: '11:30', isBlocked: false },
        { startTime: '14:00', endTime: '15:30', isBlocked: false },
        { startTime: '16:30', endTime: '18:00', isBlocked: false },
      ],
    },
    {
      providerId: sanaProv._id,
      date: formatDate(1),
      timeSlots: [
        { startTime: '09:30', endTime: '10:30', isBlocked: false },
        { startTime: '12:00', endTime: '13:00', isBlocked: false },
        { startTime: '17:00', endTime: '18:00', isBlocked: false },
      ],
    },
  ]);

  // 7. Seed Bookings + Immutable Status History + Payments + Reviews
  const b1 = await Booking.create({
    trackingNumber: 'SH-2026-0001',
    customerId: ayesha._id,
    providerId: tariqProv._id,
    serviceId: svcAc._id,
    categoryId: catAc._id,
    status: 'Completed',
    scheduledDate: formatDate(-3),
    scheduledTime: '11:00',
    area: 'DHA Phase 5',
    city: 'Karachi',
    address: 'House 42-B, Street 9, DHA Phase 5, Karachi',
    notes: 'Master bedroom 1.5 ton inverter AC making slight rattle.',
    amount: 2500,
    paymentStatus: 'Paid',
    paidAt: new Date(Date.now() - 2 * 86400000),
    hasReview: true,
  });

  const b2 = await Booking.create({
    trackingNumber: 'SH-2026-0002',
    customerId: ayesha._id,
    providerId: sanaProv._id,
    serviceId: svcDoc._id,
    categoryId: catHealth._id,
    status: 'On the way',
    scheduledDate: formatDate(0),
    scheduledTime: '15:00',
    area: 'DHA Phase 5',
    city: 'Karachi',
    address: 'House 42-B, Street 9, DHA Phase 5, Karachi',
    notes: 'Senior citizen routine vitals and seasonal flu checkup.',
    amount: 3500,
    paymentStatus: 'Paid',
    paidAt: new Date(Date.now() - 3600000),
    hasReview: false,
  });

  const b3 = await Booking.create({
    trackingNumber: 'SH-2026-0003',
    customerId: bilal._id,
    providerId: tariqProv._id,
    serviceId: svcUps._id,
    categoryId: catAc._id,
    status: 'Requested',
    scheduledDate: formatDate(2),
    scheduledTime: '14:00',
    area: 'Clifton Block 4',
    city: 'Karachi',
    address: 'Apt 504, Marine View Residency, Clifton Block 4',
    notes: 'UPS changeover delay when K-Electric trips.',
    amount: 1800,
    paymentStatus: 'Unpaid',
    hasReview: false,
  });

  const b4 = await Booking.create({
    trackingNumber: 'SH-2026-0004',
    customerId: bilal._id,
    providerId: sanaProv._id,
    serviceId: svcNurse._id,
    categoryId: catHealth._id,
    status: 'Completed',
    scheduledDate: formatDate(-5),
    scheduledTime: '10:00',
    area: 'Gulshan-e-Iqbal',
    city: 'Karachi',
    address: 'Flat 2B, Al-Noor Apartments, Gulshan-e-Iqbal',
    notes: 'Post-surgery dressing change.',
    amount: 2200,
    paymentStatus: 'Paid',
    paidAt: new Date(Date.now() - 4 * 86400000),
    hasReview: true,
  });

  const b5 = await Booking.create({
    trackingNumber: 'SH-2026-0005',
    customerId: ayesha._id,
    providerId: tariqProv._id,
    serviceId: svcUps._id,
    categoryId: catAc._id,
    status: 'Cancelled',
    scheduledDate: formatDate(-7),
    scheduledTime: '16:00',
    area: 'PECHS Block 6',
    city: 'Karachi',
    address: 'House 19, PECHS Block 6',
    notes: 'Schedule changed.',
    amount: 1800,
    paymentStatus: 'Unpaid',
    cancellationReason: 'Rescheduled to next week by customer.',
    cancelledBy: ayesha._id,
  });

  await Counter.insertMany([
    { _id: 'booking_2026', seq: 5 },
    { _id: 'receipt_2026', seq: 3 },
  ]);

  const baseT = Date.now() - 3 * 86400000;
  await BookingStatusHistory.insertMany([
    { bookingId: b1._id, status: 'Requested', changedBy: ayesha._id, changedByRole: 'customer', note: 'Booking created by customer', timestamp: new Date(baseT) },
    { bookingId: b1._id, status: 'Accepted', changedBy: tariqUser._id, changedByRole: 'provider', note: 'Technician assigned for morning slot', timestamp: new Date(baseT + 600000) },
    { bookingId: b1._id, status: 'On the way', changedBy: tariqUser._id, changedByRole: 'provider', note: 'Dispatched from Zamzama hub', timestamp: new Date(baseT + 3600000) },
    { bookingId: b1._id, status: 'In Progress', changedBy: tariqUser._id, changedByRole: 'provider', note: 'AC pressure washing started', timestamp: new Date(baseT + 5400000) },
    { bookingId: b1._id, status: 'Completed', changedBy: tariqUser._id, changedByRole: 'provider', note: 'Cooling tested at 16°C and signed off', timestamp: new Date(baseT + 9000000) },

    { bookingId: b2._id, status: 'Requested', changedBy: ayesha._id, changedByRole: 'customer', note: 'Home doctor visit requested', timestamp: new Date(Date.now() - 7200000) },
    { bookingId: b2._id, status: 'Accepted', changedBy: sanaUser._id, changedByRole: 'provider', note: 'Dr. Sana confirmed 15:00 home visit', timestamp: new Date(Date.now() - 5400000) },
    { bookingId: b2._id, status: 'On the way', changedBy: sanaUser._id, changedByRole: 'provider', note: 'En route to DHA Phase 5', timestamp: new Date(Date.now() - 1200000) },

    { bookingId: b3._id, status: 'Requested', changedBy: bilal._id, changedByRole: 'customer', note: 'Booking submitted', timestamp: new Date(Date.now() - 1800000) },

    { bookingId: b4._id, status: 'Requested', changedBy: bilal._id, changedByRole: 'customer', note: 'Nursing visit requested', timestamp: new Date(Date.now() - 5 * 86400000) },
    { bookingId: b4._id, status: 'Accepted', changedBy: sanaUser._id, changedByRole: 'provider', note: 'Visit confirmed', timestamp: new Date(Date.now() - 5 * 86400000 + 900000) },
    { bookingId: b4._id, status: 'Completed', changedBy: sanaUser._id, changedByRole: 'provider', note: 'Dressing completed cleanly', timestamp: new Date(Date.now() - 4 * 86400000) },

    { bookingId: b5._id, status: 'Requested', changedBy: ayesha._id, changedByRole: 'customer', note: 'Booking submitted', timestamp: new Date(Date.now() - 7 * 86400000) },
    { bookingId: b5._id, status: 'Cancelled', changedBy: ayesha._id, changedByRole: 'customer', note: 'Rescheduled to next week by customer.', timestamp: new Date(Date.now() - 7 * 86400000 + 1800000) },
  ]);

  // 8. Seed Wallet Transactions
  await WalletTransaction.insertMany([
    {
      walletId: wallets[0]._id,
      userId: ayesha._id,
      bookingId: b1._id,
      type: 'debit',
      amount: 2500,
      balanceAfter: 22000,
      idempotencyKey: 'seed-pay-sh-2026-0001',
      receiptNumber: 'RCP-2026-0001',
      description: 'Payment for Split AC Master Service (SH-2026-0001)',
      status: 'completed',
    },
    {
      walletId: wallets[0]._id,
      userId: ayesha._id,
      bookingId: b2._id,
      type: 'debit',
      amount: 3500,
      balanceAfter: 18500,
      idempotencyKey: 'seed-pay-sh-2026-0002',
      receiptNumber: 'RCP-2026-0002',
      description: 'Payment for Home Doctor Consultation (SH-2026-0002)',
      status: 'completed',
    },
    {
      walletId: wallets[1]._id,
      userId: bilal._id,
      bookingId: b4._id,
      type: 'debit',
      amount: 2200,
      balanceAfter: 12000,
      idempotencyKey: 'seed-pay-sh-2026-0004',
      receiptNumber: 'RCP-2026-0003',
      description: 'Payment for Certified Home Nursing (SH-2026-0004)',
      status: 'completed',
    },
  ]);

  // 9. Seed Reviews
  await Review.insertMany([
    {
      bookingId: b1._id,
      customerId: ayesha._id,
      providerId: tariqProv._id,
      rating: 5,
      comment: 'Punctual arrival in DHA Phase 5 and thorough pressure wash without any mess.',
    },
    {
      bookingId: b4._id,
      customerId: bilal._id,
      providerId: sanaProv._id,
      rating: 5,
      comment: 'Very gentle and professional nursing care for my father.',
    },
  ]);

  // 10. Seed Notifications
  await Notification.insertMany([
    {
      userId: ayesha._id,
      title: 'Provider On the way',
      message: 'Dr. Sana Home Health Care is on the way for SH-2026-0002.',
      type: 'booking',
      relatedBookingId: b2._id,
      trackingNumber: 'SH-2026-0002',
      isRead: false,
    },
    {
      userId: tariqUser._id,
      title: 'New Booking Request',
      message: 'Bilal Mahmood requested UPS & Inverter Wiring Diagnostics (SH-2026-0003).',
      type: 'booking',
      relatedBookingId: b3._id,
      trackingNumber: 'SH-2026-0003',
      isRead: false,
    },
    {
      userId: adminUser._id,
      title: 'Provider Verification Pending',
      message: 'Hamza Plumbing & Geyser Solutions submitted CNIC documents for review.',
      type: 'verification',
      isRead: false,
    },
  ]);

  // 11. Seed Policies & FAQ
  await PolicyFaq.insertMany([
    {
      title: 'Verified Provider Guarantee',
      category: 'Verification',
      question: 'How does Sahulat verify home service & health providers?',
      answer: 'Every provider submits CNIC and professional licenses/certificates via secure document upload. Only providers approved by Sahulat Admin receive the Verified badge and can accept customer bookings.',
      audience: 'all',
      order: 1,
    },
    {
      title: 'Booking Cancellation Policy',
      category: 'Booking',
      question: 'When can I cancel a booking without penalties?',
      answer: 'Customers can cancel any booking in Requested or Accepted status before work begins (In Progress). Prepaid wallet amounts are automatically refunded to your Sahulat Wallet.',
      audience: 'customer',
      order: 2,
    },
    {
      title: 'Idempotent Wallet Payments',
      category: 'Payments',
      question: 'What happens if my network drops while paying from Sahulat Wallet?',
      answer: 'All Sahulat Wallet payments use unique idempotency keys on the backend. Retrying a payment request will never double-charge your balance and returns your original receipt.',
      audience: 'customer',
      order: 3,
    },
    {
      title: 'Immutable Status Audit Trail',
      category: 'Safety',
      question: 'Can booking status history be modified after a visit?',
      answer: 'No. Every status transition (Requested → Accepted → On the way → In Progress → Completed) is recorded with a server timestamp and actor role in an immutable MongoDB history collection.',
      audience: 'all',
      order: 4,
    },
  ]);

  return { seeded: true, usersCount: users.length };
};
