// Demo data for the onboarding video. Entirely fictional families; dates are
// generated relative to the moment of recording so the portal always looks
// current. Shapes match what seeds_backend returns for each endpoint.
//
// Nothing here is real data, and the video shows a "Demo data" badge.

const DAY = 864e5;

function at(now, dayOffset, hour, minute = 0) {
  // UK time is close enough to UTC for a demo; winter recordings are exact.
  const d = new Date(now.getTime() + dayOffset * DAY);
  d.setUTCHours(hour, minute, 0, 0);
  return d;
}

// The Monday of the current week, as a day offset from today.
function mondayOffset(now) {
  const dow = now.getUTCDay(); // 0 = Sunday
  return dow === 0 ? -6 : 1 - dow;
}

const TUTORS = ['Suleiman', 'Azeem Omar-Mufti', 'Abdul-Moez'];

// student, parent, email, subject, level, fee, tutor, weekday (0 = Mon), hour
const ROSTER = [
  ['Ibrahim Khan', 'Sara Khan', 'sara.khan@example.com', 'Mathematics', 'GCSE', 4000, 'Suleiman', 1, 16],
  ['Amina Hussain', 'Bilal Hussain', 'bilal.h@example.com', 'Mathematics', 'A-Level', 4500, 'Suleiman', 2, 17],
  ['Yusuf Ahmed', 'Fatima Ahmed', 'fatima.ahmed@example.com', 'Physics', 'GCSE', 4000, 'Suleiman', 3, 16],
  ['Zara Patel', 'Ravi Patel', 'ravi.patel@example.com', 'Mathematics', 'GCSE', 4000, 'Suleiman', 0, 18],
  ['Maryam Ali', 'Hassan Ali', 'hassan.ali@example.com', 'History', 'GCSE', 4000, 'Azeem Omar-Mufti', 1, 18],
  ['Omar Siddiqui', 'Noor Siddiqui', 'noor.s@example.com', 'Chemistry', 'A-Level', 4500, 'Azeem Omar-Mufti', 3, 18],
  ['Hana Begum', 'Ruksana Begum', 'ruksana.b@example.com', 'Arabic', 'GCSE', 4000, 'Abdul-Moez', 2, 16],
];

function buildDemo(now = new Date()) {
  const mon = mondayOffset(now);
  const students = ROSTER.map((r, i) => ({
    id: `stu-${i + 1}`, student_name: r[0], parent_name: r[1], parent_email: r[2],
    subject: r[3], level: r[4], fee: r[5], tutor: r[6], weekday: r[7], hour: r[8],
  }));

  const bookings = [];
  let n = 0;
  for (const s of students) {
    // Six weeks back, three weeks ahead, same weekday and time.
    for (let w = -6; w <= 3; w++) {
      const start = at(now, mon + w * 7 + s.weekday, s.hour);
      const end = new Date(start.getTime() + 55 * 60000);
      const past = end.getTime() < now.getTime();
      const weeksAgo = -w;
      let delivery = null; let payment = 'unbilled'; let paidOut = null; let status = 'confirmed';
      if (past) {
        delivery = 'delivered'; status = 'completed';
        if (weeksAgo >= 2) { payment = 'paid'; if (weeksAgo >= 3) paidOut = at(now, mon + (w + 1) * 7 + 6, 9).toISOString(); }
        else if (weeksAgo === 1) payment = 'invoiced';
      }
      bookings.push({ s, start, end, delivery, payment, paidOut, status, id: `bk-${++n}` });
    }
  }
  const find = (name, pred) => bookings.filter((b) => b.s.student_name === name).filter(pred);
  // A few realistic wrinkles for the screens to show:
  // Zara's card was declined for the last two billed weeks.
  for (const b of find('Zara Patel', (b) => b.payment === 'paid' && b.start > at(now, mon - 21, 0))) { b.payment = 'failed'; b.paidOut = null; }
  // Yusuf's most recent lesson finished but has no outcome recorded yet.
  const yusufLast = find('Yusuf Ahmed', (b) => b.end < now).pop();
  if (yusufLast) { yusufLast.delivery = null; yusufLast.status = 'confirmed'; yusufLast.payment = 'unbilled'; }
  // Amina no-showed three weeks ago (still billable, per the policy).
  const aminaNs = find('Amina Hussain', (b) => b.end < now).at(-3);
  if (aminaNs) aminaNs.delivery = 'no_show';
  // Maryam's family cancelled a lesson with plenty of notice.
  const maryamCx = find('Maryam Ali', (b) => b.end > now)[1];
  if (maryamCx) { maryamCx.status = 'cancelled'; maryamCx.delivery = 'waived'; }

  // Ibrahim started with a free consultation and a free trial.
  const ibrahim = students[0];
  bookings.push({ s: ibrahim, id: 'bk-consult', start: at(now, mon - 52, 17), end: at(now, mon - 52, 17, 15), delivery: 'delivered', payment: 'free', status: 'completed', lessonType: 'consultation', fee: 0 });
  bookings.push({ s: ibrahim, id: 'bk-trial', start: at(now, mon - 49, 16), end: at(now, mon - 49, 16, 30), delivery: 'delivered', payment: 'free', status: 'completed', lessonType: 'trial', fee: 0 });

  // Two one-off lessons later today, so the admin "Today" page has something
  // on it whatever day the video is recorded.
  const laterHour = Math.min(21, now.getUTCHours() + 2);
  for (const [s, h] of [[students[5], laterHour], [students[6], Math.min(22, laterHour + 1)]]) {
    const start = at(now, 0, h);
    bookings.push({ s, id: `bk-today-${s.id}`, start, end: new Date(start.getTime() + 55 * 60000), delivery: null, payment: 'unbilled', status: 'confirmed', paidOut: null });
  }

  const camel = (b) => ({
    id: b.id,
    studentName: b.s.student_name,
    tutorName: b.s.tutor,
    subject: `${b.s.level} ${b.s.subject}`,
    lessonType: b.lessonType || (b.s.level === 'A-Level' ? 'alevel' : 'gcse'),
    startTime: b.start.toISOString(),
    endTime: b.end.toISOString(),
    feePence: b.fee ?? b.s.fee,
    status: b.status,
    paymentStatus: b.payment,
    deliveryStatus: b.delivery,
    paidOutAt: b.paidOut,
    meetLink: 'https://meet.google.com/abc-defg-hij',
    parentEmail: b.s.parent_email,
    studentId: b.s.id,
  });
  const all = bookings.map(camel).sort((a, b) => b.startTime.localeCompare(a.startTime));

  const tutorBookings = (name) => ({ recentBookings: all.filter((b) => b.tutorName === name) });
  const familyBookings = { recentBookings: all.filter((b) => b.studentName === 'Ibrahim Khan') };

  const paid = all.filter((b) => b.paymentStatus === 'paid');
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const lastMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const sumFee = (rows) => rows.reduce((s, b) => s + (b.feePence || 0), 0);
  const tutorsMap = {};
  for (const b of all) {
    if (b.status === 'cancelled') continue;
    tutorsMap[b.tutorName] = tutorsMap[b.tutorName] || { lessons: 0, revenue: 0, unpaid: 0 };
    tutorsMap[b.tutorName].lessons++;
    if (b.paymentStatus === 'paid') tutorsMap[b.tutorName].revenue += b.feePence;
    if (b.paymentStatus === 'paid' && !b.paidOutAt) tutorsMap[b.tutorName].unpaid += Math.round(b.feePence * 0.78);
  }
  const monthly = {};
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    monthly[`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`] = 0;
  }
  for (const b of paid) {
    const key = b.startTime.slice(0, 7);
    if (key in monthly) monthly[key] += b.feePence;
  }
  const adminAnalytics = {
    revenue: {
      total: sumFee(paid),
      thisMonth: sumFee(paid.filter((b) => new Date(b.startTime) >= monthStart)),
      lastMonth: sumFee(paid.filter((b) => new Date(b.startTime) >= lastMonthStart && new Date(b.startTime) < monthStart)),
    },
    monthly,
    byType: { gcse: all.filter((b) => b.lessonType === 'gcse').length, alevel: all.filter((b) => b.lessonType === 'alevel').length, group: 0, trial: 1, consultation: 1 },
    tutors: tutorsMap,
    studentCount: students.length,
    bookingCount: all.length,
    recentBookings: all,
    payouts: [],
    failedPayments: all.filter((b) => b.paymentStatus === 'failed').map((b) => ({ id: b.id, studentName: b.studentName, parentEmail: b.parentEmail, tutorName: b.tutorName, subject: b.subject, startTime: b.startTime, feePence: b.feePence })),
    reconciliation: {
      confirmed: all.filter((b) => b.status === 'confirmed').length,
      scheduled: all.filter((b) => b.paymentStatus === 'invoiced').length,
      paymentFailed: 0,
      cancelled: all.filter((b) => b.status === 'cancelled').length,
      completed: all.filter((b) => b.status === 'completed').length,
      unbilled: all.filter((b) => b.paymentStatus === 'unbilled').length,
      invoiced: all.filter((b) => b.paymentStatus === 'invoiced').length,
      paid: paid.length,
      failed: all.filter((b) => b.paymentStatus === 'failed').length,
      totalCollected: sumFee(paid),
      totalOutstanding: sumFee(all.filter((b) => b.status !== 'cancelled' && ['unbilled', 'invoiced'].includes(b.paymentStatus))),
    },
  };

  const studentsResource = students.map((s) => ({
    id: s.id, student_name: s.student_name, parent_name: s.parent_name, parent_email: s.parent_email,
    subject: `${s.level} ${s.subject}`, assigned_tutor: s.tutor,
    created_at: at(now, -60, 10).toISOString(),
    bookings: all.filter((b) => b.studentId === s.id).map((b) => ({ id: b.id, lesson_type: b.lessonType, start_time: b.startTime, tutor_name: b.tutorName, status: b.status })),
  }));

  const accounts = [
    ...students.map((s, i) => ({
      id: `acc-${i}`, email: s.parent_email, fullName: s.parent_name, role: 'student', createdAt: at(now, -60 + i, 10).toISOString(),
      studentId: s.id, studentName: s.student_name, parentName: s.parent_name, assignedTutor: s.tutor,
      subject: s.subject, level: s.level, lessonCount: all.filter((b) => b.studentId === s.id && b.status !== 'cancelled').length,
      tutorName: null, subjects: null,
    })),
    ...TUTORS.map((t, i) => ({
      id: `tut-acc-${i}`, email: `${t.split(' ')[0].toLowerCase()}@seedsinstitute.co.uk`, fullName: t, role: 'tutor',
      createdAt: at(now, -200, 10).toISOString(), studentId: null, studentName: t, parentName: null, assignedTutor: null,
      subject: null, level: null, lessonCount: 0, tutorName: t, subjects: 'Mathematics, Physics',
      stripeAccountId: i < 2 ? `acct_demo_${i}` : null,
    })),
    { id: 'acc-p1', email: 'leila.r@example.com', fullName: 'Leila Rahman', role: 'pending', createdAt: at(now, -1, 19).toISOString(), studentName: 'Leila Rahman', subject: 'Biology', level: 'GCSE', lessonCount: 0 },
  ];

  const pendingProfiles = [
    { id: 'acc-p1', full_name: 'Leila Rahman', email: 'leila.r@example.com', subject: 'Biology', level: 'GCSE', created_at: at(now, -1, 19).toISOString() },
    { id: 'acc-p2', full_name: 'Daniel Okafor', email: 'd.okafor@example.com', subject: 'Mathematics', level: 'A-Level', created_at: at(now, 0, 8).toISOString() },
  ];

  const leads = [
    { id: 'ld-1', name: 'Leila Rahman', email: 'leila.r@example.com', subject: 'Biology', level: 'GCSE', goal: 'Grade 7+', status: 'new', created_at: at(now, -1, 18).toISOString() },
    { id: 'ld-2', name: 'Daniel Okafor', email: 'd.okafor@example.com', subject: 'Mathematics', level: 'A-Level', goal: 'Confidence before mocks', status: 'new', created_at: at(now, 0, 7).toISOString() },
    { id: 'ld-3', name: 'Hana Begum', email: 'ruksana.b@example.com', subject: 'Arabic', level: 'GCSE', status: 'confirmed', assigned_tutor: 'Abdul-Moez', created_at: at(now, -40, 12).toISOString() },
  ];

  const ibrahimLessons = all.filter((b) => b.studentName === 'Ibrahim Khan' && b.feePence > 0 && b.status !== 'cancelled');
  const billingHistory = {
    batches: [1, 2, 3].map((w) => ({
      id: `batch-${w}`, cycle: 'weekly',
      periodStart: at(now, mon - (w + 1) * 7, 0).toISOString(), periodEnd: at(now, mon - w * 7, 0).toISOString(),
      totalPence: 4000, status: w === 1 ? 'payment_link_sent' : 'paid',
      paymentLink: w === 1 ? 'https://checkout.stripe.com/demo' : null,
      paidAt: w === 1 ? null : at(now, mon - w * 7, 6).toISOString(),
    })),
    lessons: ibrahimLessons.map((b) => ({ id: b.id, subject: b.subject, tutorName: b.tutorName, lessonType: b.lessonType, startTime: b.startTime, feePence: b.feePence, paymentStatus: b.paymentStatus, billingBatchId: null, deliveryStatus: b.deliveryStatus })),
  };

  const progress = [
    { id: 'pr-1', subject: 'GCSE Mathematics', grade: '6 → target 8', notes: 'Algebra much stronger; next: circle theorems.', created_at: at(now, -3, 17).toISOString() },
  ];
  const homework = [
    { id: 'hw-1', title: 'Quadratics past-paper questions (set A)', due_date: at(now, 4, 12).toISOString().slice(0, 10), completed: false },
    { id: 'hw-2', title: 'Simultaneous equations worksheet', due_date: at(now, -3, 12).toISOString().slice(0, 10), completed: true },
  ];
  const notes = [
    { id: 'nt-1', tutor_name: 'Suleiman', note: 'Great session — Ibrahim solved every quadratic by factorising without prompting. Keep practising the formula for the harder ones.', created_at: at(now, mon - 6, 17).toISOString() },
  ];
  const enrolments = [
    { id: 'en-1', subject: 'Mathematics', level: 'GCSE', status: 'active', rate_pence: 4000, tutors: { name: 'Suleiman' } },
  ];

  const tutorPayouts = [1, 2, 3].map((w) => ({
    id: `po-${w}`, tutor_name: 'Suleiman', amount_pence: 12480, status: 'paid',
    requested_at: at(now, mon - w * 7 - 1, 9).toISOString(), paid_at: at(now, mon - w * 7 - 1, 9).toISOString(),
  }));

  return {
    now, students, all, tutorBookings, familyBookings, adminAnalytics, studentsResource, accounts,
    pendingProfiles, leads, billingHistory, progress, homework, notes, enrolments, tutorPayouts,
  };
}

module.exports = { buildDemo };
