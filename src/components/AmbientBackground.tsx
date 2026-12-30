"use client";

const PARTICLES = [
  { left: "8%", top: "78%", size: 3, dur: 16, delay: 0 },
  { left: "16%", top: "45%", size: 2.5, dur: 20, delay: -4 },
  { left: "24%", top: "85%", size: 4, dur: 22, delay: -9 },
  { left: "34%", top: "62%", size: 2, dur: 18, delay: -2 },
  { left: "42%", top: "90%", size: 3.5, dur: 24, delay: -11 },
  { left: "51%", top: "38%", size: 2, dur: 19, delay: -6 },
  { left: "60%", top: "82%", size: 3, dur: 21, delay: -14 },
  { left: "68%", top: "54%", size: 2.5, dur: 17, delay: -3 },
  { left: "75%", top: "88%", size: 4, dur: 25, delay: -7 },
  { left: "83%", top: "42%", size: 2.5, dur: 20, delay: -12 },
  { left: "90%", top: "72%", size: 3, dur: 18, delay: -5 },
  { left: "94%", top: "30%", size: 2, dur: 23, delay: -15 },
];

export default function AmbientBackground() {
  return (
    <div className="ambient-bg" aria-hidden="true">
      <div className="ambient-grid" />
      <div className="ambient-orb ambient-orb--one" />
      <div className="ambient-orb ambient-orb--two" />
      <div className="ambient-orb ambient-orb--three" />
      <div className="ambient-particles">
        {PARTICLES.map((p, idx) => (
          <span
            key={idx}
            className="ambient-particle"
            style={{
              left: p.left,
              top: p.top,
              width: `${p.size}px`,
              height: `${p.size}px`,
              animationDuration: `${p.dur}s`,
              animationDelay: `${p.delay}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
}
