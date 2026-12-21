import { Link } from 'react-router-dom'
import {
  Activity,
  ArrowRight,
  Bot,
  Car,
  CheckCircle2,
  ClipboardList,
  Droplets,
  GitFork,
  IndianRupee,
  Layers,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { DemoNoticeBanner } from '@/components/common/StateFeedback'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { SERVICE_CATEGORIES } from '@/data/mockData'

const SERVICE_ICONS = {
  Traffic: Car,
  Water: Droplets,
  Civic: ClipboardList,
}

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Citizen Submits Report',
    description:
      'Report road, water, or civic issues in under a minute without creating an account or logging in.',
    icon: ClipboardList,
  },
  {
    step: '02',
    title: 'Civic Agent Clusters Duplicates',
    description:
      'AI reads incoming reports, merges duplicate complaints near the same corridor, and tracks report surges.',
    icon: Layers,
  },
  {
    step: '03',
    title: 'Dependency Graph Simulates Impact',
    description:
      'Water and Traffic agents evaluate whether fixing a pipe requires a road closure that stalls civic fleets.',
    icon: GitFork,
  },
  {
    step: '04',
    title: 'Coordinator Suggests Least Harm',
    description:
      'The Coordinator Agent presents clear off-peak plans and cost tradeoffs for human officials to approve.',
    icon: Sparkles,
  },
]

const BENEFITS = [
  {
    title: 'Prevents Secondary Disruptions',
    description:
      'Identifies hidden chains like Water Repair → Road Closure → Traffic Congestion → Delayed Civic Response before crews dig.',
    icon: GitFork,
  },
  {
    title: 'Zero-Barrier Citizen Access',
    description:
      'Residents report issues immediately with optional photo and optional OTP verification—never gated behind signups.',
    icon: ShieldCheck,
  },
  {
    title: 'Human-in-the-Loop Governance',
    description:
      'AI recommendations are clearly separated from approved municipal actions so officials retain final authority.',
    icon: CheckCircle2,
  },
  {
    title: 'Cost-Aware AI Execution',
    description:
      'Tracks token compute spending in ₹ alongside simulated disruption estimates for accountable public-sector AI.',
    icon: IndianRupee,
  },
]

export function LandingPage() {
  return (
    <div className="bg-[#F3F4F6]">
      {/* Hero Section */}
      <section className="border-b border-gray-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-6">
              <Badge variant="teal" className="px-3 py-1">
                <Bot className="h-3.5 w-3.5" />
                Agentic Urban Dependency Engine
              </Badge>

              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-gray-900 leading-[1.12]">
                Fix One Problem{' '}
                <span className="text-[#11796E]">Without Breaking Another.</span>
              </h1>

              <p className="max-w-2xl text-base sm:text-lg text-gray-600 leading-relaxed">
                CASCADE connects Traffic Management, Water Management, and Civic Complaints using
                collaborative AI agents—helping cities resolve infrastructure issues while preventing
                costly chain-reaction disruptions.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                <Button size="lg" asChild>
                  <Link to="/report">
                    Report an Issue
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button variant="mint" size="lg" asChild>
                  <a href="#how-it-works">Explore Platform</a>
                </Button>
                <Button variant="outline" size="lg" asChild>
                  <Link to="/gov/access">Official Control Room</Link>
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs font-medium text-gray-500">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#11796E]" />
                  No citizen account needed
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#11796E]" />
                  Automatic duplicate clustering
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#11796E]" />
                  4 coordinated Gemini agents
                </span>
              </div>
            </div>

            {/* Clean Control-Room Dependency Triad Preview */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-gray-200 bg-[#F3F4F6] p-5 shadow-xs">
                <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#11796E]">
                      Simulated Cascade Prevention
                    </p>
                    <p className="text-sm font-semibold text-gray-900">
                      Sector 14 Dependency Preview
                    </p>
                  </div>
                  <Badge variant="red">Risk Detected</Badge>
                </div>

                <div className="space-y-3">
                  <div className="rounded-xl border border-gray-200 bg-white p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E8F5F2] text-[#11796E]">
                        <Droplets className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-900">Water Main Repair</p>
                        <p className="text-xs text-gray-500">MG Road 400mm valve isolation</p>
                      </div>
                    </div>
                    <Badge variant="teal">Cluster: 14</Badge>
                  </div>

                  <div className="flex items-center justify-center text-xs font-medium text-[#DC2626]">
                    ↓ Requires 2-Lane Road Closure (Daytime Cascade)
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-[#DC2626]/25 bg-[#FEF2F2]/60 p-3">
                      <div className="flex items-center gap-2 text-[#DC2626] font-semibold text-xs">
                        <Car className="h-4 w-4" />
                        Traffic Impact
                      </div>
                      <p className="mt-1 text-xs text-gray-700">+42 min arterial spillover</p>
                    </div>
                    <div className="rounded-xl border border-[#DC2626]/25 bg-[#FEF2F2]/60 p-3">
                      <div className="flex items-center gap-2 text-[#DC2626] font-semibold text-xs">
                        <ClipboardList className="h-4 w-4" />
                        Civic Response
                      </div>
                      <p className="mt-1 text-xs text-gray-700">Sanitation SLA delayed</p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#11796E]/25 bg-[#E8F5F2] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#11796E]">
                        <Sparkles className="h-3.5 w-3.5" />
                        Coordinator AI Plan
                      </span>
                      <span className="text-[11px] font-medium text-[#0D5F56]">Least Harmful</span>
                    </div>
                    <p className="mt-1 text-xs text-gray-800 font-medium">
                      Shift pipeline excavation to Thursday 11:00 PM – 04:00 AM to cut peak disruption
                      and preserve civic service routes.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Three Service Category Cards */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#11796E]">
            Connected Municipal Pillars
          </p>
          <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold text-gray-900">
            Three Urban Services Under One Dependency Model
          </h2>
          <p className="mt-2 text-sm sm:text-base text-gray-600">
            Select any service below to report an issue directly without registration.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          {SERVICE_CATEGORIES.map((service) => {
            const Icon = SERVICE_ICONS[service.id]
            return (
              <Card
                key={service.id}
                className="flex flex-col justify-between hover:border-[#11796E]/40 transition-colors"
              >
                <CardContent className="p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8F5F2] text-[#11796E]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <Badge variant="neutral">Target SLA: {service.responseTarget}</Badge>
                  </div>

                  <div>
                    <h3 className="text-lg font-semibold text-gray-900">{service.name}</h3>
                    <p className="mt-2 text-sm text-gray-600 leading-relaxed">
                      {service.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {service.examples.map((ex) => (
                      <span
                        key={ex}
                        className="rounded-md bg-gray-100 px-2 py-1 text-xs text-gray-700"
                      >
                        {ex}
                      </span>
                    ))}
                  </div>
                </CardContent>

                <div className="border-t border-gray-100 px-6 py-4">
                  <Link
                    to={`/report?category=${service.id}`}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#11796E] hover:text-[#0D5F56]"
                  >
                    Report {service.shortLabel} Issue
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </Card>
            )
          })}
        </div>
      </section>

      {/* How CASCADE Works */}
      <section id="how-it-works" className="border-y border-gray-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#11796E]">
              How CASCADE Works
            </p>
            <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold text-gray-900">
              From Citizen Report to Coordinated Action
            </h2>
            <p className="mt-2 text-sm sm:text-base text-gray-600">
              Four specialized AI agents evaluate cross-department impact before crews block a single
              road.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((item) => {
              const Icon = item.icon
              return (
                <div
                  key={item.step}
                  className="rounded-xl border border-gray-200 bg-[#F3F4F6]/60 p-6 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold tracking-wider text-[#11796E] tabular-nums">
                      STEP {item.step}
                    </span>
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white border border-gray-200 text-[#11796E]">
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  <h3 className="text-base font-semibold text-gray-900">{item.title}</h3>
                  <p className="text-sm text-gray-600 leading-relaxed">{item.description}</p>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* Platform Benefits + About */}
      <section id="about" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 items-start">
          <div className="lg:col-span-4 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#11796E]">
              About CASCADE
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900">
              Built for Real Municipal Coordination
            </h2>
            <p className="text-sm sm:text-base text-gray-600 leading-relaxed">
              Urban departments often act in silos. Fixing a water pipe breaks traffic flow; traffic
              gridlock delays civic services. CASCADE surfaces these dependencies clearly so city
              officials approve the least disruptive sequence.
            </p>
            <div className="pt-2">
              <Button variant="outline" asChild>
                <Link to="/gov/access">Open Government Dashboard</Link>
              </Button>
            </div>
          </div>

          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-5">
            {BENEFITS.map((benefit) => {
              const Icon = benefit.icon
              return (
                <Card key={benefit.title}>
                  <CardContent className="p-5 flex items-start gap-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#E8F5F2] text-[#11796E]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-gray-900">{benefit.title}</h3>
                      <p className="mt-1 text-sm text-gray-600 leading-relaxed">
                        {benefit.description}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>
      </section>

      {/* Statistics Section (Clearly marked Simulated Demo Baseline) */}
      <section className="border-t border-gray-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-gray-900">
                Simulated Platform Demonstration Metrics
              </h2>
              <p className="text-sm text-gray-500">
                Illustrative scenario figures showing how CASCADE models urban operations.
              </p>
            </div>
            <Badge variant="teal">
              <Activity className="h-3.5 w-3.5" />
              Simulated Demo Baseline
            </Badge>
          </div>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-gray-200 bg-[#F3F4F6]/60 p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
                Connected Services
              </p>
              <p className="mt-2 text-3xl font-bold text-[#11796E] tabular-nums">3</p>
              <p className="mt-1 text-xs text-gray-600">Traffic, Water &amp; Civic Complaints</p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-[#F3F4F6]/60 p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
                AI Agents Active
              </p>
              <p className="mt-2 text-3xl font-bold text-gray-900 tabular-nums">4</p>
              <p className="mt-1 text-xs text-gray-600">Civic, Water, Traffic &amp; Coordinator</p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-[#F3F4F6]/60 p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
                Modeled Delay Reduction
              </p>
              <p className="mt-2 text-3xl font-bold text-[#11796E] tabular-nums">~74%</p>
              <p className="mt-1 text-xs text-gray-600">Simulated off-peak repair scenario</p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-[#F3F4F6]/60 p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
                Signup Required
              </p>
              <p className="mt-2 text-3xl font-bold text-gray-900 tabular-nums">0</p>
              <p className="mt-1 text-xs text-gray-600">Instant citizen reporting portal</p>
            </div>
          </div>

          <DemoNoticeBanner text="Simulated Demonstration Notice: Displayed performance benchmarks reflect modeled prototype scenarios and are not live municipal telemetry." />
        </div>
      </section>
    </div>
  )
}
