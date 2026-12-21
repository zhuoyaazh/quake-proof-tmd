export default function SplitHeading({
  children,
  as: Tag = "h2",
  className = "",
}: {
  children: string;
  as?: "h1" | "h2";
  className?: string;
}) {
  return (
    <Tag className={className} data-word-title aria-label={children}>
      <span aria-hidden="true" className="word-title-inner">
        {children.split(" ").map((word, index) => (
          <span className="word-mask" key={`${word}-${index}`}>
            <span className="reveal-word">{word}</span>
          </span>
        ))}
      </span>
    </Tag>
  );
}
