import katex from 'katex';

interface MathTextProps {
  text: string;
  className?: string;
}

/**
 * Safely renders inline ($...$) and block ($$...$$) LaTeX equations via KaTeX
 * while keeping surrounding prose escaped via React nodes (no raw untrusted HTML injection).
 */
export function MathText({ text, className = '' }: MathTextProps) {
  if (!text) return null;

  const segments = text.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g);

  return (
    <span className={className}>
      {segments.map((seg, index) => {
        if (seg.startsWith('$$') && seg.endsWith('$$')) {
          const expr = seg.slice(2, -2).trim();
          try {
            const html = katex.renderToString(expr, {
              displayMode: true,
              throwOnError: false,
              strict: false,
            });
            return (
              <span
                key={index}
                className="block my-2 overflow-x-auto"
                dangerouslySetInnerHTML={{ __html: html }}
              />
            );
          } catch {
            return <code key={index} className="font-mono text-sm">{expr}</code>;
          }
        }

        if (seg.startsWith('$') && seg.endsWith('$') && seg.length > 2) {
          const expr = seg.slice(1, -1).trim();
          try {
            const html = katex.renderToString(expr, {
              displayMode: false,
              throwOnError: false,
              strict: false,
            });
            return <span key={index} dangerouslySetInnerHTML={{ __html: html }} />;
          } catch {
            return <code key={index} className="font-mono text-sm">{expr}</code>;
          }
        }

        return <span key={index} className="whitespace-pre-wrap">{seg}</span>;
      })}
    </span>
  );
}
