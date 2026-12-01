import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from 'recharts';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import { formatDayLabel, formatPercent } from '../../format';

const formatHour = (hour: number | string) => `${String(hour).padStart(2, '0')}h`;

// Past this, the shares written over the bars run into each other; the tooltip keeps them.
const LABELLED_BARS = 12;

const CHART_CONFIG: ChartConfig = {
  liked: { label: 'Ont aimé', color: 'hsl(var(--color-success))' },
  rest: { label: "N'ont pas aimé", color: 'hsl(var(--color-error) / 0.45)' },
};

interface Point {
  date?: string;
  hour?: number;
  votes: number;
  liked: number;
}

export function SatisfactionTrendChart({
  series,
  granularity = 'day',
}: {
  series: Point[];
  granularity?: 'hour' | 'day' | 'week';
}) {
  const byHour = granularity === 'hour';
  const data = series.map((point) => ({
    ...point,
    rest: point.votes - point.liked,
    share: point.votes ? formatPercent(point.liked / point.votes) : '',
  }));
  const tick = (value: number | string) =>
    byHour ? formatHour(value) : formatDayLabel(String(value));
  return (
    <ChartContainer config={CHART_CONFIG} className="h-[200px] w-full">
      <BarChart data={data} margin={{ left: 4, right: 8, top: 18 }}>
        <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
        <XAxis
          dataKey={byHour ? 'hour' : 'date'}
          tickFormatter={tick}
          tickLine={false}
          axisLine={false}
          minTickGap={byHour ? 12 : 20}
          tick={{ fontSize: 10 }}
        />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 10 }} />
        <ChartTooltip
          content={
            <ChartTooltipContent
              labelClassName="mb-1.5 border-b border-border pb-1.5"
              labelFormatter={(label, items) => {
                const point = items?.[0]?.payload as Point | undefined;
                if (byHour) return formatHour(point?.hour ?? 0);
                const day = formatDayLabel(String(point?.date ?? label));
                return granularity === 'week' ? `Semaine du ${day}` : day;
              }}
            />
          }
        />
        <Bar dataKey="liked" stackId="votes" fill="var(--color-liked)" />
        <Bar dataKey="rest" stackId="votes" fill="var(--color-rest)" radius={[4, 4, 0, 0]}>
          {data.length <= LABELLED_BARS && (
            <LabelList dataKey="share" position="top" className="fill-foreground" fontSize={10} />
          )}
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}
