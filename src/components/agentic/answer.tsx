// Renders the coordinator's answer: paragraphs, bullet/numbered lists, **bold** and simple tables.
// Built as React elements (no HTML injection): the answer text is model output.

function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong> : part.replace(/`/g, ""),
  );
}

const cells = (row: string) => row.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

export function Answer({ text }: { text: string }) {
  const lines = text.split("\n");
  const out: React.ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (line.trim().startsWith("|")) {
      const rows: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(lines[i++]);
      const body = rows.filter((r) => !/^\s*\|?\s*:?-{2,}/.test(r));
      const [head, ...rest] = body;
      out.push(
        <div key={out.length} className="overflow-x-auto rounded-lg border border-ag-line">
          <table className="w-full border-collapse text-left text-[14px]">
            <thead className="bg-ag-sunken"><tr>{cells(head).map((c, j) => <th key={j} className="px-3 py-2 font-semibold">{inline(c)}</th>)}</tr></thead>
            <tbody>{rest.map((r, k) => <tr key={k} className="border-t border-ag-line">{cells(r).map((c, j) => <td key={j} className="px-3 py-2">{inline(c)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^\s*([-*•]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*•]|\d+\.)\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*•]|\d+\.)\s+/, ""));
      const L = ordered ? "ol" : "ul";
      out.push(<L key={out.length} className={`flex flex-col gap-1 pl-5 ${ordered ? "list-decimal" : "list-disc"}`}>{items.map((t, k) => <li key={k}>{inline(t)}</li>)}</L>);
      continue;
    }
    const h = line.match(/^#{1,4}\s+(.*)/);
    out.push(h ? <h3 key={out.length} className="text-[16px] font-semibold">{inline(h[1])}</h3> : <p key={out.length}>{inline(line)}</p>);
    i++;
  }
  return <div className="flex flex-col gap-3 text-[15px] leading-relaxed">{out}</div>;
}
