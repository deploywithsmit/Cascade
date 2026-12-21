import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { formatINR } from '@/utils/formatters'

// Strict monochrome/teal/mint palette matching CASCADE design system
const PIE_COLORS = ['#11796E', '#239689', '#4FB3A8', '#6B7280']

export function AgentSpendingBarChart({ data }) {
  return (
    <Card>
      <CardHeader className="border-b border-gray-100">
        <CardTitle>Agent-Wise Compute Spending (₹)</CardTitle>
        <CardDescription>Simulated daily compute allocation per Gemini agent</CardDescription>
      </CardHeader>
      <CardContent className="p-5">
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
              <XAxis dataKey="agent" tick={{ fontSize: 11, fill: '#4B5563' }} />
              <YAxis
                tick={{ fontSize: 11, fill: '#4B5563' }}
                tickFormatter={(v) => `₹${v}`}
              />
              <Tooltip
                formatter={(value) => [formatINR(value), 'Compute Spend (Est.)']}
                contentStyle={{ borderRadius: '8px', border: '1px solid #E5E7EB', fontSize: '12px' }}
              />
              <Bar dataKey="spending" fill="#11796E" radius={[6, 6, 0, 0]} maxBarSize={48} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  )
}

export function DailySpendingLineChart({ data }) {
  return (
    <Card>
      <CardHeader className="border-b border-gray-100">
        <CardTitle>Daily Compute Spending Trend (₹)</CardTitle>
        <CardDescription>7-day simulated AI inference spend across all municipal tasks</CardDescription>
      </CardHeader>
      <CardContent className="p-5">
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#4B5563' }} />
              <YAxis
                tick={{ fontSize: 11, fill: '#4B5563' }}
                tickFormatter={(v) => `₹${v}`}
              />
              <Tooltip
                formatter={(value) => [formatINR(value), 'Daily Spend (Est.)']}
                contentStyle={{ borderRadius: '8px', border: '1px solid #E5E7EB', fontSize: '12px' }}
              />
              <Line
                type="monotone"
                dataKey="spend"
                stroke="#11796E"
                strokeWidth={2.5}
                dot={{ r: 4, fill: '#11796E', strokeWidth: 2, stroke: '#FFFFFF' }}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  )
}

export function SpendingVsDamageChart({ data }) {
  return (
    <Card>
      <CardHeader className="border-b border-gray-100">
        <CardTitle>Compute Spend vs. Estimated Damage Prevented</CardTitle>
        <CardDescription>
          Simulated demo model comparing AI cost against modeled disruption avoidance (in ₹)
        </CardDescription>
      </CardHeader>
      <CardContent className="p-5">
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#4B5563' }} />
              <YAxis
                yAxisId="left"
                tick={{ fontSize: 11, fill: '#6B7280' }}
                tickFormatter={(v) => `₹${v}`}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                tick={{ fontSize: 11, fill: '#11796E' }}
                tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
              />
              <Tooltip
                formatter={(value, name) => [
                  formatINR(value),
                  name === 'spend'
                    ? 'Compute Cost (Simulated)'
                    : 'Est. Damage Prevented (Simulated)',
                ]}
                contentStyle={{ borderRadius: '8px', border: '1px solid #E5E7EB', fontSize: '12px' }}
              />
              <Legend
                formatter={(val) =>
                  val === 'spend'
                    ? 'Compute Spend (₹)'
                    : 'Estimated Damage Prevented (Simulated ₹)'
                }
                wrapperStyle={{ fontSize: '11px' }}
              />
              <Bar yAxisId="left" dataKey="spend" fill="#6B7280" radius={[4, 4, 0, 0]} />
              <Bar
                yAxisId="right"
                dataKey="damagePreventedEstimate"
                fill="#11796E"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  )
}

export function AgentDistributionChart({ data }) {
  return (
    <Card>
      <CardHeader className="border-b border-gray-100">
        <CardTitle>Agent Cost Distribution</CardTitle>
        <CardDescription>Share of compute spend by agent specialization</CardDescription>
      </CardHeader>
      <CardContent className="p-5">
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey="spending"
                nameKey="agent"
                cx="50%"
                cy="50%"
                innerRadius={52}
                outerRadius={82}
                paddingAngle={3}
              >
                {data.map((_, index) => (
                  <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value, name) => [formatINR(value), name]}
                contentStyle={{ borderRadius: '8px', border: '1px solid #E5E7EB', fontSize: '12px' }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  )
}
