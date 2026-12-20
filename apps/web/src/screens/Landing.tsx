/**
 * Public landing page at "/" (hackathon entry): hero with the explore button, then what
 * the project does, the problem and who it is for, how it works, and how it uses AWS
 * (services and AWS open source). The app itself starts at /shaadiyan.
 */
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { Toran, MandalaCorner, GotaBorder, Rangoli, Diya, Dhol, Shehnai, Kalash } from "@/ui/motifs";
import { Avatar, type AvatarKey } from "@/ui/Avatar";
import { useUiStore } from "@/store/uiStore";

const REPO = "https://github.com/riddhimachat18/Kaun-Kahan-Baithega";

const CAST: { a: AvatarKey; line: string; stressed?: boolean }[] = [
  { a: "mummy", line: "Sharma ji ko Gupta ji se door bithana!" },
  { a: "dadi", line: "Mujhe heater ke paas chahiye" },
  { a: "papa", line: "DJ ke paas mat bithana", stressed: true },
  { a: "ladki", line: "Pinky mere saath baithegi" },
];

const STEPS = [
  { icon: "🎙", title: "Tell the gossip", body: "Record or type what the family says, in Hinglish, Hindi or English. \u201cNani ko heater ke paas bithana\u201d becomes a warm-seat rule for Nani." },
  { icon: "🗺", title: "Draw the hall", body: "Upload the floor plan the venue sent, place tables, heaters, the DJ, the stage and doors. Every table gets a warmth and noise score." },
  { icon: "🪄", title: "Seat everyone", body: "One click seats every guest, for every function, keeping families together and feuding uncles apart." },
  { icon: "😰", title: "Spot the clashes", body: "When two wishes can't both come true, a stressed chibi pops up with the exact rules in conflict and the fixes to choose from." },
  { icon: "⏰", title: "Handle late RSVPs", body: "Bua's family confirms the night before? The plan repairs itself with the fewest possible moves, and shows exactly who moved." },
  { icon: "📲", title: "Tell the guests", body: "WhatsApp messages with each guest's table, a printable seating chart, table cards and a CSV for the caterer." },
];

const SERVICES: { name: string; icon: string; role: string }[] = [
  { name: "Amazon Bedrock (Amazon Nova)", icon: "🧠", role: "Reads Hinglish gossip and turns it into structured seating rules through the Converse API with tool use, so the output is strict JSON." },
  { name: "Amazon Transcribe", icon: "🎙", role: "Turns voice notes from the family (hi-IN and en-IN) into text before Bedrock reads them." },
  { name: "AWS Lambda", icon: "λ", role: "Runs the whole backend: the API, gossip parsing, the pre-check, the seating solver and exports, on Python 3.12 (arm64)." },
  { name: "Amazon ECR", icon: "📦", role: "Stores the container images for the solver and export Lambdas, which bundle Google OR-Tools." },
  { name: "AWS Step Functions", icon: "🔀", role: "Two workflows: kkb-gossip (transcribe → parse → save rules) and kkb-solve (pre-check → CP-SAT solve → save plan or raise clashes)." },
  { name: "Amazon API Gateway", icon: "🚪", role: "HTTP API in front of every route the app calls, with a Cognito JWT authorizer." },
  { name: "Amazon DynamoDB", icon: "🗄", role: "One on-demand table (kkb-main) holds weddings, guests, families, rules, layouts, plans and clashes." },
  { name: "Amazon S3", icon: "🪣", role: "Stores voice notes, solver job inputs and outputs, and exported seating charts." },
  { name: "Amazon Cognito", icon: "🔐", role: "Sign-in for planners; every wedding belongs to its owner." },
  { name: "AWS Amplify Hosting", icon: "🌐", role: "Hosts this site." },
  { name: "Amazon CloudWatch", icon: "📈", role: "Logs for every function, plus alarms on solver errors and API 5xx responses." },
  { name: "AWS CloudFormation", icon: "🏗", role: "The CDK app synthesises to a CloudFormation stack, so the whole backend deploys and rolls back as one unit." },
  { name: "AWS IAM", icon: "🛡", role: "Least-privilege roles for each Lambda and state machine." },
  { name: "AWS Budgets", icon: "💰", role: "A monthly cost budget with alerts, created with the stack." },
];

const OPEN_SOURCE: { name: string; role: string }[] = [
  { name: "AWS Cloud Development Kit (CDK)", role: "The entire backend (tables, functions, workflows, API, auth, alarms) is defined in TypeScript with aws-cdk-lib and deployed with the CDK CLI." },
  { name: "AWS SDK for Python (Boto3)", role: "Every Lambda talks to DynamoDB, S3, Bedrock and Step Functions through Boto3." },
  { name: "AWS Lambda base images", role: "The solver and export functions are built on the open-source Lambda Python base image (public.ecr.aws/lambda/python) with the runtime interface client." },
];

const fade = { initial: { opacity: 0, y: 18 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: "-60px" }, transition: { duration: 0.45 } };

export function Landing() {
  const lastRoute = useUiStore((s) => s.lastRoute);
  const appHref = lastRoute && lastRoute !== "/" ? lastRoute : "/shaadiyan";

  return (
    <div className="kkb-carpet min-h-screen overflow-x-hidden">
      <Toran />

      {/* ---------------------------------------------------------------- hero */}
      <header className="relative mx-auto max-w-6xl px-6 pb-16 pt-6 text-center md:pt-10">
        <p className="mx-auto inline-flex items-center gap-2 rounded-full border border-gold-500/60 bg-velvet-900/50 px-4 py-1 text-xs font-semibold uppercase tracking-widest text-gold-300">
          <Kalash size={16} /> Amazon WinterHacks 2026 · Built on AWS
        </p>
        <h1 className="mt-5 font-display text-[44px] leading-tight text-gold-300 md:text-[72px]">Kaun Kahan Baithega?</h1>
        <p lang="hi" className="font-quirky text-q2 text-marigold-500 md:text-q1">कौन कहाँ बैठेगा?</p>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-cream-100 md:text-xl">
          The seating planner for Indian weddings. Turn family gossip into seating rules, seat hundreds of guests across every
          function in one click, and fix the plan in seconds when the RSVPs change.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link to={appHref} className="kkb-focus group relative inline-flex items-center gap-2 rounded-full bg-gold-500 px-8 py-3.5 font-quirky text-q3 text-ink-900 shadow-pill transition hover:-translate-y-0.5 hover:bg-gold-300">
            Explore the app <span className="transition group-hover:translate-x-1">→</span>
          </Link>
          <a href="#aws" className="kkb-focus rounded-full border border-gold-500 px-6 py-3 font-semibold text-gold-300 hover:bg-velvet-900/40">
            How we used AWS
          </a>
        </div>
        <p className="mt-3 text-xs text-gold-300/80">Runs with a ready-made demo wedding, “Riya ki Shaadi”. No sign-up needed.</p>

        {/* chibi family */}
        <div className="relative mx-auto mt-14 flex max-w-4xl flex-wrap items-end justify-center gap-6 md:gap-10" aria-hidden="true">
          <div className="pointer-events-none absolute left-1/2 top-[62%] -z-0 -translate-x-1/2 -translate-y-1/2 opacity-25"><Rangoli size={280} spin /></div>
          {CAST.map((c, i) => (
            <motion.div key={c.a} className="relative z-10 flex w-40 flex-col items-center gap-2"
              initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.25 }}>
              <span className="relative w-full rounded-2xl border border-gold-500 bg-cream-100 px-3 py-2 font-hand text-sm leading-snug text-ink-900 shadow-pill after:absolute after:left-1/2 after:top-full after:-ml-1.5 after:border-[6px] after:border-transparent after:border-t-gold-500 after:content-['']">
                {c.line}
              </span>
              <motion.div animate={{ y: [0, -5, 0] }} transition={{ repeat: Infinity, duration: 1.8, delay: i * 0.3 }}>
                <Avatar avatar={c.a} name={c.a} size={96} ring="both" expression={c.stressed ? "stressed" : "happy"} />
              </motion.div>
            </motion.div>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-20 px-6 pb-20">
        {/* ---------------------------------------------------------------- what it does */}
        <motion.section {...fade} className="kkb-card relative p-8 md:p-10">
          <MandalaCorner pos="tl" /><MandalaCorner pos="br" />
          <SectionTitle eyebrow="What does it do?" title="A seating chart that understands the family" />
          <div className="mt-6 grid gap-8 md:grid-cols-2">
            <div className="space-y-4 text-body text-ink-900">
              <p>
                <b>Kaun Kahan Baithega</b> plans the seating for every function of an Indian wedding: Haldi, Mehendi, Sangeet, the
                Shaadi and the Reception. Planners add the guest list and draw each venue's hall on top of the floor plan the venue
                sends. Then they tell the app what the family says, the way the family says it.
              </p>
              <p>
                “Sharma uncle ko Gupta ji se door rakhna, 2019 se baat band hai.” “Nani ke ghutne kharab hain, heater ke paas.”
                “Bachche apni mummy ke saath hi baithenge.” The app turns each sentence into a rule, matches the names to real
                guests, and asks only when it is unsure (“Which Gupta ji?”).
              </p>
              <p>
                A constraint solver then seats everyone at once. Hard rules are never broken. Soft wishes are met as far as
                possible. Warm seats go to the elders, quiet tables stay away from the DJ, and wheelchair users sit near the ramp.
              </p>
            </div>
            <div className="space-y-4">
              <Fact k="96" v="guests in the demo wedding, across 3 functions" />
              <Fact k="18" v="family rules, most of them spoken in Hinglish" />
              <Fact k="1 click" v="to seat everyone, with a score for how many wishes came true" />
              <Fact k="3 tables" v="changed when a late family is added; everyone already told keeps their seat" />
            </div>
          </div>
        </motion.section>

        {/* ---------------------------------------------------------------- problem */}
        <motion.section {...fade} className="grid gap-6 md:grid-cols-2">
          <div className="kkb-card relative p-8">
            <SectionTitle eyebrow="The problem" title="Seating is the hardest part of the wedding" />
            <ul className="mt-5 space-y-3 text-body text-ink-900">
              <Li>An Indian wedding has 200 to 1,000 guests and four or five functions, each in a different hall.</Li>
              <Li>The real rules live in people's heads: who isn't speaking to whom, who needs warmth in a December lawn, which kids must sit with their mothers.</Li>
              <Li>Charts are still made on paper or spreadsheets, over many late nights, and one late RSVP undoes hours of work.</Li>
              <Li>Every move risks a new fight, and the guests who were already told their table get moved again.</Li>
            </ul>
          </div>
          <div className="kkb-card relative p-8">
            <SectionTitle eyebrow="Who it's for" title="Families, planners and venues" />
            <ul className="mt-5 space-y-3 text-body text-ink-900">
              <Li><b>Families</b> planning their own wedding, often the bride, groom or a sibling holding the spreadsheet.</Li>
              <Li><b>Wedding planners</b> running several weddings at once, who need a repeatable way to seat each one.</Li>
              <Li><b>Banquet halls and caterers</b> who need the final chart, table cards and head counts per table.</Li>
              <Li>It speaks the way Indian families speak: Hinglish first, with an English switch.</Li>
            </ul>
          </div>
        </motion.section>

        {/* ---------------------------------------------------------------- how it works */}
        <motion.section {...fade}>
          <SectionTitle eyebrow="How it works" title="From gup-shup to a finished chart" light />
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <div key={s.title} className="kkb-card-flat relative p-6">
                <span className="kkb-num absolute right-4 top-3 font-display text-h2 text-gold-500/40">{i + 1}</span>
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gold-500 text-2xl shadow-pill">{s.icon}</span>
                <h3 className="mt-4 font-display text-q3 text-ink-900">{s.title}</h3>
                <p className="mt-2 text-sm text-ink-600">{s.body}</p>
              </div>
            ))}
          </div>
        </motion.section>

        {/* ---------------------------------------------------------------- AWS */}
        <section id="aws" className="scroll-mt-8 space-y-8">
          <motion.div {...fade}>
            <SectionTitle eyebrow="How did we use AWS?" title="Serverless from the first tap to the final chart" light />
            <p className="mx-auto mt-4 max-w-3xl text-center text-cream-100">
              Every part of Kaun Kahan Baithega runs on AWS. The app talks to an API Gateway HTTP API backed by Lambda. Gossip
              flows through Transcribe and Bedrock in a Step Functions workflow; seating runs Google OR-Tools inside a container
              Lambda in a second workflow; everything is stored in DynamoDB and S3, and the whole stack is written with the AWS CDK.
            </p>
          </motion.div>

          {/* architecture */}
          <motion.div {...fade} className="kkb-card relative overflow-hidden p-6 md:p-8">
            <GotaBorder edge="bottom" />
            <h3 className="font-display text-q3 text-ink-900">Architecture</h3>
            <div className="mt-5 grid items-center gap-3 text-sm md:grid-cols-[1fr_auto_1fr_auto_1.4fr]">
              <Node title="Planner's browser" sub="React app on AWS Amplify Hosting" />
              <Arrow />
              <Node title="Amazon API Gateway" sub="HTTP API + Amazon Cognito JWT" />
              <Arrow />
              <div className="grid gap-3">
                <Node title="AWS Lambda · API" sub="routes, versioning, idempotency → Amazon DynamoDB" />
                <Node title="AWS Step Functions · kkb-gossip" sub="Amazon S3 voice note → Amazon Transcribe → Amazon Bedrock (Nova) → rules" />
                <Node title="AWS Step Functions · kkb-solve" sub="pre-check → OR-Tools CP-SAT on Lambda (image in Amazon ECR) → plan or clashes" />
              </div>
            </div>
            <p className="mt-4 text-xs text-ink-600">Region ap-south-1 (Mumbai). Logs and alarms in Amazon CloudWatch; costs tracked with AWS Budgets.</p>
          </motion.div>

          {/* services */}
          <motion.div {...fade}>
            <h3 className="text-center font-display text-h2 text-gold-300">AWS services</h3>
            <div className="mt-6 flex flex-wrap justify-center gap-4">
              {SERVICES.map((s) => (
                <div key={s.name} className="kkb-card-flat flex w-full gap-4 p-5 sm:w-[calc(50%-0.5rem)] lg:w-[calc(33.333%-0.75rem)]">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-gold-500 bg-cream-100 text-xl font-bold text-ink-900">{s.icon}</span>
                  <div>
                    <h4 className="font-bold text-ink-900">{s.name}</h4>
                    <p className="mt-1 text-sm text-ink-600">{s.role}</p>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>

          {/* open source */}
          <motion.div {...fade} className="kkb-card relative p-8">
            <MandalaCorner pos="tr" />
            <h3 className="font-display text-h2 text-ink-900">AWS open source</h3>
            <div className="mt-5 grid gap-4 md:grid-cols-3">
              {OPEN_SOURCE.map((o) => (
                <div key={o.name} className="rounded-input border border-gold-500/50 bg-cream-100 p-4">
                  <h4 className="font-bold text-ink-900">{o.name}</h4>
                  <p className="mt-1 text-sm text-ink-600">{o.role}</p>
                </div>
              ))}
            </div>
            <p className="mt-5 text-sm text-ink-600">
              Built with <b className="text-ink-900">Kiro</b>, AWS's agentic IDE, using spec files and steering rules kept in the repository.
            </p>
          </motion.div>
        </section>

        {/* ---------------------------------------------------------------- CTA */}
        <motion.section {...fade} className="text-center">
          <div className="flex items-center justify-center gap-4 text-gold-300" aria-hidden="true"><Dhol size={40} /><Diya size={40} /><Shehnai size={40} /></div>
          <h2 className="mt-4 font-display text-h1 text-gold-300">Shaadi pakki. Ab seating bhi.</h2>
          <p className="mt-2 text-cream-100">Open the demo wedding and press “Sabko bithao”.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to={appHref} className="kkb-focus rounded-full bg-gold-500 px-8 py-3.5 font-quirky text-q3 text-ink-900 shadow-pill hover:bg-gold-300">Explore the app →</Link>
            <a href={REPO} target="_blank" rel="noreferrer" className="kkb-focus rounded-full border border-gold-500 px-6 py-3 font-semibold text-gold-300 hover:bg-velvet-900/40">GitHub repository</a>
          </div>
        </motion.section>
      </main>

      <footer className="border-t border-gold-500/30 px-6 py-6 text-center text-xs text-gold-300/80">
        Kaun Kahan Baithega · Amazon WinterHacks 2026 · Chibis and motifs are original artwork · Music from Pixabay and the YouTube Audio Library
      </footer>
    </div>
  );
}

function SectionTitle({ eyebrow, title, light }: { eyebrow: string; title: string; light?: boolean }) {
  return (
    <div className={light ? "text-center" : ""}>
      <p className={`text-xs font-bold uppercase tracking-[0.2em] ${light ? "text-marigold-500" : "text-gold-700"}`}>{eyebrow}</p>
      <h2 className={`mt-1 font-display text-h2 md:text-h1 ${light ? "text-gold-300" : "text-ink-900"}`}>{title}</h2>
    </div>
  );
}
function Li({ children }: { children: React.ReactNode }) {
  return <li className="flex gap-3"><span className="mt-2 h-2 w-2 shrink-0 rotate-45 bg-gold-500" />{<span>{children}</span>}</li>;
}
function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline gap-4 rounded-input border border-gold-500/50 bg-cream-100 px-5 py-4">
      <b className="kkb-num shrink-0 font-display text-h2 text-velvet-600">{k}</b>
      <span className="text-sm text-ink-900">{v}</span>
    </div>
  );
}
function Node({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="rounded-input border-2 border-gold-500 bg-cream-100 px-4 py-3">
      <p className="font-bold text-ink-900">{title}</p>
      <p className="text-xs text-ink-600">{sub}</p>
    </div>
  );
}
function Arrow() {
  return <div className="hidden items-center justify-center text-2xl text-gold-700 md:flex" aria-hidden="true">→</div>;
}
