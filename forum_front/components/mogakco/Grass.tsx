'use client'

interface GrassProps {
  /** 오래된 날부터 하루도 빠짐없이 ("YYYY-MM-DD", 그날 끝낸 활동 수) */
  days: { date: string; count: number }[]
  /** 스크린 리더용 요약 */
  label: string
}

const LEVELS = ['bg-gray-200', 'bg-green-300', 'bg-green-500', 'bg-green-700']
const level = (count: number) => LEVELS[Math.min(count, LEVELS.length - 1)]
const WEEKDAYS = ['', '월', '', '수', '', '금', '']

// "YYYY-MM-DD"를 그 지역 날짜로 읽는다 (new Date(문자열)은 UTC로 읽어 요일이 밀릴 수 있다).
const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** GitHub식 잔디: 열 하나가 한 주(일~토), 위에 월, 왼쪽에 요일 */
export default function Grass({ days, label }: GrassProps) {
  if (days.length === 0) return null
  const offset = parse(days[0].date).getDay()
  const cells: ({ date: string; count: number } | null)[] = [...Array(offset).fill(null), ...days]
  const weeks: (typeof cells)[] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))

  // 주의 첫 날짜 기준으로 달이 바뀌는 열에 월 이름을 단다. 첫 열 이름이 다음 이름과 너무 붙으면 뺀다.
  const labels: Record<number, string> = {}
  let prevMonth = -1
  weeks.forEach((week, w) => {
    const firstDay = week.find((c) => c !== null)
    if (!firstDay) return
    const month = parse(firstDay.date).getMonth()
    if (month !== prevMonth) labels[w] = `${month + 1}월`
    prevMonth = month
  })
  const labeled = Object.keys(labels).map(Number)
  if (labeled.length > 1 && labeled[1] - labeled[0] < 3) delete labels[labeled[0]]

  return (
    <figure className="inline-flex flex-col gap-1 text-[10px] leading-3 text-gray-500" role="img" aria-label={label}>
      <div className="grid gap-1 ml-5" style={{ gridTemplateColumns: `repeat(${weeks.length}, 0.75rem)` }} aria-hidden="true">
        {weeks.map((_, w) => (
          <span key={w} className="h-3 whitespace-nowrap">
            {labels[w] ?? ''}
          </span>
        ))}
      </div>
      <div className="flex gap-1" aria-hidden="true">
        <div className="grid grid-rows-7 gap-1 w-4">
          {WEEKDAYS.map((t, i) => (
            <span key={i} className="h-3">
              {t}
            </span>
          ))}
        </div>
        <div className="grid grid-flow-col grid-rows-7 gap-1">
          {cells.map((c, i) =>
            c ? (
              <span
                key={c.date}
                title={`${parse(c.date).getMonth() + 1}월 ${parse(c.date).getDate()}일: ${c.count}개`}
                className={`w-3 h-3 rounded-sm ${level(c.count)}`}
              />
            ) : (
              <span key={`pad-${i}`} className="w-3 h-3" />
            ),
          )}
        </div>
      </div>
      <div className="flex items-center justify-end gap-1 mt-1" aria-hidden="true">
        적음
        {LEVELS.map((cls) => (
          <span key={cls} className={`w-3 h-3 rounded-sm ${cls}`} />
        ))}
        많음
      </div>
    </figure>
  )
}
