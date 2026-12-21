"use client";

import { useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { useReducedMotion } from "motion/react";
import { EigenResult, OptimizationResult, TimeStepData } from "@/lib/physics/methods";
import SplitHeading from "@/components/SplitHeading";

gsap.registerPlugin(ScrollTrigger, useGSAP);

function linePath(values: number[], width: number, height: number, scale: number) {
  if (values.length < 2) return "";
  const sampled = values.filter((_, index) => index % Math.max(1, Math.floor(values.length / 72)) === 0);
  return sampled
    .map((value, index) => {
      const x = (index / Math.max(1, sampled.length - 1)) * width;
      const y = height / 2 - (value / scale) * (height * 0.39);
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

export default function OutputGallery({
  frames,
  eigen,
  optimization,
  safeLimit,
}: {
  frames: TimeStepData[];
  eigen: EigenResult;
  optimization: OptimizationResult;
  safeLimit: number;
}) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const reduceMotion = useReducedMotion();
  const noTmd = frames.map((frame) => frame.displacementsNoTmd.at(-1) ?? 0);
  const withTmd = frames.map((frame) => frame.displacementsWithTmd.at(-1) ?? 0);
  const peakNoTmd = Math.max(...noTmd.map(Math.abs), 0);
  const peakWithTmd = Math.max(...withTmd.map(Math.abs), 0);
  const comparisonScale = Math.max(peakNoTmd, peakWithTmd, safeLimit, 0.001);
  const reduction = peakNoTmd > 0 ? ((peakNoTmd - peakWithTmd) / peakNoTmd) * 100 : 0;
  // Stabilize this SVG coordinate across Node and browser floating point math
  // so server-rendered markup matches during hydration.
  const thresholdY = Number((77 - (safeLimit / comparisonScale) * (155 * 0.39)).toFixed(2));
  const modes = eigen.modeShapes.slice(0, 3);

  useGSAP(
    () => {
      const section = sectionRef.current;
      const track = trackRef.current;
      if (!section || !track || reduceMotion) return;

      const media = gsap.matchMedia();
      media.add("(min-width: 900px)", () => {
        const distance = () => Math.max(0, track.scrollWidth - section.clientWidth);
        gsap.to(track, {
          x: () => -distance(),
          ease: "none",
          scrollTrigger: {
            trigger: section,
            start: "top top+=76",
            end: () => `+=${distance()}`,
            pin: true,
            scrub: 0.85,
            anticipatePin: 1,
            invalidateOnRefresh: true,
          },
        });
      });
      return () => media.revert();
    },
    { scope: sectionRef, dependencies: [reduceMotion] }
  );

  return (
    <section ref={sectionRef} id="hasil" className="output-gallery section-block">
      <div className="section-heading-row gallery-heading">
        <div>
          <p className="eyebrow">03 / HASIL YANG BISA DIJELAJAHI</p>
          <SplitHeading className="section-title">Geser untuk melihat apa yang dihitung.</SplitHeading>
        </div>
        <a className="button-secondary" href="#detail-hasil">
          Buka tabel lengkap <span aria-hidden="true">↘</span>
        </a>
      </div>

      <div className="gallery-window">
        <div className="gallery-track" ref={trackRef}>
          <article className="gallery-card gallery-chart">
            <div className="gallery-card-top"><span>01 / RESPONS WAKTU</span><span>PDB · RK4</span></div>
            <h3>Apakah peredam mengurangi goyangan?</h3>
            <p>Bandingkan simpangan atap tanpa dan dengan TMD sepanjang sinyal.</p>
            <div className="gallery-peak-pair">
              <div><span>PUNCAK TANPA TMD</span><strong>{(peakNoTmd * 100).toFixed(1)} <small>cm</small></strong></div>
              <div><span>PUNCAK DENGAN TMD</span><strong>{(peakWithTmd * 100).toFixed(1)} <small>cm</small></strong></div>
            </div>
            <svg viewBox="0 0 520 155" role="img" aria-label="Pratinjau kurva respons simpangan">
              {[38, 77, 116].map((y) => <line key={y} x1="0" x2="520" y1={y} y2={y} stroke="#DED6C1" />)}
              <line x1="0" x2="520" y1={thresholdY} y2={thresholdY} stroke="#8A4738" strokeDasharray="5 5" />
              <path d={linePath(noTmd, 520, 155, comparisonScale)} fill="none" stroke="#2F1F18" strokeWidth="2.5" />
              <path d={linePath(withTmd, 520, 155, comparisonScale)} fill="none" stroke="#3F4624" strokeWidth="2.5" />
            </svg>
            <div className="chart-legend"><span><i className="legend-cocoa" /> Tanpa TMD</span><span><i className="legend-olive" /> Dengan TMD</span></div>
            <div className="gallery-chart-result"><strong>{reduction >= 0 ? `Turun ${reduction.toFixed(1)}%` : `Naik ${Math.abs(reduction).toFixed(1)}%`}</strong><span>perubahan puncak · garis putus-putus = batas aman</span></div>
          </article>

          <article className="gallery-card gallery-modes">
            <div className="gallery-card-top"><span>02 / IRAMA GEDUNG</span><span>EIGEN · JACOBI</span></div>
            <h3>Setiap ragam bergerak berbeda.</h3>
            <p>Mode shape memperlihatkan bentuk gerak untuk tiap frekuensi alami.</p>
            <div className="mode-preview">
              {modes.map((mode, modeIndex) => (
                <div className="mode-row" key={modeIndex}>
                  <span>MODE 0{modeIndex + 1}</span>
                  <div className="mode-bars">
                    {mode.map((value, floorIndex) => (
                      <i
                        key={floorIndex}
                        style={{
                          width: `${Math.max(8, Math.abs(value) * 78)}%`,
                          marginLeft: value < 0 ? "auto" : undefined,
                        }}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="gallery-stat"><strong>{(eigen.frequenciesHz[0] ?? 0).toFixed(3)} Hz</strong><span>frekuensi alami pertama</span></div>
          </article>

          <article className="gallery-card gallery-damper">
            <div className="gallery-card-top"><span>03 / SETELAN PEREDAM</span><span>OPTIMASI</span></div>
            <h3>Temukan kombinasi TMD yang cocok.</h3>
            <p>Golden Section Search menguji kombinasi massa dan kekakuan untuk menekan simpangan puncak.</p>
            <div className="damper-parameters">
              <div><span>MASSA</span><strong>{optimization.optimalMd.toFixed(0)}<small> kg</small></strong></div>
              <div><span>PEGAS</span><strong>{optimization.optimalKd.toFixed(0)}<small> N/m</small></strong></div>
              <div><span>REDAMAN</span><strong>{optimization.optimalCd.toFixed(0)}<small> Ns/m</small></strong></div>
            </div>
            <div className="gallery-footnote">Nilai dihitung ulang saat parameter model berubah.</div>
          </article>

          <article className="gallery-card gallery-mission">
            <div className="gallery-card-top"><span>04 / TANTANGAN</span><span>COBA SENDIRI</span></div>
            <div className="mission-stamp">MISI<br />GEMPA</div>
            <h3>Bisakah kamu membuat model tetap di bawah ambang?</h3>
            <p>Ubah PGA, jumlah lantai, dan kekakuan. Nyalakan TMD lalu lihat angka simpangan dan indikator batas aman.</p>
            <div className="mission-target"><span>TARGET SIMPANGAN</span><strong>{(safeLimit * 100).toFixed(0)} cm</strong></div>
            <a href="#simulasi" className="mission-link">Kembali ke kontrol <span aria-hidden="true">↑</span></a>
          </article>
        </div>
      </div>
      <p className="gallery-hint"><span aria-hidden="true">↔</span> GULIR KE SAMPING UNTUK MELANJUTKAN</p>
    </section>
  );
}
