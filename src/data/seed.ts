import type {
  Availability,
  PortalToday,
  PromoCode,
  Service,
  SiteContent,
  Testimonial,
} from "./types";

// Demo data from the design mockups. Bracketed values are waiting on the coach.

const gymName = "[Gym name]";
const gym = `${gymName}, Phoenix`;

export const services: Service[] = [
  {
    id: "assessment",
    name: "Assessment session",
    type: "single",
    priceCents: 7500,
    sessions: 1,
    minutes: 60,
    expiryDays: 0,
    badge: "Start here",
    description:
      "Movement screen, goals and baseline lifts. Sets up your plan.",
    live: true,
    sold30d: 9,
    booking: {
      tag: "Start here",
      description: "60 min · movement screen, goals, baseline lifts",
      unit: "one time",
      where: gym,
    },
    pricing: null,
  },
  {
    id: "one-to-one",
    name: "1:1 Training session",
    type: "single",
    priceCents: 9500,
    sessions: 1,
    minutes: 60,
    expiryDays: 0,
    badge: "",
    description: "One private, in-person session.",
    live: true,
    sold30d: 14,
    booking: {
      tag: "",
      description: "60 min · private, in-person",
      unit: "per session",
      where: gym,
    },
    pricing: {
      label: "Single session",
      description: "One 60-minute 1:1 session. Great for a first assessment.",
      cta: "Book one",
    },
  },
  {
    id: "pack-8",
    name: "8-session pack",
    type: "pack",
    priceCents: 68000,
    sessions: 8,
    minutes: 60,
    expiryDays: 60,
    badge: "Most popular",
    description:
      "Two sessions a week for a month — the sweet spot for results.",
    live: true,
    sold30d: 6,
    booking: {
      tag: "Most popular",
      description:
        "Book your first session now, schedule the rest in your portal",
      unit: "8 sessions",
      where: gym,
    },
    pricing: {
      label: "8-session pack",
      description:
        "Two sessions a week for a month — the sweet spot for results.",
      cta: "Buy pack",
    },
  },
  {
    id: "semi-private",
    name: "Semi-private pack",
    type: "group",
    priceCents: 32000,
    sessions: 8,
    minutes: 60,
    expiryDays: 60,
    badge: "Best value",
    description: "Per person, groups of 2–4.",
    live: true,
    sold30d: 3,
    booking: {
      tag: "",
      description: "60 min · groups of 2–4",
      unit: "per person · 8 sessions",
      where: gym,
    },
    pricing: {
      label: "Semi-private pack",
      description: "Per person, groups of 2–4. Sold in packs of 8 sessions.",
      cta: "Buy pack",
    },
  },
  {
    id: "online",
    name: "Online coaching",
    type: "sub",
    priceCents: 19900,
    sessions: 0,
    minutes: 30,
    expiryDays: 0,
    badge: "",
    description: "Weekly programming, form reviews and a weekly check-in.",
    live: true,
    sold30d: 0,
    booking: {
      tag: "",
      description: "Kick-off video call, then weekly programming",
      unit: "per month",
      where: "Video call",
    },
    pricing: {
      label: "Online coaching",
      description: "Monthly subscription. Cancel any time from your portal.",
      cta: "Subscribe",
    },
  },
];

export const promoCodes: PromoCode[] = [
  {
    code: "NEWYEAR",
    discount: "20% off first pack",
    uses: "4 / 25",
    expires: "Jan 31, 2027",
  },
  {
    code: "FRIEND",
    discount: "1 free session",
    uses: "2 / ∞",
    expires: "Never",
  },
];

export const siteContent: SiteContent = {
  brand: "[Brand]",
  hero: {
    kicker: "Personal training · Phoenix, AZ + online",
    headline: "Train with\na plan.\nNot a guess.",
    subheadline:
      "1:1 coaching in Phoenix and online programming built around your body, your schedule and your goal. Every client gets a written plan — and a coach who actually checks it.",
    cta: "Book your first session",
    photoUrl: null,
  },
  stats: [
    { value: "[X] yrs", label: "Coaching" },
    { value: "[Cert]", label: "Certified" },
    { value: "[X]+", label: "Clients trained" },
  ],
  coach: {
    name: "[Trainer name]",
    bio: "[Two or three sentences: who you train, why you started, and what makes your approach different. Write it in first person — clients are hiring a person, not a gym.]",
    credentials: ["[Certification]", "[Specialty]", "CPR / AED"],
    photoUrl: null,
  },
  gymName,
  gymArea: "[Area]",
  instagram: "@[handle]",
  location: "Phoenix, AZ",
  cancellationHours: 24,
  cancellationPolicy:
    "Reschedule or cancel up to 24 hours before. Later cancellations use the session.",
  faqs: [
    {
      question: "Do I need to be in shape to start?",
      answer:
        "No. Your first session is an assessment, and the plan starts from where you are today.",
    },
    {
      question: "Where do in-person sessions happen?",
      answer: "At [Gym name] in [Area], Phoenix. Parking is [details].",
    },
    {
      question: "What if I need to cancel?",
      answer:
        "Reschedule or cancel from your portal up to 24 hours before. Later cancellations use the session.",
    },
    {
      question: "How does online coaching work?",
      answer:
        "You get a weekly program in the portal, log each workout, upload form videos, and check in with your coach every week.",
    },
  ],
};

export const testimonials: Testimonial[] = ["1", "2", "3"].map((id) => ({
  id,
  result: "[Result]",
  quote: "[Client quote — one or two sentences in their words.]",
  attribution: "[Client name] · [Program]",
  photoUrl: null,
}));

export const slotTimes = [
  "05:00",
  "05:30",
  "06:30",
  "07:30",
  "12:00",
  "16:30",
  "17:30",
  "18:30",
];

// Indexes into slotTimes that are already booked, Sunday first.
export const bookedSlots = [
  [0, 1, 2, 3, 4],
  [1, 4],
  [0, 6],
  [2, 5],
  [1, 7],
  [3],
  [4, 5, 6, 7],
];

export const minimumNoticeHours = 12;

export const portal: Omit<PortalToday, "nextSession"> & {
  nextSession: { weekday: number; detail: string };
} = {
  clientName: "[Name]",
  initials: "JS",
  week: "Week 3 of 12",
  weekDays: [
    { day: "M", status: "done" },
    { day: "T", status: "today" },
    { day: "W", status: "rest" },
    { day: "T", status: "session" },
    { day: "F", status: "plan" },
    { day: "S", status: "rest" },
    { day: "S", status: "rest" },
  ],
  workout: {
    label: "Today · Day 2",
    title: "Lower body — Strength",
    exercises: [
      {
        name: "Back squat",
        target: "4 × 6 · 185 lb",
        cue: "Brace, sit between the hips, drive up",
        sets: 4,
        reps: "6",
        done: 4,
      },
      {
        name: "Romanian deadlift",
        target: "3 × 8 · 135 lb",
        cue: "Soft knees, push hips back, flat back",
        sets: 3,
        reps: "8",
        done: 1,
      },
      {
        name: "Walking lunge",
        target: "3 × 12 · 40 lb",
        cue: "Long stride, back knee kisses the floor",
        sets: 3,
        reps: "12",
        done: 0,
      },
      {
        name: "Plank",
        target: "3 × 45 s",
        cue: "Squeeze glutes, ribs down",
        sets: 3,
        reps: "45s",
        done: 0,
      },
    ],
  },
  nextSession: { weekday: 4, detail: "5:30 AM · In-person" },
  pack: { left: 5, total: 8 },
};

const split = [
  { from: "05:00", to: "09:00" },
  { from: "16:00", to: "19:30" },
];

export const availability: Availability = {
  days: [
    { name: "Monday", on: true, blocks: split },
    { name: "Tuesday", on: true, blocks: split },
    { name: "Wednesday", on: true, blocks: [{ from: "05:00", to: "12:30" }] },
    { name: "Thursday", on: true, blocks: split },
    { name: "Friday", on: true, blocks: [{ from: "05:00", to: "11:00" }] },
    { name: "Saturday", on: true, blocks: [{ from: "07:00", to: "11:00" }] },
    { name: "Sunday", on: false, blocks: [{ from: "08:00", to: "12:00" }] },
  ],
  rules: [
    {
      label: "Minimum notice",
      options: ["2 hours", "12 hours", "24 hours"],
      value: "12 hours",
    },
    {
      label: "Book up to",
      options: ["2 weeks", "4 weeks", "8 weeks"],
      value: "4 weeks",
    },
    {
      label: "Buffer between sessions",
      options: ["None", "15 min", "30 min"],
      value: "15 min",
    },
    { label: "Max sessions per day", options: ["4", "6", "8"], value: "8" },
    {
      label: "Late-cancel window",
      options: ["12 hours", "24 hours", "48 hours"],
      value: "24 hours",
    },
  ],
  timeOff: [
    { dates: "Dec 24 – Dec 26", reason: "Holiday" },
    { dates: "Jan 1", reason: "New Year" },
  ],
};
