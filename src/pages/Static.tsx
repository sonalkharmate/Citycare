import { Link } from "react-router-dom";
import { SectionHeading } from "../components/ui";
import { ArrowRight, Check, Clock, MapPin, Shield } from "../components/Icons";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-[1080px] px-5 py-14 sm:px-8 lg:py-20">
      <article className="max-w-3xl">{children}</article>
    </div>
  );
}

function Divider() {
  return <div className="my-10 h-px w-full bg-oat/80 dark:bg-night-600" aria-hidden="true" />;
}

export function HowItWorks() {
  const steps = [
    {
      title: "Report",
      icon: MapPin,
      body: "Describe the problem, add a photo, video or voice note, and pin the exact location with GPS or the map. Every submission becomes a permanent record with a unique ticket number.",
    },
    {
      title: "Review and assign",
      icon: Shield,
      body: "The city team reviews the report. CityCare drafts a priority score and department suggestion using transparent rules, and an administrator confirms the assignment.",
    },
    {
      title: "Track",
      icon: Clock,
      body: "Citizens follow a public status timeline: submitted, under review, assigned, in progress, resolved, reopened. Each change records who made it and why.",
    },
    {
      title: "See change",
      icon: Check,
      body: "Officers upload resolution evidence. Citizens can confirm the fix with feedback or reopen the issue with a note. Nothing is marked resolved without a human decision.",
    },
  ];

  return (
    <Shell>
      <SectionHeading
        eyebrow="How CityCare works"
        title="From a problem on your street to a documented fix"
        body="CityCare follows the municipal service workflow instead of inventing a new one. Citizens report, the city triages, departments act, and every step stays on the record."
      />

      <div className="mt-12 border-t border-oat/80 dark:border-night-600">
        {steps.map((step, index) => {
          const Icon = step.icon;
          return (
            <div key={step.title} className="grid gap-4 border-b border-oat/80 py-8 sm:grid-cols-[64px_1fr] dark:border-night-600">
              <div>
                <span className="cc-num text-[13px] text-brass">0{index + 1}</span>
                <Icon size={20} className="mt-3 text-forest-700/80 dark:text-sage/80" />
              </div>
              <div>
                <h3 className="cc-serif text-[26px] leading-tight text-ink dark:text-[#f2f5ea]">{step.title}</h3>
                <p className="mt-2 text-[14px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">{step.body}</p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-12">
        <p className="cc-kicker">Permissions</p>
        <h3 className="cc-serif mt-3 text-[30px] text-ink dark:text-[#f2f5ea]">Who can do what</h3>
        <dl className="mt-5 border-t border-oat/80 dark:border-night-600">
          {[
            { role: "Citizen", access: "Report issues, upload media, track own reports, upvote and comment on public issues, reopen unresolved work." },
            { role: "Department officer", access: "View assigned work, review AI assist, update status, add official remarks and upload resolution evidence." },
            { role: "City admin", access: "Assign and reassign reports, manage departments and officers, review suspicious reports, monitor city operations." },
            { role: "Super admin", access: "Manage cities, platform roles and permissions, and review the platform-wide audit trail." },
          ].map((row) => (
            <div key={row.role} className="grid gap-1 border-b border-oat/80 py-4 sm:grid-cols-[200px_1fr] sm:gap-6 dark:border-night-600">
              <dt className="text-[13px] font-semibold text-ink dark:text-[#f2f5ea]">{row.role}</dt>
              <dd className="text-[13px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">{row.access}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="mt-10 flex flex-wrap gap-3">
        <Link to="/report" className="cc-btn-primary group">
          Report an issue
          <ArrowRight size={15} className="transition-transform duration-300 group-hover:translate-x-1" />
        </Link>
        <Link to="/map" className="cc-btn-secondary">
          Explore the city map
        </Link>
      </div>
    </Shell>
  );
}

export function About() {
  return (
    <Shell>
      <SectionHeading
        eyebrow="About CityCare"
        title="Civic intelligence for Indian cities"
        body="CityCare is a civic technology platform that connects residents with the departments responsible for keeping cities liveable. It is designed around real municipal constraints: limited field capacity, multiple departments, and the need for public accountability."
      />
      <Divider />
      <div className="grid gap-10 sm:grid-cols-2">
        <div>
          <h3 className="cc-serif text-[24px] text-ink dark:text-[#f2f5ea]">What the platform does</h3>
          <p className="mt-3 text-[13.5px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">
            Reports are stored with precise coordinates, media evidence and a full status history. Administrators can
            assign work, officers can document completion, and citizens can verify the outcome. Public reports are mapped
            so entire neighbourhoods can see what is already known.
          </p>
        </div>
        <div>
          <h3 className="cc-serif text-[24px] text-ink dark:text-[#f2f5ea]">How AI is used</h3>
          <p className="mt-3 text-[13.5px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">
            CityCare only ships AI assistance that can be reviewed. Priority scoring, department routing and duplicate
            matching are transparent, rule-based systems. Image recognition and speech transcription are clearly marked
            as not configured rather than simulated.
          </p>
        </div>
      </div>
      <Divider />
      <div>
        <h3 className="cc-serif text-[24px] text-ink dark:text-[#f2f5ea]">Technology</h3>
        <p className="mt-3 max-w-2xl text-[13.5px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">
          React + TypeScript with Tailwind CSS, a Cloudflare Workers API, D1 (SQLite) for persistent data, R2 for uploaded
          media, OpenStreetMap + Leaflet for maps, and server-side session authentication with role-based access control.
        </p>
      </div>
    </Shell>
  );
}

export function Contact() {
  return (
    <Shell>
      <SectionHeading
        eyebrow="Contact"
        title="Talk to the CityCare team"
        body="For platform access, department onboarding or a data correction request, use the details below. Citizen support requests should reference your report ticket number."
      />
      <div className="mt-10 grid gap-px overflow-hidden rounded-[18px] border border-oat/80 bg-oat/70 sm:grid-cols-2 dark:border-night-600 dark:bg-night-600">
        <div className="bg-ivory p-7 dark:bg-night-800">
          <p className="cc-kicker">Platform support</p>
          <p className="cc-serif mt-3 text-[26px] text-ink dark:text-[#f2f5ea]">support@citycare.in</p>
          <p className="mt-2 text-[12.5px] text-ink-soft dark:text-[#a9b6ac]">Monday to Saturday, 9:30 am – 6:30 pm IST</p>
        </div>
        <div className="bg-ivory p-7 dark:bg-night-800">
          <p className="cc-kicker">Municipal onboarding</p>
          <p className="cc-serif mt-3 text-[26px] text-ink dark:text-[#f2f5ea]">cities@citycare.in</p>
          <p className="mt-2 text-[12.5px] text-ink-soft dark:text-[#a9b6ac]">
            For city administrators provisioning departments and officers.
          </p>
        </div>
      </div>
      <p className="mt-6 text-[12px] leading-relaxed text-ink-muted dark:text-[#8b9a8e]">
        This deployment is a working platform instance. Email addresses are for demonstration and are not monitored
        inboxes unless configured by the operator.
      </p>
    </Shell>
  );
}

export function Privacy() {
  return (
    <Shell>
      <SectionHeading
        eyebrow="Privacy policy"
        title="What CityCare stores, and why"
        body="CityCare processes civic complaint data. This page describes the data the platform actually stores and the controls that exist in this build."
      />
      <div className="mt-10 border-t border-oat/80 dark:border-night-600">
        {[
          {
            title: "Account data",
            body: "Name, email address, optional phone number, preferred language and city. Passwords are stored as PBKDF2-SHA256 hashes with a per-user salt; the original password is never stored.",
          },
          {
            title: "Report data",
            body: "Description, category, severity, ticket number, coordinates and status history. Reports marked private are only visible to the reporter and to municipal authorities.",
          },
          {
            title: "Location",
            body: "Coordinates are captured only when you use your device location or place a pin. They are stored with the report and shown to the handling department. Public reports show an approximate area, not your identity.",
          },
          {
            title: "Uploaded media",
            body: "Photos, videos and voice notes are stored in object storage with access checks. Media on private reports is not served to other citizens. Files are limited by type and size.",
          },
          {
            title: "Engagement and moderation",
            body: "Upvotes, comments, official remarks and feedback are linked to your account so misuse can be reviewed. Abusive comments are rejected, and administrators can flag reports for review.",
          },
          {
            title: "Audit trail",
            body: "Administrative actions such as assignment, role changes, duplicate merges and status updates are recorded with the actor and time.",
          },
        ].map((item, index) => (
          <section key={item.title} className="grid gap-3 border-b border-oat/80 py-6 sm:grid-cols-[56px_1fr] dark:border-night-600">
            <span className="cc-num text-[12px] text-brass">{String(index + 1).padStart(2, "0")}</span>
            <div>
              <h3 className="cc-serif text-[22px] text-ink dark:text-[#f2f5ea]">{item.title}</h3>
              <p className="mt-1.5 max-w-2xl text-[13.5px] leading-relaxed text-ink-soft dark:text-[#a9b6ac]">{item.body}</p>
            </div>
          </section>
        ))}
      </div>
      <p className="mt-6 text-[12.5px] text-ink-muted dark:text-[#8b9a8e]">
        Data requests and corrections can be sent to the city administrator through the{" "}
        <Link to="/contact" className="cc-link">
          contact page
        </Link>
        .
      </p>
    </Shell>
  );
}
