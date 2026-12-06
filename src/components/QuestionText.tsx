// Renders question/explanation text: keeps line breaks, and shows ```fenced``` parts as code blocks.
export function splitFences(text: string): { code: boolean; value: string }[] {
  // Odd indexes after the split are the code captured between fences.
  return text
    .split(/```[a-zA-Z]*\n?([\s\S]*?)\n?```/)
    .map((value, i) => ({ code: i % 2 === 1, value: i % 2 === 1 ? value : value.trim() }))
    .filter((p) => p.code || p.value.length > 0)
}

export default function QuestionText({ text, className = '' }: { text: string; className?: string }) {
  return (
    <div className={className}>
      {splitFences(text).map((p, i) =>
        p.code ? (
          <pre
            key={i}
            className="my-2 p-3 rounded-xl bg-slate-900 text-slate-100 text-sm font-mono font-normal leading-snug overflow-x-auto whitespace-pre text-left"
          >
            {p.value}
          </pre>
        ) : (
          <p key={i} className="whitespace-pre-wrap">{p.value}</p>
        )
      )}
    </div>
  )
}
