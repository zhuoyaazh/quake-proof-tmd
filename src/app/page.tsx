"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import BuildingCanvas from "@/components/BuildingCanvas";
import ChartsPanel from "@/components/ChartsPanel";
import OutputGallery from "@/components/OutputGallery";
import PinnedLearning from "@/components/PinnedLearning";
import SplitHeading from "@/components/SplitHeading";
import {
  BuildingParams,
  computeStaticResponse,
  findCriticalFrequency,
  generateEarthquakeRecord,
  optimizeTMD,
  runTimeSimulation,
  solveEigenSystem,
} from "@/lib/physics/methods";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const initialParams: BuildingParams = {
  floors: 5,
  floorMass: 1000,
  stiffness: 350000,
  alphaDamping: 0.15,
  betaDamping: 0.004,
  safeLimit: 0.12,
  pga: 3.2,
  duration: 14,
  dt: 0.02,
};

function MetricCard({
  label,
  value,
  detail,
  tone = "neutral",
  delay = 0,
}: {
  label: string;
  value: string;
  detail: string;
  tone?: "neutral" | "alert" | "good" | "accent";
  delay?: number;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.article
      className={`metric-card metric-${tone}`}
      initial={reduceMotion ? false : { opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
      whileHover={reduceMotion ? undefined : { y: -5, scale: 1.015 }}
    >
      <span className="metric-label">{label}</span>
      <strong className="metric-value">{value}</strong>
      <span className="metric-detail">{detail}</span>
    </motion.article>
  );
}

function ParameterSlider({
  label,
  valueLabel,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="parameter-control">
      <span className="parameter-row">
        <span>{label}</span>
        <strong>{valueLabel}</strong>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <span className="range-ends" aria-hidden="true">
        <span>{min.toLocaleString("id-ID", { maximumFractionDigits: 2 })}</span>
        <span>{max.toLocaleString("id-ID", { maximumFractionDigits: 2 })}</span>
      </span>
    </label>
  );
}

export default function HomePage() {
  const pageRef = useRef<HTMLElement | null>(null);
  const reduceMotion = useReducedMotion();
  const [params, setParams] = useState<BuildingParams>(initialParams);
  const [waveMode, setWaveMode] = useState<"seismic" | "resonance">("seismic");
  const [customCsv, setCustomCsv] = useState<{ t: number; acc: number }[]>();
  const [csvName, setCsvName] = useState("");
  const [csvMessage, setCsvMessage] = useState("");
  const [tmdEnabled, setTmdEnabled] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);
  const [frameIdx, setFrameIdx] = useState(0);
  const [hasAdjusted, setHasAdjusted] = useState(false);
  const [hasComparedTmd, setHasComparedTmd] = useState(false);

  useGSAP(
    () => {
      if (reduceMotion) return;

      const media = gsap.matchMedia();
      media.add("(min-width: 900px)", () => {
        const hero = pageRef.current?.querySelector<HTMLElement>(".hero-section");
        const visual = hero?.querySelector<HTMLElement>(".hero-visual");
        if (!hero || !visual) return;
        gsap.to(visual, {
          yPercent: 16,
          ease: "none",
          scrollTrigger: {
            trigger: hero,
            start: "top top",
            end: "bottom top",
            scrub: 0.8,
          },
        });
      });

      gsap.utils.toArray<HTMLElement>("[data-word-title]").forEach((heading) => {
        const words = heading.querySelectorAll<HTMLElement>(".reveal-word");
        gsap.fromTo(
          words,
          { yPercent: 115, opacity: 0 },
          {
            yPercent: 0,
            opacity: 1,
            duration: 0.8,
            stagger: 0.055,
            ease: "power3.out",
            scrollTrigger: {
              trigger: heading,
              start: "top 84%",
              once: true,
            },
          }
        );
      });

      return () => media.revert();
    },
    { scope: pageRef, dependencies: [reduceMotion] }
  );

  const eigen = useMemo(() => solveEigenSystem(params), [params]);
  const staticData = useMemo(() => computeStaticResponse(params), [params]);
  const omega1 = eigen.frequenciesRad[0] ?? 5;
  const critical = useMemo(
    () => findCriticalFrequency(params, omega1),
    [params, omega1]
  );
  const record = useMemo(
    () =>
      generateEarthquakeRecord(
        params.duration,
        params.dt,
        params.pga,
        omega1,
        waveMode,
        customCsv
      ),
    [params.duration, params.dt, params.pga, omega1, waveMode, customCsv]
  );
  const optimization = useMemo(
    () => optimizeTMD(params, omega1, record),
    [params, omega1, record]
  );
  const frames = useMemo(
    () =>
      runTimeSimulation(params, record, {
        md: optimization.optimalMd,
        kd: optimization.optimalKd,
        cd: optimization.optimalCd,
      }),
    [params, record, optimization]
  );
  const activeFrameIdx = Math.min(frameIdx, Math.max(frames.length - 1, 0));
  const activeFrame = frames[activeFrameIdx];
  const peakValue = tmdEnabled
    ? optimization.peakWithTmd
    : optimization.peakWithoutTmd;
  const isWithinLimit = peakValue <= params.safeLimit;
  const tmdWithinLimit = optimization.peakWithTmd <= params.safeLimit;
  const missionScore = Number(hasAdjusted) + Number(hasComparedTmd) + Number(tmdWithinLimit);
  const reductionLabel =
    optimization.reductionPercent >= 0
      ? `Turun ${optimization.reductionPercent.toFixed(1)}%`
      : `Naik ${Math.abs(optimization.reductionPercent).toFixed(1)}%`;

  useEffect(() => {
    if (!isPlaying || frames.length < 2) return;
    const timer = window.setInterval(() => {
      setFrameIdx((current) => (current + 1) % frames.length);
    }, 20);
    return () => window.clearInterval(timer);
  }, [isPlaying, frames.length]);

  const updateParam = <K extends keyof BuildingParams>(
    key: K,
    value: BuildingParams[K]
  ) => {
    setParams((current) => ({ ...current, [key]: value }));
    setFrameIdx(0);
    setHasAdjusted(true);
  };

  const handleCsvUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (loadEvent) => {
      const text = String(loadEvent.target?.result ?? "").replace(/^\uFEFF/, "");
      const parsed: { t: number; acc: number }[] = [];
      for (const line of text.split(/\r?\n/)) {
        const columns = line.trim().split(/[,;\s]+/);
        if (columns.length < 2) continue;
        const t = Number(columns[0]);
        const acc = Number(columns[1]);
        if (Number.isFinite(t) && Number.isFinite(acc)) parsed.push({ t, acc });
      }

      if (parsed.length < 6) {
        setCsvMessage("CSV belum terbaca. Gunakan dua kolom: waktu (s), percepatan (m/s²). Header boleh ada.");
        return;
      }

      setCustomCsv(parsed);
      setCsvName(file.name);
      setCsvMessage(`${parsed.length} titik data berhasil dimuat.`);
      setFrameIdx(0);
      setIsPlaying(true);
    };
    reader.onerror = () => setCsvMessage("File gagal dibaca. Coba pilih CSV lain.");
    reader.readAsText(file);
  };

  const resetSimulation = () => {
    setFrameIdx(0);
    setIsPlaying(true);
  };

  return (
    <main ref={pageRef} className="app-shell">
      <header className="topbar">
        <a className="brand-lockup" href="#top" aria-label="Ke atas halaman">
          <span className="brand-mark">Q</span>
          <span>
            <strong>QUAKE / LAB</strong>
            <small>FI-3103 · KELOMPOK L</small>
          </span>
        </a>
        <nav className="top-nav" aria-label="Navigasi utama">
          <a href="#simulasi">Simulasi</a>
          <a href="#analisis">Metode</a>
          <a href="#hasil">Hasil</a>
          <a href="#kelompok">Kelompok</a>
        </nav>
        <a className="topbar-cta" href="#simulasi">
          Buka simulator <span aria-hidden="true">↗</span>
        </a>
      </header>

      <div id="top" className="page-content">
        <section className="hero-section">
          <div className="hero-copy">
            <p className="eyebrow"><span className="live-dot" /> LAB DINAMIKA STRUKTUR · 01—05</p>
            <SplitHeading as="h1" className="hero-title">
              Gedung bergerak. Peredam merespons.
            </SplitHeading>
            <p className="hero-description">
              Uji pengaruh gempa terhadap gedung bertingkat, lalu cari setelan
              Tuned Mass Damper yang mengurangi simpangan lantai puncak.
            </p>
            <div className="hero-actions">
              <a className="button-primary" href="#simulasi">
                Mulai simulasi <span aria-hidden="true">↓</span>
              </a>
              <a className="button-secondary" href="#analisis">
                Lihat metode <span aria-hidden="true">↘</span>
              </a>
            </div>
            <div className="hero-note">
              <span className="note-index">MODEL</span>
              <span>Gedung model geser · eksitasi horizontal · respons relatif</span>
            </div>
          </div>

          <motion.div
            className="hero-visual"
            initial={reduceMotion ? false : { opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            aria-hidden="true"
          >
            <div className="visual-orbit orbit-one" />
            <div className="visual-orbit orbit-two" />
            <div className="visual-axis axis-x" />
            <div className="visual-axis axis-y" />
            <div className="visual-tag tag-input">INPUT / GEMPA</div>
            <div className="visual-tag tag-response">OUTPUT / RESPONS</div>
            <div className="visual-wave wave-a" />
            <div className="visual-wave wave-b" />
            <div className="visual-building">
              <span className="visual-tmd">TMD</span>
              {Array.from({ length: 6 }, (_, index) => (
                <span className="visual-floor" key={index}>
                  <i />
                  <b />
                  <i />
                </span>
              ))}
              <span className="visual-base" />
            </div>
            <span className="visual-coordinate coord-top">f₁ · {eigen.frequenciesHz[0]?.toFixed(2) ?? "—"} Hz</span>
            <span className="visual-coordinate coord-bottom">SIMULASI INTERAKTIF / 2026</span>
          </motion.div>

          <div className="scroll-cue"><span /> GULIR UNTUK MENJELAJAHI</div>
        </section>

        <section className="metric-grid" aria-label="Ringkasan simulasi">
          <MetricCard
            label="Frekuensi alami dasar"
            value={`${(eigen.frequenciesHz[0] ?? 0).toFixed(3)} Hz`}
            detail={`Periode ${(eigen.periods[0] ?? 0).toFixed(2)} s · mode 1`}
            delay={0}
          />
          <MetricCard
            label="Puncak tanpa TMD"
            value={`${(optimization.peakWithoutTmd * 100).toFixed(1)} cm`}
            detail="Simpangan lantai puncak"
            tone="alert"
            delay={0.06}
          />
          <MetricCard
            label="Puncak dengan TMD"
            value={`${(optimization.peakWithTmd * 100).toFixed(1)} cm`}
            detail={reductionLabel}
            tone="good"
            delay={0.12}
          />
          <MetricCard
            label={tmdEnabled ? "Status batas aman" : "Batas aman"}
            value={isWithinLimit ? "Dalam batas" : "Melewati batas"}
            detail={`Ambang simpangan ${(params.safeLimit * 100).toFixed(0)} cm`}
            tone={isWithinLimit ? "good" : "accent"}
            delay={0.18}
          />
        </section>

        <section id="simulasi" className="simulator-section section-block">
          <div className="section-heading-row">
            <div>
              <p className="eyebrow">01 / ATUR DAN JALANKAN</p>
              <SplitHeading className="section-title">Bangun skenario gempa</SplitHeading>
            </div>
            <p className="section-caption">
              Geser parameter untuk menghitung ulang respons dan setelan peredam.
            </p>
          </div>

          <div className="simulator-grid">
            <motion.aside
              className="control-panel"
              initial={reduceMotion ? false : { opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.12 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="panel-heading">
                <div>
                  <span className="panel-kicker">PARAMETER MODEL</span>
                  <h3>Struktur & eksitasi</h3>
                </div>
                <span className="panel-number">A</span>
              </div>

              <div className="mission-card">
                <div className="mission-card-heading">
                  <span className="mission-icon" aria-hidden="true">✳</span>
                  <span className="mission-kicker">MISI STABILKAN GEDUNG</span>
                  <strong>{missionScore}<small>/3</small></strong>
                </div>
                <p>Ubah skenario, bandingkan peredam, lalu capai batas aman.</p>
                <div className="mission-checklist">
                  <span className={hasAdjusted ? "mission-check done" : "mission-check"}><i />Atur struktur atau gempa</span>
                  <span className={hasComparedTmd ? "mission-check done" : "mission-check"}><i />Bandingkan dengan TMD</span>
                  <span className={tmdWithinLimit ? "mission-check done" : "mission-check"}><i />Simpangan TMD di bawah ambang</span>
                </div>
                <div className="mission-progress-track"><span style={{ width: `${(missionScore / 3) * 100}%` }} /></div>
              </div>

              <div className="control-group">
                <ParameterSlider
                  label="Jumlah lantai"
                  valueLabel={`${params.floors} lantai`}
                  min={3} max={8} step={1} value={params.floors}
                  onChange={(value) => updateParam("floors", value)}
                />
                <ParameterSlider
                  label="Massa tiap lantai"
                  valueLabel={`${params.floorMass.toLocaleString("id-ID")} kg`}
                  min={500} max={2000} step={100} value={params.floorMass}
                  onChange={(value) => updateParam("floorMass", value)}
                />
                <ParameterSlider
                  label="Kekakuan lantai"
                  valueLabel={`${(params.stiffness / 1000).toFixed(0)} kN/m`}
                  min={150000} max={800000} step={25000} value={params.stiffness}
                  onChange={(value) => updateParam("stiffness", value)}
                />
                <ParameterSlider
                  label="Percepatan puncak (PGA)"
                  valueLabel={`${params.pga.toFixed(1)} m/s²`}
                  min={0.5} max={8} step={0.5} value={params.pga}
                  onChange={(value) => updateParam("pga", value)}
                />
                <ParameterSlider
                  label="Batas simpangan"
                  valueLabel={`${(params.safeLimit * 100).toFixed(0)} cm`}
                  min={0.04} max={0.3} step={0.02} value={params.safeLimit}
                  onChange={(value) => updateParam("safeLimit", value)}
                />
              </div>

              <div className="control-divider" />
              <div className="input-label-row">
                <span className="panel-kicker">BENTUK SINYAL</span>
                <span className="tiny-hint">Pilih salah satu</span>
              </div>
              <div className="segmented-control" role="group" aria-label="Pilih sinyal eksitasi">
                <button
                  type="button"
                  className={!customCsv && waveMode === "seismic" ? "segment active" : "segment"}
                  aria-pressed={!customCsv && waveMode === "seismic"}
                  onClick={() => {
                    setCustomCsv(undefined);
                    setCsvName("");
                    setWaveMode("seismic");
                    setFrameIdx(0);
                  }}
                >
                  Sinyal sintetis
                </button>
                <button
                  type="button"
                  className={!customCsv && waveMode === "resonance" ? "segment active" : "segment"}
                  aria-pressed={!customCsv && waveMode === "resonance"}
                  onClick={() => {
                    setCustomCsv(undefined);
                    setCsvName("");
                    setWaveMode("resonance");
                    setFrameIdx(0);
                  }}
                >
                  Uji resonansi
                </button>
              </div>

              <label className="upload-zone">
                <input type="file" accept=".csv,.txt" onChange={handleCsvUpload} />
                <span className="upload-icon" aria-hidden="true">↑</span>
                <span className="upload-copy">
                  <strong>{csvName || "Unggah accelerogram CSV"}</strong>
                  <small>Kolom waktu (s), percepatan (m/s²)</small>
                </span>
                <span className="upload-browse">Pilih</span>
              </label>
              {csvMessage && <p className="upload-message" role="status">{csvMessage}</p>}
              <p className="input-footnote">
                Tanpa unggahan, aplikasi memakai sinyal sintetis berbasis frekuensi alami.
              </p>
            </motion.aside>

            <motion.section
              className="simulation-panel"
              initial={reduceMotion ? false : { opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.12 }}
              transition={{ duration: 0.65, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="panel-heading simulation-heading">
                <div>
                  <span className="panel-kicker">MODEL GEDUNG GESER · {params.floors} DOF</span>
                  <h3>Respons struktur</h3>
                </div>
                <span className={isWithinLimit ? "status-pill safe" : "status-pill danger"}>
                  <i /> {isWithinLimit ? "Dalam batas" : "Di atas ambang"}
                </span>
              </div>

              <div className="building-frame">
                <BuildingCanvas
                  frames={frames}
                  currentIndex={activeFrameIdx}
                  tmdEnabled={tmdEnabled}
                  safeLimit={params.safeLimit}
                  floors={params.floors}
                />
                <div className="canvas-legend" aria-label="Legenda tingkat simpangan">
                  <span><i className="legend-safe" /> Di bawah ambang</span>
                  <span><i className="legend-warn" /> Mendekati ambang</span>
                  <span><i className="legend-danger" /> Melebihi ambang</span>
                </div>
              </div>

              <div className="playback-row">
                <div className="playback-buttons">
                  <button
                    type="button"
                    className="icon-button play-button"
                    onClick={() => setIsPlaying((playing) => !playing)}
                    aria-label={isPlaying ? "Jeda simulasi" : "Putar simulasi"}
                    title={isPlaying ? "Jeda simulasi" : "Putar simulasi"}
                  >
                    {isPlaying ? "Ⅱ" : "▶"}
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={resetSimulation}
                    aria-label="Ulangi simulasi"
                    title="Ulangi simulasi"
                  >
                    ↺
                  </button>
                  <span className="time-readout">
                    <strong>{(activeFrame?.t ?? 0).toFixed(2)} s</strong>
                    <small>WAKTU SIMULASI</small>
                  </span>
                </div>
                <button
                  type="button"
                  className={tmdEnabled ? "tmd-toggle is-on" : "tmd-toggle"}
                  onClick={() => {
                    setTmdEnabled((enabled) => !enabled);
                    setHasComparedTmd(true);
                  }}
                  aria-pressed={tmdEnabled}
                >
                  <span className="toggle-indicator" />
                  TMD {tmdEnabled ? "aktif" : "nonaktif"}
                </button>
              </div>
              <label className="timeline-control">
                <span className="sr-only">Geser waktu simulasi</span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(frames.length - 1, 0)}
                  value={activeFrameIdx}
                  onChange={(event) => {
                    setIsPlaying(false);
                    setFrameIdx(Number(event.target.value));
                  }}
                />
                <span className="timeline-labels">
                  <span>0.00 s</span>
                  <span>{(frames[frames.length - 1]?.t ?? 0).toFixed(2)} s</span>
                </span>
              </label>
              <div className="displacement-readout">
                <span>Simpangan puncak saat ini</span>
                <strong>{(Math.abs(activeFrame?.displacementsWithTmd[params.floors - 1] ?? 0) * 100).toFixed(2)} <small>cm</small></strong>
              </div>
            </motion.section>
          </div>
        </section>

        <PinnedLearning />

        <OutputGallery
          frames={frames}
          eigen={eigen}
          optimization={optimization}
          safeLimit={params.safeLimit}
        />

        <section id="detail-hasil" className="detail-section section-block">
          <div className="section-heading-row">
            <div>
              <p className="eyebrow">04 / TELUSURI PERHITUNGAN</p>
              <SplitHeading className="section-title">Buka grafik dan tabel lengkap.</SplitHeading>
            </div>
            <p className="section-caption">Pilih tab untuk berpindah antarhasil tiap metode numerik.</p>
          </div>
          <div className="results-panel">
            <div className="results-heading">
              <div>
                <span className="panel-kicker">HASIL NUMERIK</span>
                <h3>Perhitungan lima metode</h3>
              </div>
              <span className="results-hint">Pilih tab untuk membuka grafik atau tabel</span>
            </div>
            <ChartsPanel
              frames={frames}
              eigen={eigen}
              staticData={staticData}
              critical={critical}
              optimization={optimization}
              safeLimit={params.safeLimit}
            />
          </div>
        </section>

        <section className="interpretation-section">
          <div className="interpretation-intro">
            <div className="interpretation-index">05 / ARTIKAN HASIL</div>
            <SplitHeading className="section-title">Hasilnya bercerita apa?</SplitHeading>
            <p>
              Model ini menghubungkan massa, kekakuan, dan redaman di setiap lantai.
              Angkanya menjelaskan respons simulasi, bukan sertifikat keselamatan gedung nyata.
            </p>
            <a className="back-to-top" href="#top" aria-label="Kembali ke atas">↑</a>
          </div>

          <div className="interpretation-results">
            <article className="interpretation-hero-card">
              <div className="interpretation-card-top"><span>EFEK TUNED MASS DAMPER</span><span>LIVE / MODEL</span></div>
              <div className="interpretation-score">
                <strong>{reductionLabel}</strong>
                <span>pada simpangan puncak atap</span>
              </div>
              <div className="interpretation-bars" aria-label="Perbandingan simpangan puncak dengan dan tanpa TMD">
                <div className="interpretation-bar-row">
                  <span>Tanpa TMD</span>
                  <div className="interpretation-bar-track"><i className="bar-no-tmd" style={{ width: `${Math.min(100, (optimization.peakWithoutTmd / Math.max(optimization.peakWithoutTmd, optimization.peakWithTmd, 0.001)) * 100).toFixed(1)}%` }} /></div>
                  <strong>{(optimization.peakWithoutTmd * 100).toFixed(1)} cm</strong>
                </div>
                <div className="interpretation-bar-row">
                  <span>Dengan TMD</span>
                  <div className="interpretation-bar-track"><i className="bar-with-tmd" style={{ width: `${Math.min(100, (optimization.peakWithTmd / Math.max(optimization.peakWithoutTmd, optimization.peakWithTmd, 0.001)) * 100).toFixed(1)}%` }} /></div>
                  <strong>{(optimization.peakWithTmd * 100).toFixed(1)} cm</strong>
                </div>
              </div>
              <span className={tmdWithinLimit ? "interpretation-status is-safe" : "interpretation-status is-over"}>
                <i /> {tmdWithinLimit ? "Puncak dengan TMD berada di bawah ambang" : "Puncak dengan TMD masih melewati ambang"}
              </span>
            </article>

            <div className="interpretation-facts">
              <article>
                <span>MODEL SAAT INI</span>
                <strong>{params.floors} lantai</strong>
                <p>Frekuensi alami dasar {(eigen.frequenciesHz[0] ?? 0).toFixed(3)} Hz</p>
              </article>
              <article>
                <span>BATAS PILIHANMU</span>
                <strong>{(params.safeLimit * 100).toFixed(0)} cm</strong>
                <p>{tmdWithinLimit ? "Respons sudah di bawah ambang model." : "Coba ubah struktur atau setelan peredam."}</p>
              </article>
            </div>
          </div>
        </section>

        <section id="kelompok" className="team-section">
          <div className="team-heading">
            <div>
              <p className="eyebrow">06 / KELOMPOK PROYEK</p>
              <SplitHeading className="section-title">Project Based Learning</SplitHeading>
            </div>
            <p className="section-caption">Informasi mata kuliah dan anggota penyusun proyek.</p>
          </div>
          <div className="team-panel">
            <div className="team-identity">
              <span>FI-3103 · METODE KOMPUTASI</span>
              <strong><b>Kelompok L</b></strong>
              <p>Proyek pembelajaran berbasis simulasi dinamika struktur.</p>
            </div>
            <div className="team-roster">
              <span>ANGGOTA KELOMPOK</span>
              <p>1.	Ega Ahmad Fahriza – 10224031</p>
              <p>2.	Najatunnisa Shalihatussyifwah – 10224056</p>
              <p>3.	Fatwa Meda Rakhmat – 10224077</p>
              <p>4.	M Faiz Taufiqurrachman – 10224081</p>
            </div>
          </div>
        </section>

        <footer className="site-footer">
          <span>QUAKE / LAB</span>
          <span>FI-3103 · METODE KOMPUTASI · KELOMPOK L</span>
          <a href="#top">Kembali ke atas ↑</a>
        </footer>
      </div>
    </main>
  );
}
