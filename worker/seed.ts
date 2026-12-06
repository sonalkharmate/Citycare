import type { Env } from "./env";
import { hashPassword, newSalt } from "./auth";
import { estimatePriority, recommendDepartment, summarizeReport } from "./ai";
import { nid, nowIso } from "./lib";

const PUNE = { id: "cty_pune", name: "Pune", state: "Maharashtra", slug: "pune", lat: 18.5204, lng: 73.8567 };
const NAGPUR = { id: "cty_nagpur", name: "Nagpur", state: "Maharashtra", slug: "nagpur", lat: 21.1458, lng: 79.0882 };

const DEPARTMENTS_PUNE = [
  { id: "dep_roads", name: "Roads and Infrastructure", category: "roads_potholes" },
  { id: "dep_sanitation", name: "Sanitation and Waste Management", category: "garbage_waste" },
  { id: "dep_water", name: "Water Supply", category: "water_supply" },
  { id: "dep_drainage", name: "Drainage and Sewerage", category: "drainage_sewage" },
  { id: "dep_lighting", name: "Street Lighting", category: "streetlights" },
  { id: "dep_pollution", name: "Pollution Control", category: "pollution" },
  { id: "dep_general", name: "General Civic Works", category: "other" },
];

const AREAS = [
  { name: "Kothrud", lat: 18.5074, lng: 73.8077 },
  { name: "Shivajinagar", lat: 18.5308, lng: 73.8478 },
  { name: "Deccan Gymkhana", lat: 18.5145, lng: 73.8414 },
  { name: "Hadapsar", lat: 18.5089, lng: 73.926 },
  { name: "Kharadi", lat: 18.5515, lng: 73.94 },
  { name: "Baner", lat: 18.559, lng: 73.7868 },
  { name: "Aundh", lat: 18.559, lng: 73.807 },
  { name: "Viman Nagar", lat: 18.5679, lng: 73.9143 },
  { name: "Kasba Peth", lat: 18.5195, lng: 73.856 },
  { name: "Camp", lat: 18.5167, lng: 73.879 },
  { name: "Pimpri", lat: 18.6298, lng: 73.7997 },
  { name: "Katraj", lat: 18.446, lng: 73.863 },
  { name: "Swargate", lat: 18.501, lng: 73.858 },
  { name: "Magarpatta", lat: 18.515, lng: 73.927 },
  { name: "Hinjewadi", lat: 18.5913, lng: 73.7389 },
  { name: "Koregaon Park", lat: 18.5362, lng: 73.894 },
  { name: "Warje", lat: 18.483, lng: 73.8 },
  { name: "Yerawada", lat: 18.548, lng: 73.88 },
  { name: "Parvati", lat: 18.492, lng: 73.848 },
  { name: "Dhankawadi", lat: 18.465, lng: 73.835 },
];

const TEMPLATES: {
  category: string;
  department: string;
  items: { title: string; description: string; severity: string }[];
}[] = [
  {
    category: "roads_potholes",
    department: "dep_roads",
    items: [
      {
        title: "Deep pothole damaging vehicles",
        description:
          "A large pothole has formed in the middle of the carriageway and is filled with rainwater. Two-wheelers are swerving into the next lane to avoid it, which is dangerous during the morning rush. The patch was repaired last monsoon but has opened up again.",
        severity: "high",
      },
      {
        title: "Caved-in road surface near junction",
        description:
          "The road surface has caved in just before the junction and the edges are jagged. Autorickshaws are stopping abruptly and there is a risk of a two-wheeler falling in after dark.",
        severity: "critical",
      },
      {
        title: "Broken footpath slabs outside school",
        description:
          "Concrete slabs on the footpath are broken and lifted. Children walking to the school use the road instead because the path is unusable.",
        severity: "medium",
      },
    ],
  },
  {
    category: "garbage_waste",
    department: "dep_sanitation",
    items: [
      {
        title: "Garbage pile not cleared for a week",
        description:
          "Household waste has been piling up at the corner of the lane for over a week. The collection vehicle has not visited and the smell is making it difficult for residents to keep windows open.",
        severity: "high",
      },
      {
        title: "Overflowing community waste bin",
        description:
          "The community bin near the market has been overflowing since Sunday. Waste is spilling onto the footpath and stray dogs are scattering it across the road.",
        severity: "medium",
      },
      {
        title: "Illegal dumping on vacant plot",
        description:
          "Construction debris and household waste are being dumped on an empty plot. The plot has become a dumping ground and is attracting mosquitoes.",
        severity: "medium",
      },
    ],
  },
  {
    category: "drainage_sewage",
    department: "dep_drainage",
    items: [
      {
        title: "Open drain overflowing onto footpath",
        description:
          "The open drain along the main road is blocked and sewage is overflowing onto the footpath. Pedestrians are forced to walk on the road and the area smells strongly.",
        severity: "critical",
      },
      {
        title: "Sewage entering ground floor homes",
        description:
          "Sewage water is backing up and entering the ground floor homes in the society after every heavy spell of rain. The manhole cover nearby is broken and waste is spilling out.",
        severity: "critical",
      },
      {
        title: "Blocked storm drain before monsoon",
        description:
          "The storm water drain is filled with silt and plastic. It is not taking water and the road floods knee deep within ten minutes of rain.",
        severity: "high",
      },
    ],
  },
  {
    category: "water_supply",
    department: "dep_water",
    items: [
      {
        title: "Water pipeline leaking continuously",
        description:
          "A pipeline is leaking continuously near the bus stop and water has been flowing into the street for two days. A lot of drinking water is being wasted.",
        severity: "high",
      },
      {
        title: "No water supply for three days",
        description:
          "Our lane has not received water supply for three days while neighbouring lanes get water on schedule. Residents are buying tanker water.",
        severity: "high",
      },
      {
        title: "Contaminated tap water",
        description:
          "The water supplied in the morning has a brown colour and a strong odour. Two families have reported stomach problems and we have stopped using it for drinking.",
        severity: "critical",
      },
    ],
  },
  {
    category: "streetlights",
    department: "dep_lighting",
    items: [
      {
        title: "Streetlights not working on entire stretch",
        description:
          "The streetlights on the stretch behind the market have not worked for ten days. The road is completely dark after 7 pm and women returning from the station avoid this route.",
        severity: "high",
      },
      {
        title: "Flickering streetlight outside park",
        description:
          "The light outside the park entrance flickers all night and goes off for long intervals. The park gate area is dark and unsafe for walkers.",
        severity: "medium",
      },
      {
        title: "Broken light pole leaning over footpath",
        description:
          "A concrete light pole is cracked at the base and leaning over the footpath. It looks like it could fall in the next strong wind.",
        severity: "critical",
      },
    ],
  },
  {
    category: "pollution",
    department: "dep_pollution",
    items: [
      {
        title: "Garbage burning causing heavy smoke",
        description:
          "Waste is being burnt in the open every evening behind the shops. The smoke spreads into nearby homes and children are coughing. The burning happens after 8 pm.",
        severity: "high",
      },
      {
        title: "Construction dust without covering",
        description:
          "A construction site is running without dust screens or water sprinkling. A thick layer of dust settles on parked vehicles and balconies through the day.",
        severity: "medium",
      },
      {
        title: "Factory discharging dark smoke at night",
        description:
          "A unit in the industrial lane releases dark smoke late at night. Residents wake up with a burning smell and sore throats.",
        severity: "high",
      },
    ],
  },
  {
    category: "public_infrastructure",
    department: "dep_general",
    items: [
      {
        title: "Footpath slabs broken near bus stop",
        description:
          "Several footpath slabs near the bus stop are broken, leaving a gap where a pedestrian can trip. Elderly commuters are finding it hard to board the bus.",
        severity: "medium",
      },
      {
        title: "Park bench and railing damaged",
        description:
          "The benches in the neighbourhood park are broken and the railing around the children's play area is bent. Children play close to the road.",
        severity: "medium",
      },
      {
        title: "Missing road sign at junction",
        description:
          "The one-way sign at the junction is missing after an accident. Vehicles keep entering from the wrong side and there have been two near misses this week.",
        severity: "low",
      },
    ],
  },
  {
    category: "other",
    department: "dep_general",
    items: [
      {
        title: "Public toilet out of order",
        description:
          "The public toilet near the market has been locked for two weeks. Visitors and vendors have no facility and the area around it is being used in the open.",
        severity: "medium",
      },
      {
        title: "Stray dog menace near market",
        description:
          "A pack of stray dogs has settled near the vegetable market and has chased morning walkers twice. Animal control has not visited despite complaints.",
        severity: "medium",
      },
    ],
  },
];

const CITIZENS = [
  { id: "usr_demo_citizen", name: "Ishaan Joshi", email: "citizen@citycare.in", phone: "+91 98220 11223" },
  { id: "usr_meera", name: "Meera Iyer", email: "meera@citycare.in", phone: "+91 98220 44556" },
  { id: "usr_arjun", name: "Arjun Nair", email: "arjun@citycare.in", phone: "+91 90280 77889" },
  { id: "usr_fatima", name: "Fatima Shaikh", email: "fatima@citycare.in", phone: "+91 88880 33445" },
];

const SEED_PASSWORD = "CityCare@123";

let seedState = 20261206;
function rand(): number {
  seedState = (seedState * 1664525 + 1013904223) % 4294967296;
  return seedState / 4294967296;
}
function pick<T>(arr: T[]): T {
  return arr[Math.floor(rand() * arr.length)];
}

const COMMENTS = [
  "I have seen the same problem while walking past in the morning. Please fix it before the rains.",
  "Confirmed. It has been like this for over a week now.",
  "The situation is worse after the evening rush, please prioritise this.",
  "Thank you for raising this, we face it daily too.",
  "Adding to this — the same stretch has another spot that needs attention.",
];

export async function seedDemoData(env: Env): Promise<{ seeded: boolean; reason?: string; counts?: Record<string, number> }> {
  // Demo accounts and demo reports are for local/staging use only. Production
  // requires an explicit ALLOW_DEMO_SEED=true opt-in (e.g. a hosted demo).
  if (env.ENVIRONMENT === "production" && env.ALLOW_DEMO_SEED !== "true") {
    return { seeded: false, reason: "Demo seeding is disabled in production." };
  }
  const existing = await env.DB.prepare(`SELECT COUNT(*) AS n FROM users`).first<{ n: number }>();
  if (Number(existing?.n ?? 0) > 0) return { seeded: false, reason: "Database already contains users." };

  const now = Date.now();
  const iso = (msAgo: number) => new Date(now - msAgo).toISOString();

  const statements: D1PreparedStatement[] = [];

  statements.push(
    env.DB.prepare(
      `INSERT INTO cities (id, name, state, slug, center_lat, center_lng, default_zoom, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    ).bind(PUNE.id, PUNE.name, PUNE.state, PUNE.slug, PUNE.lat, PUNE.lng, 12, iso(400 * 86400000)),
  );
  statements.push(
    env.DB.prepare(
      `INSERT INTO cities (id, name, state, slug, center_lat, center_lng, default_zoom, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    ).bind(NAGPUR.id, NAGPUR.name, NAGPUR.state, NAGPUR.slug, NAGPUR.lat, NAGPUR.lng, 12, iso(300 * 86400000)),
  );

  for (const d of DEPARTMENTS_PUNE) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO departments (id, city_id, name, category, contact_email, head_name, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
      ).bind(
        d.id,
        PUNE.id,
        d.name,
        d.category,
        `${d.category.replace(/_/g, ".")}@citycare.in`,
        pick(["S. Deshpande", "A. Pawar", "M. Kulkarni", "R. Bhosale"]),
        iso(360 * 86400000),
      ),
    );
  }
  for (const d of DEPARTMENTS_PUNE.slice(0, 4)) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO departments (id, city_id, name, category, contact_email, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, 1, ?)`,
      ).bind(nid("dep"), NAGPUR.id, d.name, d.category, null, iso(300 * 86400000)),
    );
  }

  const users: {
    id: string;
    name: string;
    email: string;
    role: string;
    cityId: string | null;
    departmentId: string | null;
    phone: string | null;
  }[] = [
    { id: "usr_super", name: "Aarav Mehta", email: "super@citycare.in", role: "super_admin", cityId: null, departmentId: null, phone: "+91 90000 10001" },
    { id: "usr_admin_pune", name: "Priya Deshmukh", email: "admin@citycare.in", role: "admin", cityId: PUNE.id, departmentId: null, phone: "+91 90000 10002" },
    { id: "usr_officer_roads", name: "Rahul Kulkarni", email: "roads@citycare.in", role: "officer", cityId: PUNE.id, departmentId: "dep_roads", phone: "+91 90000 10003" },
    { id: "usr_officer_water", name: "Sneha Patil", email: "water@citycare.in", role: "officer", cityId: PUNE.id, departmentId: "dep_water", phone: "+91 90000 10004" },
    { id: "usr_officer_sanitation", name: "Nitin Jadhav", email: "sanitation@citycare.in", role: "officer", cityId: PUNE.id, departmentId: "dep_sanitation", phone: "+91 90000 10005" },
    { id: "usr_officer_lighting", name: "Sandeep Patil", email: "lighting@citycare.in", role: "officer", cityId: PUNE.id, departmentId: "dep_lighting", phone: "+91 90000 10007" },
    { id: "usr_officer_drainage", name: "Kavita More", email: "drainage@citycare.in", role: "officer", cityId: PUNE.id, departmentId: "dep_drainage", phone: "+91 90000 10008" },
    { id: "usr_admin_nagpur", name: "Vikram Rao", email: "admin.nagpur@citycare.in", role: "admin", cityId: NAGPUR.id, departmentId: null, phone: "+91 90000 10006" },
    ...CITIZENS.map((c) => ({
      id: c.id,
      name: c.name,
      email: c.email,
      role: "citizen",
      cityId: PUNE.id,
      departmentId: null,
      phone: c.phone,
    })),
  ];

  for (const u of users) {
    const salt = newSalt();
    statements.push(
      env.DB.prepare(
        `INSERT INTO users (id, email, phone, full_name, password_hash, password_salt, role, city_id, department_id,
           preferred_language, is_active, created_at, updated_at, last_login_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'en', 1, ?, ?, ?)`,
      ).bind(
        u.id,
        u.email,
        u.phone,
        u.name,
        await hashPassword(SEED_PASSWORD, salt),
        salt,
        u.role,
        u.cityId,
        u.departmentId,
        iso(200 * 86400000),
        iso(1 * 86400000),
        iso(2 * 3600000),
      ),
    );
  }

  const statusPlan: string[] = [
    "resolved", "resolved", "resolved", "resolved", "resolved", "resolved", "resolved", "resolved",
    "resolved", "resolved", "resolved", "resolved", "resolved", "resolved", "resolved", "resolved",
    "in_progress", "in_progress", "in_progress", "in_progress", "in_progress",
    "assigned", "assigned", "assigned",
    "under_review", "under_review", "under_review",
    "submitted", "submitted",
    "reopened",
  ];

  let seq = 0;
  const year = new Date().getUTCFullYear();
  const reportIds: string[] = [];

  for (let i = 0; i < statusPlan.length; i++) {
    const tpl = TEMPLATES[i % TEMPLATES.length];
    const item = tpl.items[Math.floor(rand() * tpl.items.length)];
    const area = AREAS[Math.floor(rand() * AREAS.length)];
    const lat = area.lat + (rand() - 0.5) * 0.008;
    const lng = area.lng + (rand() - 0.5) * 0.008;
    const status = statusPlan[i];
    const reporter = CITIZENS[Math.floor(rand() * CITIZENS.length)];
    const daysAgo = 1 + rand() * 55;
    const createdAt = iso(daysAgo * 86400000);
    const id = nid("rep");
    reportIds.push(id);

    const nearby = Math.floor(rand() * 4);
    const priority = estimatePriority({
      title: item.title,
      description: item.description,
      category: tpl.category,
      severity: item.severity as any,
      lat,
      lng,
      cityCenter: { lat: PUNE.lat, lng: PUNE.lng },
      votes: 0,
      nearbyReports30d: nearby,
    });
    const dept = recommendDepartment(tpl.category, DEPARTMENTS_PUNE.map((d) => ({ id: d.id, name: d.name, category: d.category })));
    const resolvedDays = 1 + rand() * 6;
    const resolvedAt = status === "resolved" ? new Date(new Date(createdAt).getTime() + resolvedDays * 86400000).toISOString() : null;

    seq += 1;
    const ticketNo = `CC-${year}-${String(seq).padStart(6, "0")}`;

    statements.push(
      env.DB.prepare(
        `INSERT INTO reports (id, ticket_no, title, description, category, severity, status, priority_label,
          priority_score, city_id, department_id, reporter_id, address, lat, lng, is_public, is_suspicious,
          merged_into_id, duplicate_count, reopened_count, resolved_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, NULL, 0, ?, ?, ?, ?)`,
      ).bind(
        id,
        ticketNo,
        item.title,
        item.description,
        tpl.category,
        item.severity,
        status,
        priority.label,
        priority.score,
        PUNE.id,
        status === "submitted" ? null : dept.departmentId,
        reporter.id,
        `${area.name}, Pune`,
        lat,
        lng,
        status === "reopened" ? 1 : 0,
        resolvedAt,
        createdAt,
        resolvedAt ?? createdAt,
      ),
    );
    statements.push(
      env.DB.prepare(
        `INSERT INTO locations (id, report_id, lat, lng, accuracy, source, address, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(nid("loc"), id, lat, lng, Math.round(rand() * 25), rand() > 0.4 ? "gps" : "map", `${area.name}, Pune`, createdAt),
    );

    const flow: { to: string; note: string; at: string }[] = [{ to: "submitted", note: "Report received by CityCare.", at: createdAt }];
    const base = new Date(createdAt).getTime();
    if (status !== "submitted") {
      flow.push({
        to: "under_review",
        note: "Report reviewed for validity and category.",
        at: new Date(base + 2 * 3600000).toISOString(),
      });
    }
    if (["assigned", "in_progress", "resolved", "reopened"].includes(status)) {
      flow.push({
        to: "assigned",
        note: `Assigned to ${DEPARTMENTS_PUNE.find((d) => d.id === dept.departmentId)?.name ?? "department"}.`,
        at: new Date(base + 6 * 3600000).toISOString(),
      });
    }
    if (["in_progress", "resolved", "reopened"].includes(status)) {
      flow.push({
        to: "in_progress",
        note: "Field team has started work at the location.",
        at: new Date(base + 26 * 3600000).toISOString(),
      });
    }
    if (status === "resolved") {
      flow.push({
        to: "resolved",
        note: "Work completed and verified by the department officer.",
        at: resolvedAt!,
      });
    }
    if (status === "reopened") {
      flow.push({ to: "in_progress", note: "Field team has started work at the location.", at: new Date(base + 26 * 3600000).toISOString() });
      flow.push({
        to: "resolved",
        note: "Work was marked resolved by the department.",
        at: new Date(base + 48 * 3600000).toISOString(),
      });
      flow.push({
        to: "reopened",
        note: "Citizen reported the issue is not actually resolved.",
        at: new Date(base + 60 * 3600000).toISOString(),
      });
    }

    let prev: string | null = null;
    for (const step of flow) {
      statements.push(
        env.DB.prepare(
          `INSERT INTO report_status_history (id, report_id, from_status, to_status, note, actor_id, actor_role, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(
          nid("sth"),
          id,
          prev,
          step.to,
          step.note,
          step.to === "submitted" || step.to === "reopened" ? reporter.id : "usr_admin_pune",
          step.to === "reopened" ? "citizen" : "admin",
          step.at,
        ),
      );
      prev = step.to;
    }

    if (["assigned", "in_progress", "resolved", "reopened"].includes(status) && dept.departmentId) {
      const officer =
        {
          dep_roads: "usr_officer_roads",
          dep_water: "usr_officer_water",
          dep_sanitation: "usr_officer_sanitation",
          dep_lighting: "usr_officer_lighting",
          dep_drainage: "usr_officer_drainage",
        }[dept.departmentId] ?? "usr_officer_roads";
      statements.push(
        env.DB.prepare(
          `INSERT INTO assignments (id, report_id, department_id, officer_id, assigned_by, note, is_active, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
        ).bind(
          nid("asg"),
          id,
          dept.departmentId,
          officer,
          "usr_admin_pune",
          "Auto-seeded assignment",
          new Date(base + 6 * 3600000).toISOString(),
        ),
      );
    }

    statements.push(
      env.DB.prepare(
        `INSERT INTO ai_analysis (id, report_id, priority_score, priority_label, factors, department_id,
           department_confidence, summary, duplicate_candidates, transcript, analysis_note, review_state, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, '[]', NULL, ?, ?, ?)`,
      ).bind(
        nid("ai"),
        id,
        priority.score,
        priority.label,
        JSON.stringify(priority.factors),
        dept.departmentId,
        dept.confidence,
        summarizeReport({
          title: item.title,
          description: item.description,
          category: tpl.category,
          severity: item.severity,
          address: `${area.name}, Pune`,
          votes: 0,
        }),
        "Rule-based assist: priority scoring, department routing, text-similarity duplicate matching. Image recognition and speech-to-text are not configured on this deployment.",
        status === "resolved" ? "approved" : "pending",
        createdAt,
      ),
    );

    const voteCount = Math.floor(rand() * 8);
    for (let v = 0; v < voteCount; v++) {
      const voter = CITIZENS[(v + i) % CITIZENS.length];
      statements.push(
        env.DB.prepare(`INSERT OR IGNORE INTO votes (id, report_id, user_id, created_at) VALUES (?, ?, ?, ?)`).bind(
          nid("vot"),
          id,
          voter.id,
          new Date(base + (v + 1) * 7200000).toISOString(),
        ),
      );
    }

    if (rand() > 0.55) {
      const commenter = CITIZENS[(i + 1) % CITIZENS.length];
      statements.push(
        env.DB.prepare(
          `INSERT INTO comments (id, report_id, user_id, body, is_official, is_hidden, created_at)
           VALUES (?, ?, ?, ?, 0, 0, ?)`,
        ).bind(nid("cmt"), id, commenter.id, pick(COMMENTS), new Date(base + 12 * 3600000).toISOString()),
      );
    }
    if (status !== "submitted" && rand() > 0.6) {
      statements.push(
        env.DB.prepare(
          `INSERT INTO comments (id, report_id, user_id, body, is_official, is_hidden, created_at)
           VALUES (?, ?, ?, ?, 1, 0, ?)`,
        ).bind(
          nid("cmt"),
          id,
          "usr_admin_pune",
          "Thank you for reporting. The department has been informed and the issue is being tracked under the city service-level agreement.",
          new Date(base + 8 * 3600000).toISOString(),
        ),
      );
    }
  }

  statements.push(
    env.DB.prepare(`INSERT INTO counters (name, value) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET value = excluded.value`).bind(
      `report_${year}`,
      seq,
    ),
  );

  // Notifications for the demo citizen and officers
  const notifSeed: { user: string; title: string; body: string; kind: string; read: number }[] = [
    { user: "usr_demo_citizen", title: "Report received", body: "Your report is in the queue for review by the Pune city team.", kind: "report", read: 0 },
    { user: "usr_demo_citizen", title: "Report resolved", body: "A road repair you follow has been marked resolved with evidence.", kind: "status", read: 0 },
    { user: "usr_officer_roads", title: "New report assigned", body: "A high-priority pothole report has been assigned to your department.", kind: "assignment", read: 0 },
    { user: "usr_admin_pune", title: "SLA reminder", body: "4 reports are nearing their resolution deadline.", kind: "reminder", read: 1 },
  ];
  for (const n of notifSeed) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO notifications (id, user_id, title, body, kind, report_id, is_read, created_at) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`,
      ).bind(nid("ntf"), n.user, n.title, n.body, n.kind, n.read, iso(3600000)),
    );
  }

  for (let i = 0; i < statements.length; i += 50) {
    await env.DB.batch(statements.slice(i, i + 50));
  }

  return {
    seeded: true,
    counts: { users: users.length, reports: seq, departments: DEPARTMENTS_PUNE.length + 4, cities: 2 },
  };
}
