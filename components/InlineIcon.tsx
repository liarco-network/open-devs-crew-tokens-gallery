// Only bundled SVG assets are accepted. Preserve their original viewBox and CSS inheritance.
export default function InlineIcon({ markup }: { markup: string }) {
  const svg = markup.slice(markup.indexOf('<svg'));
  const viewBox = svg.match(/viewBox="([^"]+)"/)?.[1];
  return (
    <svg
      aria-hidden="true"
      viewBox={viewBox}
      dangerouslySetInnerHTML={{ __html: svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>')) }}
    />
  );
}
