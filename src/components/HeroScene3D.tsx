"use client";

import { useState, type MouseEvent } from "react";
import { AlertTriangle, CheckCircle2, HelpCircle, Sparkles } from "lucide-react";
import SceneParticleEffect from "@/components/SceneParticleEffect";

interface HeroScene3DProps {
  speech: string;
}

export default function HeroScene3D({ speech }: HeroScene3DProps) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  function handleMove(event: MouseEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-py * 10).toFixed(2)),
      ry: Number((px * 12).toFixed(2)),
    });
  }

  function handleLeave() {
    setTilt({ rx: 0, ry: 0 });
  }

  return (
    <div
      className="scene3d-wrapper"
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      aria-label="Interactive 3D illustration of a floating client brief document and Briefy, the AI scope assistant"
    >
      <SceneParticleEffect>
        <div
          className="scene3d-stage"
          style={{
            transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          }}
        >
        <div className="scene3d-glow-platform" aria-hidden="true" />

        <div className="float-req-card float-req-card--one">
          <CheckCircle2 size={16} color="#12947f" aria-hidden="true" />
          <span>
            <strong>Confirmed</strong>
            <small>Exact quote verified</small>
          </span>
        </div>

        <div className="float-req-card float-req-card--two">
          <AlertTriangle size={16} color="#c8860a" aria-hidden="true" />
          <span>
            <strong>Unclear</strong>
            <small>&ldquo;make it premium&rdquo;</small>
          </span>
        </div>

        <div className="float-req-card float-req-card--three">
          <HelpCircle size={16} color="#c93b50" aria-hidden="true" />
          <span>
            <strong>Missing</strong>
            <small>Timeline &amp; revisions</small>
          </span>
        </div>

        <div className="doc3d-wrap">
          <div className="doc3d-edge" aria-hidden="true" />
          <div className="doc3d-slab">
            <div className="doc3d-scanline" aria-hidden="true" />
            <div className="doc3d-header">
              <span className="doc3d-kicker">CLIENT_BRIEF.AUD</span>
              <span className="doc3d-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
            </div>

            <div className="doc3d-lines">
              <div className="doc3d-line doc3d-line--confirmed">
                ✓ &ldquo;5 pages + contact form&rdquo;
              </div>
              <div className="doc3d-line doc3d-line--unclear">
                ! &ldquo;modern &amp; premium feel&rdquo;
              </div>
              <div className="doc3d-line doc3d-line--confirmed">
                ✓ &ldquo;Client provides photos&rdquo;
              </div>
              <div className="doc3d-line doc3d-line--missing">
                ? Definition of Done not specified
              </div>
            </div>

            <div className="doc3d-footer">
              <span>Zero-assumption mode</span>
              <span className="doc3d-score-pill">GROUNDED</span>
            </div>
          </div>
        </div>

        <div className="ai-bot-wrap">
          <div className="ai-speech" aria-live="polite">
            <span className="ai-speech-kicker">
              <Sparkles size={10} aria-hidden="true" /> Briefy AI Auditor
            </span>
            <p>{speech}</p>
          </div>

          <svg
            className="ai-bot-svg"
            viewBox="0 0 220 220"
            role="img"
            aria-label="Briefy, a sleek futuristic 3D AI scope auditing assistant"
          >
            <defs>
              <radialGradient id="br-shell" cx="35%" cy="24%" r="76%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="52%" stopColor="#E6F4FF" />
                <stop offset="100%" stopColor="#C9C9FF" />
              </radialGradient>
              <radialGradient id="br-chest" cx="40%" cy="24%" r="80%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="54%" stopColor="#DCDCFB" />
                <stop offset="100%" stopColor="#B8C0F5" />
              </radialGradient>
              <linearGradient id="br-visor" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#3B4268" />
                <stop offset="55%" stopColor="#30344B" />
                <stop offset="100%" stopColor="#464E7E" />
              </linearGradient>
              <linearGradient id="br-rim" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#B8F0E5" />
                <stop offset="50%" stopColor="#C9C9FF" />
                <stop offset="100%" stopColor="#9ED5F5" />
              </linearGradient>
              <radialGradient id="br-eye-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="55%" stopColor="#B8F0E5" />
                <stop offset="100%" stopColor="#65C9C0" />
              </radialGradient>
            </defs>

            <g className="ai-bot-beacon">
              <line x1="110" y1="36" x2="110" y2="18" stroke="#9AA5E5" strokeWidth="4" strokeLinecap="round" />
              <circle cx="110" cy="14" r="7.5" fill="url(#br-eye-glow)" stroke="#FFFFFF" strokeWidth="2" />
            </g>

            <ellipse cx="42" cy="84" rx="11" ry="20" fill="url(#br-shell)" stroke="#8AD7CB" strokeWidth="1.6" />
            <ellipse cx="178" cy="84" rx="11" ry="20" fill="url(#br-shell)" stroke="#A7A7F2" strokeWidth="1.6" />

            <rect
              x="48"
              y="36"
              width="124"
              height="94"
              rx="44"
              fill="url(#br-shell)"
              stroke="url(#br-rim)"
              strokeWidth="2.5"
            />
            <path
              d="M72 52 Q110 38 148 52"
              fill="none"
              stroke="rgba(255,255,255,0.9)"
              strokeWidth="3.5"
              strokeLinecap="round"
            />

            <rect
              x="61"
              y="52"
              width="98"
              height="62"
              rx="28"
              fill="url(#br-visor)"
              stroke="#B8F0E5"
              strokeWidth="1.5"
            />

            <rect
              x="81"
              y="72"
              width="16"
              height="19"
              rx="8"
              fill="url(#br-eye-glow)"
              className="ai-bot-eye"
            />
            <rect
              x="123"
              y="72"
              width="16"
              height="19"
              rx="8"
              fill="url(#br-eye-glow)"
              className="ai-bot-eye ai-bot-eye--right"
            />

            <path
              d="M97 99 Q110 107 123 99"
              fill="none"
              stroke="#B8F0E5"
              strokeWidth="2.8"
              strokeLinecap="round"
              opacity="0.95"
            />

            <path
              d="M72 138 Q110 128 148 138 L138 188 Q110 202 82 188 Z"
              fill="url(#br-chest)"
              stroke="url(#br-rim)"
              strokeWidth="2"
            />
            <circle cx="110" cy="162" r="13" fill="#30344B" stroke="#B8F0E5" strokeWidth="2" />
            <circle cx="110" cy="162" r="7" fill="url(#br-eye-glow)" className="ai-bot-beacon" />

            <ellipse cx="56" cy="156" rx="11" ry="18" transform="rotate(18 56 156)" fill="url(#br-shell)" stroke="#8AD7CB" strokeWidth="1.5" />
            <ellipse cx="164" cy="156" rx="11" ry="18" transform="rotate(-18 164 156)" fill="url(#br-shell)" stroke="#A7A7F2" strokeWidth="1.5" />
          </svg>

          <div className="ai-bot-ring" aria-hidden="true" />
        </div>
        </div>
      </SceneParticleEffect>
    </div>
  );
}
