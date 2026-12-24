// The comic-book shout. Used only for the title and for a real objection.
const points = Array.from({ length: 36 }, (_, i) => {
  const angle = (i / 36) * Math.PI * 2;
  const r = i % 2 ? 0.8 : [1, 0.93, 0.98][(i / 2) % 3];
  return `${50 + 50 * r * Math.cos(angle)},${50 + 50 * r * Math.sin(angle)}`;
}).join(' ');

export default function Burst({ children, as: Tag = 'h1' }) {
  return (
    <div className="burst">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon points={points} /></svg>
      <Tag>{children}</Tag>
    </div>
  );
}
