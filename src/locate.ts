/** Pozycja cytatu w dokumencie: najpierw dokładnie, potem z luźnymi odstępami i cudzysłowami. */
export function locate(doc: string, quote: string): { from: number; to: number } | null {
  const exact = doc.indexOf(quote);
  if (exact >= 0) return { from: exact, to: exact + quote.length };
  const pattern = quote.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\s+/g, "\\s+").replace(/["„”“'’‘]/g, "[\"„”“'’‘]").replace(/[-–—]/g, "[-–—]");
  try {
    const m = new RegExp(pattern, "i").exec(doc);
    if (m) return { from: m.index, to: m.index + m[0].length };
  } catch { /* dziwny cytat — próbujemy niżej */ }
  return locatePlain(doc, quote);
}

/** Cytat bez znaczników Markdown (czytelnik zaznacza gotową stronę, a w pliku jest np. **słowo** albo [link](adres)). */
function locatePlain(doc: string, quote: string): { from: number; to: number } | null {
  const plain = (s: string) => {
    let out = "";
    const at: number[] = [];
    // adres linku, cel [[celu|etykiety]], znaczniki, cudzysłowy i odstępy nie biorą udziału w porównaniu
    const skip = /\]\([^)\s]*\)|\[\[[^[\]|\n]*\||^[ \t]*(?:[-+]|\d+\.)[ \t]|[*_~=`#>[\]"„”“'’‘\s]/gm;
    let i = 0;
    const add = (to: number) => { for (; i < to; i++) { out += s.charAt(i).toLowerCase().charAt(0); at.push(i); } };
    for (const m of s.matchAll(skip)) { add(m.index); i = m.index + m[0].length; }
    add(s.length);
    return { out, at };
  };
  const q = plain(quote).out;
  if (q.length < 3) return null;
  const d = plain(doc), i = d.out.indexOf(q);
  return i < 0 ? null : { from: d.at[i]!, to: d.at[i + q.length - 1]! + 1 };
}
